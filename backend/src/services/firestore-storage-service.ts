import { cert, getApps, initializeApp, type ServiceAccount } from "firebase-admin/app";
import { FieldValue, getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import type { AnalysisEvent, AnalysisReport } from "../types/analysis.js";
import type { DocumentEvent, DocumentRecord, ParsedDocument } from "../types/document.js";
import type { DocumentRepository } from "./storage-service.js";

const COLS = {
  docs: "paperless_documents",
  parsed: "paperless_parsed",
  analysis: "paperless_analysis",
  events: "paperless_events",
  analysisEvents: "paperless_analysis_events",
  files: "paperless_files",
} as const;

export const FIRESTORE_CHUNK_BYTES = 550 * 1024; // ~734 KB base64, safely under Firestore 1 MiB doc limit

export function isChunkFallbackError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /bucket does not exist|not found|404/i.test(msg);
}

export function splitBufferIntoBase64Chunks(
  content: Buffer,
  chunkSize = FIRESTORE_CHUNK_BYTES
): string[] {
  const totalChunks = Math.max(1, Math.ceil(content.length / chunkSize));
  const out: string[] = [];
  for (let i = 0; i < totalChunks; i++) {
    out.push(content.subarray(i * chunkSize, (i + 1) * chunkSize).toString("base64"));
  }
  return out;
}

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{8,80}$/;
const SAFE_STORED_FILE_RE = /^[a-zA-Z0-9_.-]{8,120}$/;
const configuredFirestoreApps = new Set<string>();

function parseServiceAccount(raw: string): ServiceAccount {
  const trimmed = raw.trim();
  const jsonStr = trimmed.startsWith("{")
    ? trimmed
    : Buffer.from(trimmed, "base64").toString("utf8");
  const parsed = JSON.parse(jsonStr) as Record<string, unknown>;
  if (!parsed.project_id || !parsed.private_key || !parsed.client_email) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON missing project_id, private_key, or client_email.");
  }
  return parsed as unknown as ServiceAccount;
}

/**
 * Strip undefined fields recursively because Firestore rejects `undefined` values by default.
 */
function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/**
 * Production cross-instance persistence backed by Firebase Cloud Firestore + Cloud Storage.
 * Activated automatically whenever FIREBASE_SERVICE_ACCOUNT_JSON is configured.
 */
export class FirestoreStorageService implements DocumentRepository {
  private readonly db: Firestore;
  private readonly bucketName: string;

  constructor(params: { serviceAccountJson: string; projectId: string; storageBucket: string }) {
    const cleanProjectId = params.projectId.trim();
    const cleanBucket = params.storageBucket.trim();
    this.bucketName = cleanBucket;
    const existing = getApps().find((a) => a.name === "paperless-admin");
    const app =
      existing ??
      initializeApp(
        {
          credential: cert(parseServiceAccount(params.serviceAccountJson)),
          projectId: cleanProjectId,
          storageBucket: cleanBucket,
        },
        "paperless-admin"
      );
    this.db = getFirestore(app);
    if (!configuredFirestoreApps.has(app.name)) {
      try {
        this.db.settings({ ignoreUndefinedProperties: true });
      } catch {
        // Already configured by a previous warm instance
      }
      configuredFirestoreApps.add(app.name);
    }
    // Touch storage lazily via getStorage(app).bucket(this.bucketName)
    this.storageApp = app;
  }

  private readonly storageApp: ReturnType<typeof initializeApp>;

  private bucket() {
    return getStorage(this.storageApp).bucket(this.bucketName);
  }

  private assertSafeId(id: string): void {
    if (!SAFE_ID_RE.test(id)) throw new Error("Invalid document identifier.");
  }

  private assertSafeStoredFilename(name: string): void {
    if (!SAFE_STORED_FILE_RE.test(name) || name.includes("..")) {
      throw new Error("Invalid stored filename.");
    }
  }

