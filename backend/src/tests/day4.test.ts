import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { verifyDubSignature } from "../routes/assistant.js";
import {
  isChunkFallbackError,
  splitBufferIntoBase64Chunks,
} from "../services/firestore-storage-service.js";

test("splitBufferIntoBase64Chunks roundtrips multi-chunk and empty buffers", () => {
  const emptyChunks = splitBufferIntoBase64Chunks(Buffer.alloc(0), 1024);
  assert.equal(emptyChunks.length, 1);
  assert.equal(Buffer.from(emptyChunks[0], "base64").length, 0);

  const original = crypto.randomBytes(2500);
  const chunks = splitBufferIntoBase64Chunks(original, 1000);
  assert.equal(chunks.length, 3);
  const rebuilt = Buffer.concat(chunks.map((c) => Buffer.from(c, "base64")));
  assert.deepEqual(rebuilt, original);
});

test("isChunkFallbackError matches missing bucket 404 and skips real permission failures", () => {
  assert.equal(isChunkFallbackError(new Error("The specified bucket does not exist.")), true);
  assert.equal(isChunkFallbackError(new Error("404 Not Found")), true);
  assert.equal(isChunkFallbackError(new Error("PERMISSION_DENIED: invalid key")), false);
  assert.equal(isChunkFallbackError(new Error("ECONNRESET")), false);
});

test("verifyDubSignature validates matching session+jobId and rejects tampering", () => {
  const secret = "test-hmac-secret";
  const jobId = "2e288fbf-f5d3-40d8-878e-c9f18f339999";
  const sessA = "sess_owner_aaaaaaaa";
  const sessB = "sess_attacker_bbbb";
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${jobId}:${sessA}`)
    .digest("hex")
    .slice(0, 32);

  assert.equal(verifyDubSignature(jobId, sessA, sig, secret), true);
  assert.equal(verifyDubSignature(jobId, sessB, sig, secret), false);
  assert.equal(verifyDubSignature(jobId, sessA, "deadbeef", secret), false);
});
