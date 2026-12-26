import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { SAMPLE_DOCUMENTS } from "../config/samples.js";
import { extractVerifiedSession, verifyFirebaseIdToken } from "../services/auth-service.js";
import { createFirestoreRepositoryIfConfigured } from "../services/firestore-storage-service.js";
import { validateUploadedFile } from "../utils/file-validation.js";

const SAMPLES_DIR = path.resolve(process.cwd(), "../samples");

describe("Multi-category synthetic benchmark suite", () => {
  it("contains all 5 valid synthetic PDFs (risky lease, fair control lease, insurance, loan, govt)", () => {
    assert.equal(SAMPLE_DOCUMENTS.length, 5);
    for (const meta of SAMPLE_DOCUMENTS) {
      const fullPath = path.join(SAMPLES_DIR, meta.filename);
      assert.equal(fs.existsSync(fullPath), true, `Missing ${meta.filename}`);
      const buf = fs.readFileSync(fullPath);
      const res = validateUploadedFile(buf, meta.filename, {
        maxFileBytes: 5 * 1024 * 1024,
        maxPages: 20,
      });
      assert.equal(res.mimeType, "application/pdf");
      assert.ok((res.detectedPageCount ?? 0) >= 2);
    }
  });
});

describe("Firebase ID token verifier hardening", () => {
  it("rejects malformed or unsigned bearer tokens cleanly", async () => {
    assert.equal(await verifyFirebaseIdToken("not-a-jwt", "paperless-a2d86"), null);
    assert.equal(await verifyFirebaseIdToken("a.b.c", "paperless-a2d86"), null);
    assert.equal(await extractVerifiedSession(undefined, "paperless-a2d86"), null);
    assert.equal(await extractVerifiedSession("Basic abc123", "paperless-a2d86"), null);
    assert.equal(await extractVerifiedSession("Bearer invalid.jwt.tok", "paperless-a2d86"), null);
  });
});

describe("Firestore repository factory", () => {
  it("returns null gracefully when FIREBASE_SERVICE_ACCOUNT_JSON is unset", () => {
    const repo = createFirestoreRepositoryIfConfigured({
      serviceAccountJson: "",
      projectId: "paperless-a2d86",
      storageBucket: "paperless-a2d86.firebasestorage.app",
    });
    assert.equal(repo, null);
  });
});
