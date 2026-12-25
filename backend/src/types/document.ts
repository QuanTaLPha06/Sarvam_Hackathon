import { z } from "zod";

export const DocumentCategorySchema = z.enum([
  "auto",
  "rental",
  "insurance",
  "loan",
  "government",
]);
export type DocumentCategory = z.infer<typeof DocumentCategorySchema>;

export const DocumentJobStatusSchema = z.enum([
  "uploaded",
  "submitted",
  "processing",
  "completed",
  "partially_completed",
  "failed",
  "rejected",
]);
export type DocumentJobStatus = z.infer<typeof DocumentJobStatusSchema>;

export const BoundingBoxSchema = z.object({
  x1: z.number(),
  y1: z.number(),
  x2: z.number(),
  y2: z.number(),
});
export type BoundingBox = z.infer<typeof BoundingBoxSchema>;

export const ParsedBlockSchema = z.object({
  blockId: z.string(),
  pageNumber: z.number().int().positive(),
  order: z.number().int().nonnegative(),
  type: z.string().default("text"),
  text: z.string(),
  bbox: BoundingBoxSchema.optional(),
  bboxNorm: BoundingBoxSchema.optional(),
  confidence: z.number().min(0).max(1).optional(),
});
export type ParsedBlock = z.infer<typeof ParsedBlockSchema>;

export const ParsedPageSchema = z.object({
  pageNumber: z.number().int().positive(),
  width: z.number().optional(),
  height: z.number().optional(),
  markdown: z.string(),
  blocks: z.array(ParsedBlockSchema),
});
export type ParsedPage = z.infer<typeof ParsedPageSchema>;

export const ParsedDocumentSchema = z.object({
  provider: z.literal("sarvam-doc-ai"),
  jobId: z.string(),
  language: z.string(),
  outputFormat: z.enum(["md", "html", "json"]),
  pageCount: z.number().int().nonnegative(),
  pages: z.array(ParsedPageSchema),
  fullText: z.string(),
  parsedAt: z.string(),
  rawResultPath: z.string().optional(),
});
export type ParsedDocument = z.infer<typeof ParsedDocumentSchema>;

export const DocumentEventSchema = z.object({
  id: z.string(),
  documentId: z.string(),
  timestamp: z.string(),
  stage: z.enum([
    "upload",
    "validation",
    "sarvam_submit",
    "sarvam_poll",
    "sarvam_results",
    "retry",
    "complete",
    "error",
    "delete",
  ]),
  status: DocumentJobStatusSchema,
  message: z.string(),
  metadata: z.record(z.unknown()).optional(),
});
export type DocumentEvent = z.infer<typeof DocumentEventSchema>;

export const DocumentRecordSchema = z.object({
  id: z.string(),
  sessionId: z.string(),
  originalFilename: z.string(),
  storedFilename: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().positive(),
  sha256: z.string(),
  detectedPageCount: z.number().int().positive().nullable(),
  category: DocumentCategorySchema,
  language: z.string(),
  status: DocumentJobStatusSchema,
  sarvamJobId: z.string().nullable(),
  parseAttempts: z.number().int().nonnegative(),
  lastError: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  expiresAt: z.string(),
  parsedSummary: z
    .object({
      pageCount: z.number().int().nonnegative(),
      blockCount: z.number().int().nonnegative(),
      charCount: z.number().int().nonnegative(),
      parsedAt: z.string(),
    })
    .nullable(),
});
export type DocumentRecord = z.infer<typeof DocumentRecordSchema>;

export interface PublicDocumentView extends Omit<DocumentRecord, "storedFilename" | "sessionId"> {
  parsed?: ParsedDocument | null;
  events?: DocumentEvent[];
}
