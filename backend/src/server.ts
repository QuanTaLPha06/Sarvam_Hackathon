import { pathToFileURL } from "node:url";
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { getConfig, type AppConfig } from "./config/env.js";
import { LocalStorageService, type DocumentRepository } from "./services/storage-service.js";
import { createFirestoreRepositoryIfConfigured } from "./services/firestore-storage-service.js";
import { SarvamService } from "./services/sarvam-service.js";
import { DocumentService } from "./services/document-service.js";
import { AgentOrchestrator } from "./services/agent-orchestrator.js";
import { healthRoutes } from "./routes/health.js";
import { documentRoutes } from "./routes/documents.js";
import { analysisRoutes } from "./routes/analysis.js";
import { assistantRoutes } from "./routes/assistant.js";
import { voiceRoutes } from "./routes/voice.js";

export async function buildApp(config: AppConfig = getConfig()): Promise<{
  app: FastifyInstance;
  documentService: DocumentService;
  orchestrator: AgentOrchestrator;
  storage: DocumentRepository;
  persistenceMode: "firestore" | "local";
}> {
  const app = Fastify({
    logger: { level: "info" },
    bodyLimit: config.maxFileBytes + 1024 * 1024,
  });

  await app.register(cors, {
    origin: config.PAPERLESS_CORS_ORIGIN.split(",").map((s) => s.trim()),
    methods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-session-id"],
    exposedHeaders: ["x-session-id"],
  });

  await app.register(multipart, {
    limits: {
      fileSize: config.maxFileBytes,
      files: 1,
    },
  });

  // Security headers
  app.addHook("onSend", async (_req, reply, payload) => {
    reply.header("X-Content-Type-Options", "nosniff");
    reply.header("X-Frame-Options", "DENY");
    reply.header("Referrer-Policy", "no-referrer");
    return payload;
  });

  let firestoreRepo = createFirestoreRepositoryIfConfigured({
    serviceAccountJson: config.FIREBASE_SERVICE_ACCOUNT_JSON,
    projectId: config.FIREBASE_PROJECT_ID,
    storageBucket: config.FIREBASE_STORAGE_BUCKET,
  });
  let persistenceMode: "firestore" | "local" = "local";
  if (firestoreRepo) {
    try {
      await firestoreRepo.listRecordsBySession("sess_health_probe_check");
      persistenceMode = "firestore";
    } catch (err) {
      app.log.warn(
        { err: err instanceof Error ? err.message : String(err) },
        "Firestore configured but unavailable (enable Cloud Firestore API & database); falling back cleanly to local storage."
      );
      firestoreRepo = null;
    }
  }
  const storage: DocumentRepository = firestoreRepo ?? new LocalStorageService(config.PAPERLESS_DATA_DIR);
  const sarvam = new SarvamService({
    apiKey: config.SARVAM_API_KEY,
    baseUrl: config.SARVAM_BASE_URL,
    timeoutMs: config.SARVAM_TIMEOUT_MS,
    maxRetries: config.SARVAM_MAX_RETRIES,
  });
  const documentService = new DocumentService(storage, sarvam, {
    maxFileBytes: config.maxFileBytes,
    maxPages: config.PAPERLESS_MAX_PAGES,
    fileTtlMs: config.fileTtlMs,
    pollIntervalMs: config.pollIntervalMs,
    pollMaxAttempts: config.pollMaxAttempts,
  });

  const orchestrator = new AgentOrchestrator(storage, sarvam);

  await app.register(healthRoutes, { config, persistenceMode });
  await app.register(documentRoutes, { documentService });
  await app.register(analysisRoutes, { orchestrator, storage });
  await app.register(assistantRoutes, { sarvam, storage });
  await app.register(voiceRoutes, { sarvam });

  app.setErrorHandler((err, _req, reply) => {
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    const message = status >= 500 ? "Internal server error." : err instanceof Error ? err.message : "Request failed.";
    app.log.error({ err: err instanceof Error ? err.message : String(err) }, "Unhandled route error");
    return reply.code(status).send({ error: message });
  });

  return { app, documentService, orchestrator, storage, persistenceMode };
}

async function main() {
  const config = getConfig();
  const { app, documentService } = await buildApp(config);

  documentService.startCleanupTimer();
  const resumed = await documentService.resumeIncompleteJobs();
  if (resumed.length > 0) {
    app.log.info({ count: resumed.length, resumed }, "Resumed interrupted Document AI jobs");
  }

  const shutdown = async () => {
    documentService.stopCleanupTimer();
    await app.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);

  await app.listen({ port: config.PAPERLESS_PORT, host: config.PAPERLESS_HOST });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