  async saveUploadedFile(storedFilename: string, content: Buffer): Promise<void> {
    this.assertSafeStoredFilename(storedFilename);
    try {
      const file = this.bucket().file(`paperless/uploads/${storedFilename}`);
      await file.save(content, { resumable: false });
      return;
    } catch (err) {
      if (!isChunkFallbackError(err)) {
        throw err;
      }
    }
    const chunks = splitBufferIntoBase64Chunks(content);
    const metaRef = this.db.collection(COLS.files).doc(storedFilename);
    await metaRef.set({
      storedFilename,
      sizeBytes: content.length,
      chunkCount: chunks.length,
      updatedAt: new Date().toISOString(),
    });
    // Write chunks in parallel batches of 4 for faster serverless uploads
    for (let start = 0; start < chunks.length; start += 4) {
      await Promise.all(
        chunks.slice(start, start + 4).map((data, offset) =>
          metaRef
            .collection("chunks")
            .doc(String(start + offset))
            .set({ index: start + offset, data })
        )
      );
    }
  }

  async readUploadedFile(storedFilename: string): Promise<Buffer> {
    this.assertSafeStoredFilename(storedFilename);
    try {
      const file = this.bucket().file(`paperless/uploads/${storedFilename}`);
      const [buf] = await file.download();
      return buf;
    } catch (err) {
      if (!isChunkFallbackError(err)) {
        throw err;
      }
    }
    const metaRef = this.db.collection(COLS.files).doc(storedFilename);
    const metaSnap = await metaRef.get();
    if (!metaSnap.exists) {
      throw new Error(`Uploaded file '${storedFilename}' not found in Firestore chunks.`);
    }
    const meta = metaSnap.data() as { chunkCount?: number };
    const chunkCount = meta.chunkCount ?? 0;
    const parts: Buffer[] = new Array(chunkCount);
    for (let start = 0; start < chunkCount; start += 4) {
      const indices = Array.from(
        { length: Math.min(4, chunkCount - start) },
        (_, offset) => start + offset
      );
      await Promise.all(
        indices.map(async (i) => {
          const snap = await metaRef.collection("chunks").doc(String(i)).get();
          if (!snap.exists) {
            throw new Error(`Missing chunk ${i} for '${storedFilename}'.`);
          }
          const data = snap.data() as { data: string };
          parts[i] = Buffer.from(data.data, "base64");
        })
      );
    }
    return Buffer.concat(parts);
  }

  async saveRecord(record: DocumentRecord): Promise<void> {
    this.assertSafeId(record.id);
    await this.db.collection(COLS.docs).doc(record.id).set(stripUndefined(record));
  }

  async getRecord(documentId: string): Promise<DocumentRecord | null> {
    if (!SAFE_ID_RE.test(documentId)) return null;
    const snap = await this.db.collection(COLS.docs).doc(documentId).get();
    if (!snap.exists) return null;
    return snap.data() as DocumentRecord;
  }

