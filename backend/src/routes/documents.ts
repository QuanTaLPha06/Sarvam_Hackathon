import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { SAMPLE_BY_ID, SAMPLE_DOCUMENTS } from "../config/samples.js";
import { DocumentCategorySchema } from "../types/document.js";
import { FileValidationError } from "../utils/file-validation.js";
import type { DocumentService } from "../services/document-service.js";
import { resolveRequestSession, resolveSseSession } from "../services/auth-service.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
function resolveSamplesDir(): string {
  const candidates = [
    path.resolve(__dirname, "../../../samples"),
    path.resolve(process.cwd(), "samples"),
    path.resolve(process.cwd(), "../samples"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "synthetic-rental-agreement.pdf"))) {
      return dir;
    }
  }
  return candidates[0];
}
const SAMPLES_DIR = resolveSamplesDir();

async function resolveSessionId(req: FastifyRequest, reply: FastifyReply): Promise<string | null> {
  return resolveRequestSession(req, reply, { allowCreate: true });
}

export async function documentRoutes(
  app: FastifyInstance,
  opts: { documentService: DocumentService }
): Promise<void> {
  const { documentService } = opts;

  app.get("/api/samples", async () => {
    return { samples: SAMPLE_DOCUMENTS };
  });

  app.post("/api/documents", async (req, reply) => {
    const sessionId = await resolveSessionId(req, reply);
    if (!sessionId) return;
    const data = await req.file();
    if (!data) {
      return reply.code(400).send({ error: "No file uploaded. Use multipart/form-data field 'file'." });
    }

    const buffer = await data.toBuffer();
    const fields = data.fields as Record<string, { value?: unknown } | undefined>;
    const rawCategory = String(fields?.category?.value ?? "auto").trim();
    const parsedCat = DocumentCategorySchema.safeParse(rawCategory);
    const category = parsedCat.success ? parsedCat.data : "auto";
    const language = String(fields?.language?.value ?? "en-IN").trim() || "en-IN";
    const waitParam = String(fields?.wait?.value ?? "").toLowerCase();
    const wait = waitParam ? waitParam === "true" : process.env.VERCEL === "1";

    try {
      const doc = await documentService.createAndSubmitDocument({
        sessionId,
        buffer,
        filename: data.filename,
        category,
        language,
        waitForCompletion: wait,
      });
      if (wait && (doc.status === "failed" || doc.status === "rejected")) {
        return reply.code(502).send({
          sessionId,
          error: doc.lastError || `Document parsing ended with status '${doc.status}'.`,
          document: doc,
        });
      }
      return reply.code(wait ? 200 : 202).send({ sessionId, document: doc });
    } catch (err) {
      if (err instanceof FileValidationError) {
        return reply.code(err.statusCode).send({ error: err.message, code: err.code });
      }
      throw err;
    }
  });

  app.post<{ Body: { sampleId?: string } | undefined }>(
    "/api/documents/sample",
    async (req, reply) => {
      const sessionId = await resolveSessionId(req, reply);
      if (!sessionId) return;
      const requestedId = (req.body?.sampleId ?? "rental").trim();
      const meta = SAMPLE_BY_ID.get(requestedId as typeof SAMPLE_DOCUMENTS[number]["id"]);
      if (!meta) {
        return reply.code(400).send({ error: `Unknown sampleId '${requestedId}'.` });
      }
      const pdfPath = path.join(SAMPLES_DIR, meta.filename);
      if (!fs.existsSync(pdfPath)) {
        return reply.code(404).send({ error: `Sample PDF '${meta.filename}' is missing on server.` });
      }
      const buffer = fs.readFileSync(pdfPath);
      const wait = process.env.VERCEL === "1";
      const doc = await documentService.createAndSubmitDocument({
        sessionId,
        buffer,
        filename: meta.filename,
        category: meta.category,
        language: "en-IN",
        waitForCompletion: wait,
      });
      if (wait && (doc.status === "failed" || doc.status === "rejected")) {
        return reply.code(502).send({
          sessionId,
          error: doc.lastError || `Sample parsing ended with status '${doc.status}'.`,
          document: doc,
        });
      }
      return reply.code(wait ? 200 : 202).send({ sessionId, document: doc });
    }
  );

  app.get("/api/documents", async (req, reply) => {
    const sessionId = await resolveSessionId(req, reply);
    if (!sessionId) return;
    const documents = await documentService.listDocuments(sessionId);
    return { sessionId, documents };
  });

  app.get<{ Params: { id: string } }>("/api/documents/:id", async (req, reply) => {
    const sessionId = await resolveSessionId(req, reply);
    if (!sessionId) return;
    const doc = await documentService.getDocument(sessionId, req.params.id, true);
    if (!doc) {
      return reply.code(404).send({ error: "Document not found." });
    }
    return { document: doc };
  });

  app.get<{ Params: { id: string } }>("/api/documents/:id/file", async (req, reply) => {
    const sessionId = await resolveSessionId(req, reply);
    if (!sessionId) return;
    const file = await documentService.getOriginalFile(sessionId, req.params.id);
    if (!file) {
      return reply.code(404).send({ error: "Document file not found." });
    }
    reply.header("Content-Type", file.mimeType);
    reply.header("Content-Disposition", `inline; filename="${file.filename}"`);
    reply.header("Cache-Control", "private, max-age=300");
    return reply.send(file.buffer);
  });

  app.post<{ Params: { id: string } }>("/api/documents/:id/retry", async (req, reply) => {
    const sessionId = await resolveSessionId(req, reply);
    if (!sessionId) return;
    const doc = await documentService.retryDocument(sessionId, req.params.id);
    if (!doc) {
      return reply.code(404).send({ error: "Document not found." });
    }
    return reply.code(202).send({ document: doc });
  });

  app.get<{ Params: { id: string }; Querystring: { sessionId?: string; token?: string } }>(
    "/api/documents/:id/events",
    async (req, reply) => {
      const sessionId = await resolveSseSession(req, reply, req.query);
      if (!sessionId) return;

      const doc = await documentService.getDocument(sessionId, req.params.id, false);
      if (!doc) {
        return reply.code(404).send({ error: "Document not found." });
      }

      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      });

      const send = (payload: unknown) => {
        reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
      };

      // Replay existing real execution events immediately
      for (const evt of doc.events ?? []) {
        send(evt);
      }

      const unsubscribe = documentService.subscribe(req.params.id, (evt) => {
        send(evt);
        if (evt.stage === "complete" || evt.stage === "error" || evt.stage === "delete") {
          unsubscribe();
          reply.raw.end();
        }
      });

      // Keep-alive ping so proxies do not drop long Document AI parses
      const keepAlive = setInterval(() => {
        reply.raw.write(": ping\n\n");
      }, 15000);

      req.raw.on("close", () => {
        clearInterval(keepAlive);
        unsubscribe();
      });

      if (
        doc.status === "completed" ||
        doc.status === "partially_completed" ||
        doc.status === "failed" ||
        doc.status === "rejected"
      ) {
        clearInterval(keepAlive);
        unsubscribe();
        reply.raw.end();
      }
    }
  );

  app.delete<{ Params: { id: string } }>("/api/documents/:id", async (req, reply) => {
    const sessionId = await resolveSessionId(req, reply);
    if (!sessionId) return;
    const ok = await documentService.deleteDocument(sessionId, req.params.id);
    if (!ok) {
      return reply.code(404).send({ error: "Document not found." });
    }
    return { deleted: true, id: req.params.id };
  });
}
