import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_ENV_PATH = path.resolve(__dirname, "../../../.env");

function loadDotEnv(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadDotEnv(ROOT_ENV_PATH);

const EnvSchema = z.object({
  SARVAM_API_KEY: z.string().trim().min(1, "SARVAM_API_KEY is required in environment or root .env"),
  SARVAM_BASE_URL: z.string().trim().url().default("https://api.sarvam.ai"),
  SARVAM_TIMEOUT_MS: z.coerce.number().int().min(5000).max(180000).default(60000),
  SARVAM_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  PAPERLESS_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  PAPERLESS_HOST: z.string().trim().min(1).default("127.0.0.1"),
  PAPERLESS_DATA_DIR: z
    .string()
    .trim()
    .min(1)
    .default(
      process.env.VERCEL === "1"
        ? "/tmp/paperless-data"
        : path.resolve(__dirname, "../../data")
    ),
  PAPERLESS_MAX_FILE_MB: z.coerce.number().positive().max(100).default(25),
  PAPERLESS_MAX_PAGES: z.coerce.number().int().min(1).max(20).default(20),
  PAPERLESS_FILE_TTL_HOURS: z.coerce.number().positive().max(720).default(24),
  PAPERLESS_CORS_ORIGIN: z.string().trim().default("http://localhost:3000,http://127.0.0.1:3000"),
  FIREBASE_PROJECT_ID: z.string().trim().default("paperless-a2d86"),
  FIREBASE_STORAGE_BUCKET: z.string().trim().default("paperless-a2d86.firebasestorage.app"),
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().trim().optional(),
});

export type AppConfig = z.infer<typeof EnvSchema> & {
  maxFileBytes: number;
  fileTtlMs: number;
  pollIntervalMs: number;
  pollMaxAttempts: number;
};

let cachedConfig: AppConfig | null = null;

export function getConfig(overrides?: Partial<Record<string, string>>): AppConfig {
  if (cachedConfig && !overrides) return cachedConfig;
  const raw = { ...process.env, ...overrides };
  const parsed = EnvSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment configuration: ${issues}`);
  }
  const cfg: AppConfig = {
    ...parsed.data,
    PAPERLESS_DATA_DIR: path.resolve(parsed.data.PAPERLESS_DATA_DIR),
    maxFileBytes: Math.floor(parsed.data.PAPERLESS_MAX_FILE_MB * 1024 * 1024),
    fileTtlMs: Math.floor(parsed.data.PAPERLESS_FILE_TTL_HOURS * 60 * 60 * 1000),
    pollIntervalMs: 2500,
    pollMaxAttempts: 72, // ~3 minutes max per parse job
  };
  if (!overrides) cachedConfig = cfg;
  return cfg;
}