  async listRecordsBySession(sessionId: string): Promise<DocumentRecord[]> {
    const snap = await this.db
      .collection(COLS.docs)
      .where("sessionId", "==", sessionId)
      .get();
    const list = snap.docs.map((d) => d.data() as DocumentRecord);
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async listIncompleteRecords(): Promise<DocumentRecord[]> {
    const snap = await this.db
      .collection(COLS.docs)
      .where("status", "in", ["submitted", "processing"])
      .get();
    return snap.docs.map((d) => d.data() as DocumentRecord);
  }

  async saveParsedDocument(documentId: string, parsed: ParsedDocument): Promise<void> {
    this.assertSafeId(documentId);
    const { rawResultPath: _r, ...cleanParsed } = parsed;
    await this.db.collection(COLS.parsed).doc(documentId).set(stripUndefined(cleanParsed));
  }

  async getParsedDocument(documentId: string): Promise<ParsedDocument | null> {
    if (!SAFE_ID_RE.test(documentId)) return null;
    const snap = await this.db.collection(COLS.parsed).doc(documentId).get();
    if (!snap.exists) return null;
    return snap.data() as ParsedDocument;
  }

  async saveAnalysisReport(report: AnalysisReport): Promise<void> {
    this.assertSafeId(report.documentId);
    await this.db.collection(COLS.analysis).doc(report.documentId).set(stripUndefined(report));
  }

  async getAnalysisReport(documentId: string): Promise<AnalysisReport | null> {
    if (!SAFE_ID_RE.test(documentId)) return null;
    const snap = await this.db.collection(COLS.analysis).doc(documentId).get();
    if (!snap.exists) return null;
    return snap.data() as AnalysisReport;
  }

  async appendEvent(event: DocumentEvent): Promise<void> {
    this.assertSafeId(event.documentId);
    await this.db
      .collection(COLS.events)
      .doc(event.documentId)
      .set({ items: FieldValue.arrayUnion(stripUndefined(event)) }, { merge: true });
  }

  async getEvents(documentId: string): Promise<DocumentEvent[]> {
    if (!SAFE_ID_RE.test(documentId)) return [];
    const snap = await this.db.collection(COLS.events).doc(documentId).get();
    if (!snap.exists) return [];
    const data = snap.data() as { items?: DocumentEvent[] };
    return Array.isArray(data.items) ? data.items : [];
  }

  async appendAnalysisEvent(event: AnalysisEvent): Promise<void> {
    this.assertSafeId(event.documentId);
    await this.db
      .collection(COLS.analysisEvents)
      .doc(event.documentId)
      .set({ items: FieldValue.arrayUnion(stripUndefined(event)) }, { merge: true });
  }

  async getAnalysisEvents(documentId: string): Promise<AnalysisEvent[]> {
    if (!SAFE_ID_RE.test(documentId)) return [];
    const snap = await this.db.collection(COLS.analysisEvents).doc(documentId).get();
    if (!snap.exists) return [];
    const data = snap.data() as { items?: AnalysisEvent[] };
    return Array.isArray(data.items) ? data.items : [];
  }

  async deleteDocument(documentId: string): Promise<boolean> {
    const rec = await this.getRecord(documentId);
    if (!rec) return false;
    const deleteChunkedFile = async () => {
      const metaRef = this.db.collection(COLS.files).doc(rec.storedFilename);
      const chunksSnap = await metaRef.collection("chunks").get();
      await Promise.allSettled(chunksSnap.docs.map((d) => d.ref.delete()));
      await metaRef.delete();
    };
    await Promise.allSettled([
      this.bucket().file(`paperless/uploads/${rec.storedFilename}`).delete({ ignoreNotFound: true }),
      deleteChunkedFile(),
      this.db.collection(COLS.docs).doc(documentId).delete(),
      this.db.collection(COLS.parsed).doc(documentId).delete(),
      this.db.collection(COLS.analysis).doc(documentId).delete(),
      this.db.collection(COLS.events).doc(documentId).delete(),
      this.db.collection(COLS.analysisEvents).doc(documentId).delete(),
    ]);
    return true;
  }

  async pruneExpired(nowMs = Date.now()): Promise<string[]> {
    const cutoffIso = new Date(nowMs).toISOString();
    const snap = await this.db
      .collection(COLS.docs)
      .where("expiresAt", "<=", cutoffIso)
      .limit(50)
      .get();
    const deleted: string[] = [];
    for (const d of snap.docs) {
      if (await this.deleteDocument(d.id)) {
        deleted.push(d.id);
      }
    }
    return deleted;
  }
}

export function createFirestoreRepositoryIfConfigured(cfg: {
  serviceAccountJson?: string;
  projectId: string;
  storageBucket: string;
}): FirestoreStorageService | null {
  if (!cfg.serviceAccountJson || !cfg.serviceAccountJson.trim()) return null;
  return new FirestoreStorageService({
    serviceAccountJson: cfg.serviceAccountJson,
    projectId: cfg.projectId,
    storageBucket: cfg.storageBucket,
  });
}
