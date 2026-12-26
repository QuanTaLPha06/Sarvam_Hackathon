import type { FastifyInstance } from "fastify";
import type { AppConfig } from "../config/env.js";

export async function healthRoutes(
  app: FastifyInstance,
  opts: { config: AppConfig; persistenceMode?: "firestore" | "local" }
): Promise<void> {
  app.get("/api/health", async () => {
    return {
      status: "ok",
      service: "paperless-backend",
      phase: 2,
      sarvamConfigured: Boolean(opts.config.SARVAM_API_KEY),
      persistence: opts.persistenceMode ?? "local",
      limits: {
        maxFileMb: opts.config.PAPERLESS_MAX_FILE_MB,
        maxPages: opts.config.PAPERLESS_MAX_PAGES,
        fileTtlHours: opts.config.PAPERLESS_FILE_TTL_HOURS,
      },
      timestamp: new Date().toISOString(),
    };
  });
}
