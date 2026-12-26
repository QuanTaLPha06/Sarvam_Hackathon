import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

interface FastifyInjectResponse {
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  rawPayload: Buffer;
}

interface FastifyLike {
  ready(): Promise<void>;
  inject(opts: {
    method: string;
    url: string;
    headers: Record<string, string>;
    payload?: Buffer;
  }): Promise<FastifyInjectResponse>;
}

let appPromise: Promise<FastifyLike> | null = null;

function resolveBackendEntry(): string {
  const candidates = [
    path.resolve(process.cwd(), "../backend/dist/server.js"),
    path.resolve(process.cwd(), "backend/dist/server.js"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Compiled backend not found. Tried: ${candidates.join(", ")}`);
}

async function getFastifyApp(): Promise<FastifyLike> {
  if (!appPromise) {
    appPromise = (async () => {
      const entryPath = resolveBackendEntry();
      const mod = (await import(/* webpackIgnore: true */ pathToFileURL(entryPath).href)) as {
        buildApp: () => Promise<{ app: FastifyLike }>;
      };
      const { app } = await mod.buildApp();
      await app.ready();
      return app;
    })().catch((err) => {
      // Never cache a rejected initialization promise across requests
      appPromise = null;
      throw err;
    });
  }
  return appPromise;
}

async function handle(req: NextRequest): Promise<Response> {
  try {
    const app = await getFastifyApp();
    const urlObj = new URL(req.url);
    const targetUrl = `${urlObj.pathname}${urlObj.search}`;

    const headers: Record<string, string> = {};
    req.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower === "host" || lower === "content-length" || lower === "connection") return;
      headers[key] = value;
    });

    const hasBody = req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS";
    const payload = hasBody ? Buffer.from(await req.arrayBuffer()) : undefined;

    const injected = await app.inject({
      method: req.method,
      url: targetUrl,
      headers,
      payload,
    });

    const resHeaders = new Headers();
    for (const [key, val] of Object.entries(injected.headers)) {
      if (val === undefined) continue;
      const lower = key.toLowerCase();
      if (lower === "content-length" || lower === "transfer-encoding" || lower === "connection") {
        continue;
      }
      if (Array.isArray(val)) {
        for (const item of val) resHeaders.append(key, item);
      } else {
        resHeaders.set(key, String(val));
      }
    }

    const body =
      req.method === "HEAD" || injected.statusCode === 204 || injected.statusCode === 304
        ? null
        : new Uint8Array(injected.rawPayload);

    return new Response(body, {
      status: injected.statusCode,
      headers: resHeaders,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal API bridge error.";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }
}

export async function GET(req: NextRequest) {
  return handle(req);
}
export async function POST(req: NextRequest) {
  return handle(req);
}
export async function PUT(req: NextRequest) {
  return handle(req);
}
export async function PATCH(req: NextRequest) {
  return handle(req);
}
export async function DELETE(req: NextRequest) {
  return handle(req);
}
export async function OPTIONS(req: NextRequest) {
  return handle(req);
}
