import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { AnalysisEvent, AnalysisReport } from "../types/analysis.js";
import type { DocumentEvent, DocumentRecord, ParsedDocument } from "../types/document.js";

export interface DocumentRepository {
  saveUploadedFile(storedFilename: string, content: Buffer): Promise<void>;
  readUploadedFile(storedFilename: string): Promise<Buffer>;
  saveRecord(record: DocumentRecord): Promise<void>;
  getRecord(documentId: string): Promise<DocumentRecord | null>;
  listRecordsBySession(sessionId: string): Promise<DocumentRecord[]>;
  listIncompleteRecords(): Promise<DocumentRecord[]>;
  saveParsedDocument(documentId: string, parsed: ParsedDocument, rawPayload?: unknown): Promise<void>;
  getParsedDocument(documentId: string): Promise<ParsedDocument | null>;
  saveAnalysisReport(report: AnalysisReport): Promise<void>;
  getAnalysisReport(documentId: string): Promise<AnalysisReport | null>;
  appendAnalysisEvent(event: AnalysisEvent): Promise<void>;
  getAnalysisEvents(documentId: string): Promise<AnalysisEvent[]>;
  appendEvent(event: DocumentEvent): Promise<void>;
  getEvents(documentId: string): Promise<DocumentEvent[]>;
  deleteDocument(documentId: string): Promise<boolean>;
  pruneExpired(nowMs?: number): Promise<string[]>;
}

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;
const SAFE_STORED_FILE_RE = /^[a-zA-Z0-9_.-]{8,120}$/;

function atomicWriteJson(targetPath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${crypto.randomBytes(4).toString("hex")}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, targetPath);
}

/**
 * Local filesystem-backed DocumentRepository for Phase 1.
 * Keeps data neatly isolated under dataDir/{uploads,records,parsed,raw,events}
 * so PostgreSQL / object storage can be swapped in behind DocumentRepository later.
 */
export class LocalStorageService implements DocumentRepository {
  private readonly uploadsDir: string;
  private readonly recordsDir: string;
  private readonly parsedDir: string;
  private readonly rawDir: string;
  private readonly eventsDir: string;
  private readonly analysisDir: string;
  private readonly analysisEventsDir: string;
  private readonly writeLocks = new Map<string, Promise<void>>();

