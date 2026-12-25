import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { DocumentCategorySchema } from "../types/document.js";
import { FileValidationError } from "../utils/file-validation.js";
import type { DocumentService } from "../services/document-service.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLE_RENTAL_PDF = path.resolve(__dirname, "../../../samples/synthetic-rental-agreement.pdf");

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{12,64}$/;

function resolveSessionId(req: FastifyRequest, reply: FastifyReply): string {
  const headerVal = req.headers["x-session-id"];
  const raw = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  if (raw && SESSION_ID_RE.test(raw.trim())) {
    return raw.trim();
  }
  const generated = `sess_${crypto.randomBytes(12).toString("hex")}`;
  reply.header("x-session-id", generated);
  return generated;
}

export async function documentRoutes(
  app: FastifyInstance,
  opts: { documentService: DocumentService }
): Promise<void> {
  const { documentService } = opts;

  app.post("/api/documents", async (req, reply) => {
    const sessionId = resolveSessionId(req, reply);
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
    const wait = String(fields?.wait?.value ?? "false").toLowerCase() === "true";

    try {
      const doc = await documentService.createAndSubmitDocument({
        sessionId,
        buffer,
        filename: data.filename,
        category,
        language,
        waitForCompletion: wait,
      });
      return reply.code(wait ? 200 : 202).send({ sessionId, document: doc });
    } catch (err) {
      if (err instanceof FileValidationError) {
        return reply.code(err.statusCode).send({ error: err.message, code: err.code });
      }
      throw err;
    }
  });

  app.post("/api/documents/sample", async (req, reply) => {
    const sessionId = resolveSessionId(req, reply);
    if (!fs.existsSync(SAMPLE_RENTAL_PDF)) {
      return reply.code(404).send({ error: "Sample rental PDF is missing on server." });
    }
    const buffer = fs.readFileSync(SAMPLE_RENTAL_PDF);
    const doc = await documentService.createAndSubmitDocument({
      sessionId,
      buffer,
      filename: "synthetic-rental-agreement.pdf",
      category: "rental",
      language: "en-IN",
      waitForCompletion: false,
    });
    return reply.code(202).send({ sessionId, document: doc });
  });

  app.get("/api/documents", async (req, reply) => {
    const sessionId = resolveSessionId(req, reply);
    const documents = await documentService.listDocuments(sessionId);
    return { sessionId, documents };
  });

  app.get<{ Params: { id: string } }>("/api/documents/:id", async (req, reply) => {
    const sessionId = resolveSessionId(req, reply);
    const doc = await documentService.getDocument(sessionId, req.params.id, true);
    if (!doc) {
      return reply.code(404).send({ error: "Document not found." });
    }
    return { document: doc };
  });

  app.get<{ Params: { id: string } }>("/api/documents/:id/file", async (req, reply) => {
    const sessionId = resolveSessionId(req, reply);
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
    const sessionId = resolveSessionId(req, reply);
    const doc = await documentService.retryDocument(sessionId, req.params.id);
    if (!doc) {
      return reply.code(404).send({ error: "Document not found." });
    }
    return reply.code(202).send({ document: doc });
  });

  app.get<{ Params: { id: string }; Querystring: { sessionId?: string } }>(
    "/api/documents/:id/events",
    async (req, reply) => {
      const querySession = req.query?.sessionId?.trim();
      const sessionId =
        querySession && SESSION_ID_RE.test(querySession)
          ? querySession
          : resolveSessionId(req, reply);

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
    const sessionId = resolveSessionId(req, reply);
    const ok = await documentService.deleteDocument(sessionId, req.params.id);
    if (!ok) {
      return reply.code(404).send({ error: "Document not found." });
    }
    return { deleted: true, id: req.params.id };
  });
}
