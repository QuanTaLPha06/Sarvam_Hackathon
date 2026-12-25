import crypto from "node:crypto";
import path from "node:path";

export type AllowedMime = "application/pdf" | "image/png" | "image/jpeg" | "image/webp";

export interface ValidatedFile {
  safeFilename: string;
  mimeType: AllowedMime;
  extension: string;
  sizeBytes: number;
  sha256: string;
  detectedPageCount: number | null;
}

export class FileValidationError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(message: string, code = "INVALID_FILE", statusCode = 400) {
    super(message);
    this.name = "FileValidationError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

const MIME_BY_EXT: Record<string, AllowedMime> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
};

function detectMimeFromMagicBytes(buffer: Buffer): AllowedMime | null {
  if (buffer.length < 12) return null;

  // PDF: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return "application/pdf";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }

  return null;
}

export function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || "document").replace(/[\r\n\0]/g, "");
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/_+/g, "_");
  if (!cleaned || cleaned === "." || cleaned === "..") {
    return "document";
  }
  return cleaned.slice(0, 120);
}

/**
 * Best-effort PDF page count check before sending to Sarvam Document AI.
 * Rejects clearly corrupt PDFs missing EOF markers or page objects.
 */
export function countPdfPages(buffer: Buffer): number {
  const text = buffer.toString("latin1");
  if (!text.includes("%%EOF") && !text.includes("/Type /Page") && !text.includes("/Type/Page")) {
    throw new FileValidationError(
      "Malformed PDF file: missing document structure markers.",
      "MALFORMED_PDF",
      400
    );
  }
  // Match /Type /Page (not /Pages)
  const pageMatches = text.match(/\/Type\s*\/Page(?![a-zA-Z])/g);
  if (pageMatches && pageMatches.length > 0) {
    return pageMatches.length;
  }
  // Fallback: inspect /Count N inside /Pages dictionary
  const countMatches = [...text.matchAll(/\/Count\s+(\d+)/g)].map((m) => Number(m[1]));
  if (countMatches.length > 0) {
    const maxCount = Math.max(...countMatches.filter((n) => Number.isFinite(n) && n > 0));
    if (Number.isFinite(maxCount) && maxCount > 0) return maxCount;
  }
  throw new FileValidationError(
    "Malformed PDF file: could not detect any readable pages.",
    "MALFORMED_PDF",
    400
  );
}

export function validateUploadedFile(
  buffer: Buffer,
  rawFilename: string,
  limits: { maxFileBytes: number; maxPages: number }
): ValidatedFile {
  if (!buffer || buffer.length === 0) {
    throw new FileValidationError("Uploaded file is empty.", "EMPTY_FILE", 400);
  }
  if (buffer.length > limits.maxFileBytes) {
    const maxMb = (limits.maxFileBytes / (1024 * 1024)).toFixed(0);
    throw new FileValidationError(
      `File exceeds the maximum allowed size of ${maxMb} MB.`,
      "FILE_TOO_LARGE",
      413
    );
  }

  const safeFilename = sanitizeFilename(rawFilename);
  const ext = path.extname(safeFilename).toLowerCase();
  const extMime = MIME_BY_EXT[ext];
  if (!extMime) {
    throw new FileValidationError(
      "Unsupported file extension. Upload a PDF, PNG, JPEG, or WEBP document.",
      "UNSUPPORTED_FORMAT",
      415
    );
  }

  const magicMime = detectMimeFromMagicBytes(buffer);
  if (!magicMime) {
    throw new FileValidationError(
      "File content does not match a valid PDF or image format.",
      "INVALID_FILE_SIGNATURE",
      400
    );
  }
  if (magicMime !== extMime) {
    throw new FileValidationError(
      `File extension (${ext}) does not match actual file type (${magicMime}).`,
      "MIME_MISMATCH",
      400
    );
  }

  let detectedPageCount: number | null = 1;
  if (magicMime === "application/pdf") {
    detectedPageCount = countPdfPages(buffer);
    if (detectedPageCount > limits.maxPages) {
      throw new FileValidationError(
        `Document has ${detectedPageCount} pages, exceeding the ${limits.maxPages}-page limit for Document AI Parse.`,
        "TOO_MANY_PAGES",
        400
      );
    }
  }

  const sha256 = crypto.createHash("sha256").update(buffer).digest("hex");

  return {
    safeFilename,
    mimeType: magicMime,
    extension: ext,
    sizeBytes: buffer.length,
    sha256,
    detectedPageCount,
  };
}
