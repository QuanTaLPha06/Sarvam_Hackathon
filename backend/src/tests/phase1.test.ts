import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  FileValidationError,
  countPdfPages,
  sanitizeFilename,
  validateUploadedFile,
} from "../utils/file-validation.js";
import { normalizeDocAiResults } from "../services/sarvam-service.js";
import { LocalStorageService } from "../services/storage-service.js";
import type { DocumentRecord } from "../types/document.js";

const SAMPLE_PDF = path.resolve(process.cwd(), "../samples/synthetic-rental-agreement.pdf");

describe("File validation & security", () => {
  it("accepts the valid 3-page synthetic rental PDF", () => {
    const buf = fs.readFileSync(SAMPLE_PDF);
    const res = validateUploadedFile(buf, "synthetic-rental-agreement.pdf", {
      maxFileBytes: 5 * 1024 * 1024,
      maxPages: 20,
    });
    assert.equal(res.mimeType, "application/pdf");
    assert.equal(res.detectedPageCount, 3);
    assert.equal(res.sha256.length, 64);
  });

  it("rejects empty files", () => {
    assert.throws(
      () =>
        validateUploadedFile(Buffer.alloc(0), "empty.pdf", {
          maxFileBytes: 1024 * 1024,
          maxPages: 20,
        }),
      (err: unknown) => err instanceof FileValidationError && err.code === "EMPTY_FILE"
    );
  });

  it("rejects spoofed extension / magic byte mismatch", () => {
    const fakePdf = Buffer.from("not actually a pdf file at all 1234567890", "utf8");
    assert.throws(
      () =>
        validateUploadedFile(fakePdf, "contract.pdf", {
          maxFileBytes: 1024 * 1024,
          maxPages: 20,
        }),
      (err: unknown) => err instanceof FileValidationError && err.code === "INVALID_FILE_SIGNATURE"
    );
  });

  it("rejects unsupported extensions", () => {
    const buf = Buffer.from("MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00", "latin1");
    assert.throws(
      () =>
        validateUploadedFile(buf, "malware.exe", {
          maxFileBytes: 1024 * 1024,
          maxPages: 20,
        }),
      (err: unknown) => err instanceof FileValidationError && err.code === "UNSUPPORTED_FORMAT"
    );
  });

  it("enforces page limit for PDFs", () => {
    const buf = fs.readFileSync(SAMPLE_PDF);
    assert.equal(countPdfPages(buf), 3);
    assert.throws(
      () =>
        validateUploadedFile(buf, "rental.pdf", {
          maxFileBytes: 5 * 1024 * 1024,
          maxPages: 2,
        }),
      (err: unknown) => err instanceof FileValidationError && err.code === "TOO_MANY_PAGES"
    );
  });

  it("sanitizes traversal characters from filenames", () => {
    assert.equal(sanitizeFilename("../../etc/passwd.pdf"), "passwd.pdf");
    assert.equal(sanitizeFilename("my lease (final)\r\n.pdf"), "my_lease_final_.pdf");
  });
});

describe("LocalStorageService session isolation & deletion", () => {
  it("isolates sessions, deletes artifacts, and prunes expired records", async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "paperless-test-"));
    try {
      const repo = new LocalStorageService(tmpDir);
      const baseRec: DocumentRecord = {
        id: "doc_test_123456",
        sessionId: "sess_alpha_123456",
        originalFilename: "lease.pdf",
        storedFilename: "doc_test_123456.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
        sha256: "abc",
        detectedPageCount: 1,
        category: "rental",
        language: "en-IN",
        status: "uploaded",
        sarvamJobId: null,
        parseAttempts: 0,
        lastError: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() - 1000).toISOString(),
        parsedSummary: null,
      };
      await repo.saveUploadedFile(baseRec.storedFilename, Buffer.from("pdfdata"));
      await repo.saveRecord(baseRec);

      assert.equal((await repo.listRecordsBySession("sess_alpha_123456")).length, 1);
      assert.equal((await repo.listRecordsBySession("sess_beta_999999")).length, 0);

      const pruned = await repo.pruneExpired(Date.now());
      assert.deepEqual(pruned, ["doc_test_123456"]);
      assert.equal(await repo.getRecord("doc_test_123456"), null);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("normalizeDocAiResults", () => {
  it("preserves page numbers, reading order, layout tags, and bounding boxes", () => {
    const sampleRaw = {
      documents: [
        {
          filename: "sample.pdf",
          pages: [
            {
              page_num: 2,
              image_width: 2480,
              image_height: 3509,
              blocks: [
                {
                  block_id: "p2-b2",
                  layout_tag: "paragraph",
                  reading_order: 2,
                  text: "Deposit retention clause",
                  coordinates: { x1: 209, y1: 300, x2: 2000, y2: 450 },
                  bbox_norm: [0.084, 0.085, 0.806, 0.128],
                },
                {
                  block_id: "p2-b1",
                  layout_tag: "section-title",
                  reading_order: 1,
                  text: "5. Security Deposit",
                  coordinates: [209, 200, 900, 260],
                  bbox_norm: [0.084, 0.057, 0.363, 0.074],
                },
              ],
            },
          ],
        },
      ],
    };

    const parsed = normalizeDocAiResults(sampleRaw, {
      jobId: "job_123",
      language: "en-IN",
      outputFormat: "md",
    });

    assert.equal(parsed.pageCount, 1);
    assert.equal(parsed.pages[0].pageNumber, 2);
    assert.equal(parsed.pages[0].width, 2480);
    assert.equal(parsed.pages[0].height, 3509);
    assert.equal(parsed.pages[0].blocks[0].blockId, "p2-b1");
    assert.deepEqual(parsed.pages[0].blocks[0].bbox, { x1: 209, y1: 200, x2: 900, y2: 260 });
    assert.deepEqual(parsed.pages[0].blocks[0].bboxNorm, { x1: 0.084, y1: 0.057, x2: 0.363, y2: 0.074 });
    assert.equal(parsed.pages[0].blocks[1].type, "paragraph");
    assert.match(parsed.fullText, /--- Page 2 ---/);
  });
});
