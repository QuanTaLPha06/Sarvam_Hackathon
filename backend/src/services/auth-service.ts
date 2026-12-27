import crypto from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

const GOOGLE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

export const SESSION_ID_RE = /^[a-zA-Z0-9_-]{12,64}$/;
export const FIREBASE_PROJECT_ID = (process.env.FIREBASE_PROJECT_ID || "paperless-a2d86").trim();

let cachedCerts: Record<string, string> | null = null;
let certsExpiresAt = 0;

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < certsExpiresAt) return cachedCerts;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(GOOGLE_CERTS_URL, { signal: controller.signal });
    if (!res.ok) throw new Error(`Failed to fetch Firebase public certs (${res.status})`);
    const cacheControl = res.headers.get("cache-control") ?? "";
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
    const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
    cachedCerts = (await res.json()) as Record<string, string>;
    certsExpiresAt = now + ttlMs;
    return cachedCerts;
  } finally {
    clearTimeout(timer);
  }
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, "base64");
}

export interface VerifiedFirebaseUser {
  uid: string;
  email?: string;
}

/**
 * Cryptographically verifies a Firebase Auth ID token (RS256) using Google's public x509 certs.
 * Zero extra npm dependencies required. Retries cert fetch once on key rotation.
 */
export async function verifyFirebaseIdToken(
  token: string,
  projectId: string
): Promise<VerifiedFirebaseUser | null> {
  if (!token || !projectId) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  try {
    const header = JSON.parse(base64UrlDecode(headerB64).toString("utf8")) as {
      alg?: string;
      kid?: string;
    };
    if (header.alg !== "RS256" || !header.kid) return null;

    let certs = await getGooglePublicCerts(false);
    let cert = certs[header.kid];
    if (!cert) {
      certs = await getGooglePublicCerts(true);
      cert = certs[header.kid];
    }
    if (!cert) return null;

    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const ok = verifier.verify(cert, base64UrlDecode(sigB64));
    if (!ok) return null;

    const payload = JSON.parse(base64UrlDecode(payloadB64).toString("utf8")) as {
      iss?: string;
      aud?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
    };

    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;
    if (!payload.sub || typeof payload.exp !== "number" || payload.exp <= nowSec) return null;
    if (typeof payload.iat === "number" && payload.iat > nowSec + 300) return null;

    return { uid: payload.sub, email: payload.email };
  } catch {
    return null;
  }
}

export async function extractVerifiedSession(
  authHeader: string | string[] | undefined,
  projectId: string
): Promise<string | null> {
  const raw = Array.isArray(authHeader) ? authHeader[0] : authHeader;
  if (!raw || !raw.startsWith("Bearer ")) return null;
  const token = raw.slice("Bearer ".length).trim();
  const user = await verifyFirebaseIdToken(token, projectId);
  return user ? `usr_${user.uid}` : null;
}

export function isGuestSessionId(candidate: string): boolean {
  return SESSION_ID_RE.test(candidate) && !candidate.startsWith("usr_");
}

/**
 * Centralized session resolver used across ALL routes (documents, analysis, assistant, voice).
 * Security invariant:
 * - Any `usr_*` session MUST be backed by a cryptographically verified Firebase Bearer token.
 * - Unverified `usr_*` values in headers or query strings are rejected with HTTP 401.
 * - Guest sessions (non-`usr_*`) work seamlessly for hackathon exploration.
 */
export async function resolveRequestSession(
  req: FastifyRequest,
  reply: FastifyReply,
  opts: { allowCreate?: boolean; querySession?: string; projectId?: string } = {}
): Promise<string | null> {
  const projectId = opts.projectId ?? FIREBASE_PROJECT_ID;
  const authHeader = req.headers.authorization;
  const hasBearer = Boolean(
    (Array.isArray(authHeader) ? authHeader[0] : authHeader)?.startsWith("Bearer ")
  );

  if (hasBearer) {
    const verified = await extractVerifiedSession(authHeader, projectId);
    if (verified) return verified;
    void reply.code(401).send({ error: "Invalid or expired authentication token." });
    return null;
  }

  const headerVal = req.headers["x-session-id"];
  const rawHeader = Array.isArray(headerVal) ? headerVal[0] : headerVal;
  const candidate = (rawHeader ?? opts.querySession ?? "").trim();

  if (candidate) {
    if (candidate.startsWith("usr_")) {
      void reply.code(401).send({
        error: "Authenticated user sessions require a verified Bearer token.",
      });
      return null;
    }
    if (isGuestSessionId(candidate)) {
      return candidate;
    }
    void reply.code(400).send({ error: "Invalid x-session-id format." });
    return null;
  }

  if (opts.allowCreate) {
    const generated = `sess_${crypto.randomBytes(12).toString("hex")}`;
    reply.header("x-session-id", generated);
    return generated;
  }

  void reply.code(400).send({ error: "Missing valid x-session-id header." });
  return null;
}

/**
 * Resolves a session for EventSource (SSE) endpoints, which cannot send custom Authorization headers.
 * Accepts verified Bearer token via header or `?token=<firebaseIdToken>`, or a guest sessionId.
 */
export async function resolveSseSession(
  req: FastifyRequest,
  reply: FastifyReply,
  query: { sessionId?: string; token?: string } = {}
): Promise<string | null> {
  if (query.token) {
    const verified = await verifyFirebaseIdToken(query.token.trim(), FIREBASE_PROJECT_ID);
    if (verified) return `usr_${verified.uid}`;
    void reply.code(401).send({ error: "Invalid or expired SSE authentication token." });
    return null;
  }
  return resolveRequestSession(req, reply, { querySession: query.sessionId });
}
