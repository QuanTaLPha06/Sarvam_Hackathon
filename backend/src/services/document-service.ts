import crypto from "node:crypto";
import { EventEmitter } from "node:events";
import type {
  DocumentCategory,
  DocumentEvent,
  DocumentJobStatus,
  DocumentRecord,
  ParsedDocument,
  PublicDocumentView,
} from "../types/document.js";
import { validateUploadedFile } from "../utils/file-validation.js";
import type { DocumentRepository } from "./storage-service.js";
import { normalizeDocAiResults, type SarvamService } from "./sarvam-service.js";

export interface DocumentServiceConfig {
  maxFileBytes: number;
  maxPages: number;
  fileTtlMs: number;
  pollIntervalMs: number;
  pollMaxAttempts: number;
}

const TERMINAL_STATES = new Set<string>(["completed", "partially_completed", "failed", "rejected"]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeDocAiRawPayload(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const copy = structuredClone(raw) as Record<string, unknown>;
  if (Array.isArray(copy.documents)) {
    for (const doc of copy.documents) {
      if (doc && typeof doc === "object" && "source_file" in doc) {
        delete (doc as Record<string, unknown>).source_file;
      }
    }
  }
  return copy;
}

function toPublicView(
  rec: DocumentRecord,
  extra?: { parsed?: ParsedDocument | null; events?: DocumentEvent[] }
): PublicDocumentView {
  const { storedFilename: _s, sessionId: _sid, ...rest } = rec;
  return { ...rest, ...extra };
}

export class DocumentService {
  private readonly emitter = new EventEmitter();
  private readonly activeJobs = new Set<string>();
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly repo: DocumentRepository,
    private readonly sarvam: SarvamService,
    private readonly cfg: DocumentServiceConfig
  ) {
    this.emitter.setMaxListeners(100);
  }

  startCleanupTimer(intervalMs = 15 * 60 * 1000): void {
    if (this.cleanupTimer) return;
    this.cleanupTimer = setInterval(() => {
      void this.repo.pruneExpired().catch(() => {});
    }, intervalMs);
    this.cleanupTimer.unref();
  }

  stopCleanupTimer(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  subscribe(documentId: string, listener: (event: DocumentEvent) => void): () => void {
    const channel = `doc:${documentId}`;
    this.emitter.on(channel, listener);
    return () => {
      this.emitter.off(channel, listener);
    };
  }

  private async emitEvent(
    rec: DocumentRecord,
    stage: DocumentEvent["stage"],
    status: DocumentJobStatus,
    message: string,
    metadata?: Record<string, unknown>
  ): Promise<DocumentEvent> {
    const event: DocumentEvent = {
      id: `evt_${crypto.randomBytes(6).toString("hex")}`,
      documentId: rec.id,
      timestamp: new Date().toISOString(),
      stage,
      status,
      message,
      metadata,
    };
    await this.repo.appendEvent(event);
    this.emitter.emit(`doc:${rec.id}`, event);
    return event;
  }

  async createAndSubmitDocument(params: {
    sessionId: string;
    buffer: Buffer;
    filename: string;
    category?: DocumentCategory;
    language?: string;
    waitForCompletion?: boolean;
  }): Promise<PublicDocumentView> {
    const validated = validateUploadedFile(params.buffer, params.filename, {
      maxFileBytes: this.cfg.maxFileBytes,
      maxPages: this.cfg.maxPages,
    });

    const id = `doc_${crypto.randomBytes(8).toString("hex")}`;
    const storedFilename = `${id}${validated.extension}`;
    const now = Date.now();

    const record: DocumentRecord = {
      id,
      sessionId: params.sessionId,
      originalFilename: validated.safeFilename,
      storedFilename,
      mimeType: validated.mimeType,
      sizeBytes: validated.sizeBytes,
      sha256: validated.sha256,
      detectedPageCount: validated.detectedPageCount,
      category: params.category ?? "auto",
      language: params.language ?? "en-IN",
      status: "uploaded",
      sarvamJobId: null,
      parseAttempts: 0,
      lastError: null,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + this.cfg.fileTtlMs).toISOString(),
      parsedSummary: null,
    };

    await this.repo.saveUploadedFile(storedFilename, params.buffer);
    await this.repo.saveRecord(record);
    await this.emitEvent(
      record,
      "validation",
      "uploaded",
      `Validated ${validated.safeFilename} (${validated.mimeType}, ${validated.sizeBytes} bytes, ${validated.detectedPageCount ?? "?"} page(s)).`
    );

    const jobPromise = this.runParseWorkflow(record.id);
    if (params.waitForCompletion) {
      await jobPromise;
      const updated = await this.getDocument(params.sessionId, record.id, true);
      if (updated) return updated;
    }

    // Wait briefly only if submission hasn't been registered yet isn't needed — return immediately for async polling/SSE
    const latest = await this.repo.getRecord(record.id);
    return toPublicView(latest ?? record, {
      events: await this.repo.getEvents(record.id),
    });
  }

  /**
   * Idempotent parse workflow: safe against duplicate execution and resumable after restart.
   */
  async runParseWorkflow(documentId: string): Promise<void> {
    if (this.activeJobs.has(documentId)) return;
    this.activeJobs.add(documentId);

    try {
      const record = await this.repo.getRecord(documentId);
      if (!record) return;
      if (record.status === "completed" || record.status === "partially_completed") return;

      // Step 1: Submit to Sarvam Document AI if no job ID yet
      if (!record.sarvamJobId) {
        record.parseAttempts += 1;
        record.lastError = null;
        record.updatedAt = new Date().toISOString();
        await this.repo.saveRecord(record);

        const buffer = await this.repo.readUploadedFile(record.storedFilename);
        await this.emitEvent(
          record,
          "sarvam_submit",
          "uploaded",
          `Submitting document to Sarvam Document AI Parse (attempt ${record.parseAttempts})...`
        );

        const submitRes = await this.sarvam.submitParseJob({
          buffer,
          filename: record.originalFilename,
          mimeType: record.mimeType,
          language: record.language,
          outputFormat: "md",
        });

        record.sarvamJobId = submitRes.job_id;
        record.status = "submitted";
        record.updatedAt = new Date().toISOString();
        await this.repo.saveRecord(record);
        await this.emitEvent(
          record,
          "sarvam_submit",
          "submitted",
          `Sarvam Document AI job created (${submitRes.job_id}).`,
          { sarvamJobId: submitRes.job_id }
        );
      }

      // Step 2: Poll status until terminal state
      const jobId = record.sarvamJobId;
      let finalStatus = "";
      for (let attempt = 1; attempt <= this.cfg.pollMaxAttempts; attempt++) {
        // Check document wasn't deleted by user mid-flight
        const current = await this.repo.getRecord(documentId);
        if (!current) return;

        const statusRes = await this.sarvam.getDocAiStatus(jobId);
        const normalizedState = String(statusRes.status ?? "").toLowerCase();

        if (normalizedState === "processing" || normalizedState === "queued" || normalizedState === "pending" || normalizedState === "running") {
          if (current.status !== "processing") {
            current.status = "processing";
            current.updatedAt = new Date().toISOString();
            await this.repo.saveRecord(current);
          }
          if (attempt === 1 || attempt % 3 === 0) {
            await this.emitEvent(
              current,
              "sarvam_poll",
              "processing",
              `Document AI status: ${normalizedState} (poll ${attempt}).`,
              { sarvamStatus: normalizedState }
            );
          }
          await sleep(this.cfg.pollIntervalMs);
          continue;
        }

        if (TERMINAL_STATES.has(normalizedState)) {
          finalStatus = normalizedState;
          if (normalizedState === "failed" || normalizedState === "rejected") {
            const errMsg = String(statusRes.error ?? statusRes.message ?? `Document AI job ${normalizedState}.`);
            current.status = normalizedState as DocumentJobStatus;
            current.lastError = errMsg;
            current.updatedAt = new Date().toISOString();
            await this.repo.saveRecord(current);
            await this.emitEvent(current, "error", current.status, errMsg);
            return;
          }
          break;
        }

        // Unknown intermediate state — keep polling conservatively
        await sleep(this.cfg.pollIntervalMs);
      }

      if (!finalStatus) {
        const current = await this.repo.getRecord(documentId);
        if (!current) return;
        current.status = "failed";
        current.lastError = "Timed out waiting for Sarvam Document AI job completion.";
        current.updatedAt = new Date().toISOString();
        await this.repo.saveRecord(current);
        await this.emitEvent(current, "error", "failed", current.lastError);
        return;
      }

      // Step 3: Fetch structured results and persist
      const current = await this.repo.getRecord(documentId);
      if (!current) return;

      await this.emitEvent(
        current,
        "sarvam_results",
        "processing",
        "Fetching structured page blocks from Sarvam Document AI..."
      );

      const rawResults = await this.sarvam.getDocAiResults(jobId);
      const parsed = normalizeDocAiResults(rawResults, {
        jobId,
        language: current.language,
        outputFormat: "md",
      });

      const sanitizedRaw = sanitizeDocAiRawPayload(rawResults);
      await this.repo.saveParsedDocument(current.id, parsed, sanitizedRaw);

      const blockCount = parsed.pages.reduce((sum, p) => sum + p.blocks.length, 0);
      current.status = finalStatus as DocumentJobStatus;
      current.lastError = null;
      current.updatedAt = new Date().toISOString();
      current.parsedSummary = {
        pageCount: parsed.pageCount,
        blockCount,
        charCount: parsed.fullText.length,
        parsedAt: parsed.parsedAt,
      };
      await this.repo.saveRecord(current);

      await this.emitEvent(
        current,
        "complete",
        current.status,
        `Parsed ${parsed.pageCount} page(s), ${blockCount} block(s), ${parsed.fullText.length} characters.`,
        { pageCount: parsed.pageCount, blockCount, charCount: parsed.fullText.length }
      );
    } catch (err) {
      const current = await this.repo.getRecord(documentId);
      if (current) {
        const message = err instanceof Error ? err.message : "Unknown parsing failure.";
        current.status = "failed";
        current.lastError = message;
        current.updatedAt = new Date().toISOString();
        await this.repo.saveRecord(current);
        await this.emitEvent(current, "error", "failed", message);
      }
    } finally {
      this.activeJobs.delete(documentId);
    }
  }

  async resumeIncompleteJobs(): Promise<string[]> {
    const pending = await this.repo.listIncompleteRecords();
    const resumed: string[] = [];
    for (const rec of pending) {
      if (!this.activeJobs.has(rec.id)) {
        resumed.push(rec.id);
        void this.runParseWorkflow(rec.id);
      }
    }
    return resumed;
  }

  async retryDocument(sessionId: string, documentId: string): Promise<PublicDocumentView | null> {
    const rec = await this.repo.getRecord(documentId);
    if (!rec || rec.sessionId !== sessionId) return null;
    if (this.activeJobs.has(documentId)) {
      return toPublicView(rec, { events: await this.repo.getEvents(documentId) });
    }
    if (rec.status === "failed" || rec.status === "rejected") {
      // Clear failed jobId so retry submits a clean parse job
      rec.sarvamJobId = null;
      rec.status = "uploaded";
      rec.lastError = null;
      rec.updatedAt = new Date().toISOString();
      await this.repo.saveRecord(rec);
      await this.emitEvent(rec, "retry", "uploaded", "Manual retry requested by user.");
    }
    void this.runParseWorkflow(documentId);
    return toPublicView(rec, { events: await this.repo.getEvents(documentId) });
  }

  async listDocuments(sessionId: string): Promise<PublicDocumentView[]> {
    const records = await this.repo.listRecordsBySession(sessionId);
    return records.map((r) => toPublicView(r));
  }

  async getDocument(
    sessionId: string,
    documentId: string,
    includeParsed = true
  ): Promise<PublicDocumentView | null> {
    const rec = await this.repo.getRecord(documentId);
    if (!rec || rec.sessionId !== sessionId) return null;
    const parsed = includeParsed ? await this.repo.getParsedDocument(documentId) : undefined;
    const events = await this.repo.getEvents(documentId);
    return toPublicView(rec, { parsed, events });
  }

  async getOriginalFile(
    sessionId: string,
    documentId: string
  ): Promise<{ buffer: Buffer; mimeType: string; filename: string } | null> {
    const rec = await this.repo.getRecord(documentId);
    if (!rec || rec.sessionId !== sessionId) return null;
    const buffer = await this.repo.readUploadedFile(rec.storedFilename);
    return { buffer, mimeType: rec.mimeType, filename: rec.originalFilename };
  }

  async deleteDocument(sessionId: string, documentId: string): Promise<boolean> {
    const rec = await this.repo.getRecord(documentId);
    if (!rec || rec.sessionId !== sessionId) return false;
    const deleted = await this.repo.deleteDocument(documentId);
    if (deleted) {
      this.emitter.emit(`doc:${documentId}`, {
        id: `evt_${crypto.randomBytes(6).toString("hex")}`,
        documentId,
        timestamp: new Date().toISOString(),
        stage: "delete",
        status: rec.status,
        message: "Document and parsed artifacts deleted by user.",
      } satisfies DocumentEvent);
    }
    return deleted;
  }
}