  constructor(private readonly dataDir: string) {
    this.uploadsDir = path.join(dataDir, "uploads");
    this.recordsDir = path.join(dataDir, "records");
    this.parsedDir = path.join(dataDir, "parsed");
    this.rawDir = path.join(dataDir, "raw");
    this.eventsDir = path.join(dataDir, "events");
    this.analysisDir = path.join(dataDir, "analysis");
    this.analysisEventsDir = path.join(dataDir, "analysis-events");
    for (const dir of [
      this.uploadsDir,
      this.recordsDir,
      this.parsedDir,
      this.rawDir,
      this.eventsDir,
      this.analysisDir,
      this.analysisEventsDir,
    ]) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  private assertSafeId(id: string): void {
    if (!SAFE_ID_RE.test(id)) {
      throw new Error("Invalid document identifier.");
    }
  }

  private assertSafeStoredFilename(name: string): void {
    if (!SAFE_STORED_FILE_RE.test(name) || name.includes("..")) {
      throw new Error("Invalid stored filename.");
    }
  }

  private resolveInside(dir: string, filename: string): string {
    const resolved = path.resolve(dir, filename);
    if (!resolved.startsWith(path.resolve(dir) + path.sep)) {
      throw new Error("Path traversal attempt rejected.");
    }
    return resolved;
  }

  async saveUploadedFile(storedFilename: string, content: Buffer): Promise<void> {
    this.assertSafeStoredFilename(storedFilename);
    const target = this.resolveInside(this.uploadsDir, storedFilename);
    fs.writeFileSync(target, content);
  }

  async readUploadedFile(storedFilename: string): Promise<Buffer> {
    this.assertSafeStoredFilename(storedFilename);
    const target = this.resolveInside(this.uploadsDir, storedFilename);
    return fs.readFileSync(target);
  }

  async saveRecord(record: DocumentRecord): Promise<void> {
    this.assertSafeId(record.id);
    const target = this.resolveInside(this.recordsDir, `${record.id}.json`);
    atomicWriteJson(target, record);
  }

  async getRecord(documentId: string): Promise<DocumentRecord | null> {
    if (!SAFE_ID_RE.test(documentId)) return null;
    const target = this.resolveInside(this.recordsDir, `${documentId}.json`);
    if (!fs.existsSync(target)) return null;
    return JSON.parse(fs.readFileSync(target, "utf8")) as DocumentRecord;
  }

  async listRecordsBySession(sessionId: string): Promise<DocumentRecord[]> {
    const files = fs.readdirSync(this.recordsDir).filter((f) => f.endsWith(".json"));
    const records: DocumentRecord[] = [];
    for (const file of files) {
      try {
        const rec = JSON.parse(fs.readFileSync(path.join(this.recordsDir, file), "utf8")) as DocumentRecord;
        if (rec.sessionId === sessionId) records.push(rec);
      } catch {
        // Ignore corrupt single record files without crashing list endpoint
      }
    }
    return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listIncompleteRecords(): Promise<DocumentRecord[]> {
    const files = fs.readdirSync(this.recordsDir).filter((f) => f.endsWith(".json"));
    const records: DocumentRecord[] = [];
    for (const file of files) {
      try {
        const rec = JSON.parse(fs.readFileSync(path.join(this.recordsDir, file), "utf8")) as DocumentRecord;
        if (rec.status === "submitted" || rec.status === "processing") {
          records.push(rec);
        }
      } catch {
        // Ignore corrupt record
      }
    }
    return records;
  }

  async saveParsedDocument(documentId: string, parsed: ParsedDocument, rawPayload?: unknown): Promise<void> {
    this.assertSafeId(documentId);
    if (rawPayload !== undefined) {
      const rawTarget = this.resolveInside(this.rawDir, `${documentId}.json`);
      atomicWriteJson(rawTarget, rawPayload);
      parsed.rawResultPath = rawTarget;
    }
    const target = this.resolveInside(this.parsedDir, `${documentId}.json`);
    atomicWriteJson(target, parsed);
  }

  async getParsedDocument(documentId: string): Promise<ParsedDocument | null> {
    if (!SAFE_ID_RE.test(documentId)) return null;
    const target = this.resolveInside(this.parsedDir, `${documentId}.json`);
    if (!fs.existsSync(target)) return null;
    return JSON.parse(fs.readFileSync(target, "utf8")) as ParsedDocument;
  }

  async saveAnalysisReport(report: AnalysisReport): Promise<void> {
    this.assertSafeId(report.documentId);
    const target = this.resolveInside(this.analysisDir, `${report.documentId}.json`);
    atomicWriteJson(target, report);
  }

  async getAnalysisReport(documentId: string): Promise<AnalysisReport | null> {
    if (!SAFE_ID_RE.test(documentId)) return null;
    const target = this.resolveInside(this.analysisDir, `${documentId}.json`);
    if (!fs.existsSync(target)) return null;
    return JSON.parse(fs.readFileSync(target, "utf8")) as AnalysisReport;
  }

  private async withWriteLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.writeLocks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.writeLocks.set(key, prev.then(() => next));
    await prev;
    try {
      return await fn();
    } finally {
      release();
      if (this.writeLocks.get(key) === next) {
        this.writeLocks.delete(key);
      }
    }
  }

  async appendAnalysisEvent(event: AnalysisEvent): Promise<void> {
    this.assertSafeId(event.documentId);
    await this.withWriteLock(`analysis-events:${event.documentId}`, async () => {
      const target = this.resolveInside(this.analysisEventsDir, `${event.documentId}.json`);
      const existing = fs.existsSync(target)
        ? (JSON.parse(fs.readFileSync(target, "utf8")) as AnalysisEvent[])
        : [];
      existing.push(event);
      atomicWriteJson(target, existing);
    });
  }

  async getAnalysisEvents(documentId: string): Promise<AnalysisEvent[]> {
    if (!SAFE_ID_RE.test(documentId)) return [];
    const target = this.resolveInside(this.analysisEventsDir, `${documentId}.json`);
    if (!fs.existsSync(target)) return [];
    return JSON.parse(fs.readFileSync(target, "utf8")) as AnalysisEvent[];
  }

  async appendEvent(event: DocumentEvent): Promise<void> {
    this.assertSafeId(event.documentId);
    await this.withWriteLock(`events:${event.documentId}`, async () => {
      const target = this.resolveInside(this.eventsDir, `${event.documentId}.json`);
      const existing = fs.existsSync(target)
        ? (JSON.parse(fs.readFileSync(target, "utf8")) as DocumentEvent[])
        : [];
      existing.push(event);
      atomicWriteJson(target, existing);
    });
  }

  async getEvents(documentId: string): Promise<DocumentEvent[]> {
    if (!SAFE_ID_RE.test(documentId)) return [];
    const target = this.resolveInside(this.eventsDir, `${documentId}.json`);
    if (!fs.existsSync(target)) return [];
    return JSON.parse(fs.readFileSync(target, "utf8")) as DocumentEvent[];
  }

  async deleteDocument(documentId: string): Promise<boolean> {
    const rec = await this.getRecord(documentId);
    if (!rec) return false;
    const targets = [
      this.resolveInside(this.uploadsDir, rec.storedFilename),
      this.resolveInside(this.recordsDir, `${documentId}.json`),
      this.resolveInside(this.parsedDir, `${documentId}.json`),
      this.resolveInside(this.rawDir, `${documentId}.json`),
      this.resolveInside(this.eventsDir, `${documentId}.json`),
      this.resolveInside(this.analysisDir, `${documentId}.json`),
      this.resolveInside(this.analysisEventsDir, `${documentId}.json`),
    ];
    for (const file of targets) {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
    return true;
  }

  async pruneExpired(nowMs = Date.now()): Promise<string[]> {
    const deleted: string[] = [];
    const files = fs.readdirSync(this.recordsDir).filter((f) => f.endsWith(".json"));
    for (const file of files) {
      try {
        const rec = JSON.parse(fs.readFileSync(path.join(this.recordsDir, file), "utf8")) as DocumentRecord;
        if (Date.parse(rec.expiresAt) <= nowMs) {
          if (await this.deleteDocument(rec.id)) {
            deleted.push(rec.id);
          }
        }
      } catch {
        // Ignore
      }
    }
    return deleted;
  }
}
