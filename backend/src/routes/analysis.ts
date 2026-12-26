import type { FastifyInstance, FastifyRequest } from "fastify";
import { SUPPORTED_LANGUAGES } from "../config/languages.js";
import type { AgentOrchestrator } from "../services/agent-orchestrator.js";
import type { DocumentRepository } from "../services/storage-service.js";

const SESSION_ID_RE = /^[a-zA-Z0-9_-]{12,64}$/;

function getSessionId(req: FastifyRequest, querySession?: string): string | null {
  if (querySession && SESSION_ID_RE.test(querySession.trim())) {
    return querySession.trim();
  }
  const headerVal = req.headers["x-session-id"];
  const raw = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  if (raw && SESSION_ID_RE.test(raw.trim())) {
    return raw.trim();
  }
  return null;
}

export async function analysisRoutes(
  app: FastifyInstance,
  opts: { orchestrator: AgentOrchestrator; storage: DocumentRepository }
): Promise<void> {
  const { orchestrator, storage } = opts;

  app.get("/api/languages", async () => {
    return {
      languages: SUPPORTED_LANGUAGES,
      indianLanguageCount: SUPPORTED_LANGUAGES.filter((l) => l.isIndianLanguage).length,
    };
  });

  app.post<{ Params: { id: string }; Body: { wait?: boolean } | undefined }>(
    "/api/documents/:id/analyze",
    async (req, reply) => {
      const sessionId = getSessionId(req);
      if (!sessionId) {
        return reply.code(400).send({ error: "Missing valid x-session-id header." });
      }
      const doc = await storage.getRecord(req.params.id);
      if (!doc || doc.sessionId !== sessionId) {
        return reply.code(404).send({ error: "Document not found." });
      }
      if (doc.status !== "completed" && doc.status !== "partially_completed") {
        return reply.code(409).send({
          error: `Document parsing is not complete (status: ${doc.status}).`,
        });
      }
      const parsed = await storage.getParsedDocument(doc.id);
      if (!parsed) {
        return reply.code(409).send({ error: "Parsed document data is unavailable." });
      }

      const wait =
        typeof req.body?.wait === "boolean"
          ? req.body.wait
          : process.env.VERCEL === "1";
      if (wait) {
        const report = await orchestrator.runAnalysis({
          documentId: doc.id,
          parsed,
          categoryHint: doc.category,
          languageHint: doc.language,
        });
        return { analysis: report };
      }

      if (!orchestrator.isRunning(doc.id)) {
        void orchestrator
          .runAnalysis({
            documentId: doc.id,
            parsed,
            categoryHint: doc.category,
            languageHint: doc.language,
          })
          .catch((err) => {
            app.log.error({ docId: doc.id, err: String(err) }, "Background analysis failed");
          });
      }

      return reply.code(202).send({
        documentId: doc.id,
        status: "running",
        eventsUrl: `/api/documents/${doc.id}/analysis/events`,
      });
    }
  );

  app.get<{ Params: { id: string } }>("/api/documents/:id/analysis", async (req, reply) => {
    const sessionId = getSessionId(req);
    if (!sessionId) {
      return reply.code(400).send({ error: "Missing valid x-session-id header." });
    }
    const doc = await storage.getRecord(req.params.id);
    if (!doc || doc.sessionId !== sessionId) {
      return reply.code(404).send({ error: "Document not found." });
    }
    const report = await storage.getAnalysisReport(doc.id);
    if (!report) {
      return reply.code(404).send({ error: "Analysis report not found. Trigger POST /analyze first." });
    }
    const events = await storage.getAnalysisEvents(doc.id);
    return { analysis: report, events };
  });

  app.get<{ Params: { id: string }; Querystring: { sessionId?: string } }>(
    "/api/documents/:id/analysis/events",
    async (req, reply) => {
      const sessionId = getSessionId(req, req.query?.sessionId);
      if (!sessionId) {
        return reply.code(400).send({ error: "Missing valid sessionId." });
      }
      const doc = await storage.getRecord(req.params.id);
      if (!doc || doc.sessionId !== sessionId) {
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

      const existing = await storage.getAnalysisEvents(doc.id);
      for (const evt of existing) {
        send(evt);
      }

      const report = await storage.getAnalysisReport(doc.id);
      if (report && (report.status === "completed" || report.status === "failed")) {
        reply.raw.end();
        return;
      }

      const unsubscribe = orchestrator.subscribe(doc.id, (evt) => {
        send(evt);
        if (evt.agent === "orchestrator" && (evt.status === "failed" || evt.message.startsWith("Final Document Intelligence Report ready"))) {
          unsubscribe();
          reply.raw.end();
        }
      });

      const keepAlive = setInterval(() => {
        reply.raw.write(": ping\n\n");
      }, 15000);

      req.raw.on("close", () => {
        clearInterval(keepAlive);
        unsubscribe();
      });
    }
  );
}
