import type {
  AnalysisEvent,
  AnalysisReport,
  AskResponse,
  DocumentRecord,
  SupportedLanguage,
} from "./types";

export const API_BASE = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:4000"
).replace(/\/+$/, "");

const SESSION_KEY = "paperless_session_id";
let activeOwnerUid: string | null = null;

export function setActiveSessionOwner(uid: string | null): void {
  activeOwnerUid = uid && /^[a-zA-Z0-9_-]{4,56}$/.test(uid) ? uid : null;
}

export function getOrCreateSessionId(): string {
  if (activeOwnerUid) return `usr_${activeOwnerUid}`;
  if (typeof window === "undefined") return "sess_ssr_placeholder";
  let existing = window.localStorage.getItem(SESSION_KEY);
  if (!existing || existing.length < 12) {
    const rand = Array.from(crypto.getRandomValues(new Uint8Array(12)))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    existing = `sess_${rand}`;
    window.localStorage.setItem(SESSION_KEY, existing);
  }
  return existing;
}

function authHeaders(extra?: HeadersInit): HeadersInit {
  return {
    "x-session-id": getOrCreateSessionId(),
    ...extra,
  };
}

export async function fetchHealth(): Promise<{
  status: string;
  phase: number;
  sarvamConfigured: boolean;
  limits: { maxFileMb: number; maxPages: number; fileTtlHours: number };
}> {
  const res = await fetch(`${API_BASE}/api/health`, { cache: "no-store" });
  if (!res.ok) throw new Error("Backend health check failed.");
  return res.json();
}

export async function fetchLanguages(): Promise<{
  languages: SupportedLanguage[];
  indianLanguageCount: number;
}> {
  const res = await fetch(`${API_BASE}/api/languages`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to load supported languages.");
  return res.json();
}

export async function listDocuments(): Promise<DocumentRecord[]> {
  const res = await fetch(`${API_BASE}/api/documents`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Failed to load documents.");
  const data = (await res.json()) as { documents: DocumentRecord[] };
  return data.documents;
}

export async function uploadDocument(params: {
  file: File;
  category: string;
  language: string;
}): Promise<DocumentRecord> {
  const form = new FormData();
  form.append("file", params.file);
  form.append("category", params.category);
  form.append("language", params.language);
  const res = await fetch(`${API_BASE}/api/documents`, {
    method: "POST",
    headers: authHeaders(),
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Upload failed.");
  return data.document as DocumentRecord;
}

export async function loadSampleDocument(): Promise<DocumentRecord> {
  const res = await fetch(`${API_BASE}/api/documents/sample`, {
    method: "POST",
    headers: authHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to load sample document.");
  return data.document as DocumentRecord;
}

export async function fetchDocument(id: string): Promise<DocumentRecord> {
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(id)}`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Document not found.");
  return data.document as DocumentRecord;
}

export async function fetchDocumentFileBlob(id: string): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(id)}/file`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Could not load original document file.");
  return res.blob();
}

export async function deleteDocument(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to delete document.");
}

export async function triggerAnalysis(id: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(id)}/analyze`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ wait: false }),
  });
  if (!res.ok && res.status !== 202) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Failed to start analysis.");
  }
}

export async function fetchAnalysis(id: string): Promise<{
  analysis: AnalysisReport;
  events: AnalysisEvent[];
} | null> {
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(id)}/analysis`, {
    headers: authHeaders(),
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Failed to fetch analysis.");
  return res.json();
}

export async function askQuestion(
  id: string,
  payload: {
    question: string;
    languageCode: string;
    mode: "standard" | "hinglish";
    clauseId?: string;
  }
): Promise<AskResponse> {
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(id)}/ask`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Failed to get answer.");
  return data as AskResponse;
}

export async function translateText(
  id: string,
  payload: { text: string; sourceLanguageCode?: string; targetLanguageCode: string }
): Promise<{ translatedText: string; targetLanguageCode: string }> {
  const res = await fetch(`${API_BASE}/api/documents/${encodeURIComponent(id)}/translate`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      text: payload.text,
      sourceLanguageCode: payload.sourceLanguageCode ?? "en-IN",
      targetLanguageCode: payload.targetLanguageCode,
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Translation failed.");
  return data;
}

export async function speakText(payload: {
  text: string;
  languageCode: string;
}): Promise<{ audioBase64: string; mimeType: string }> {
  const res = await fetch(`${API_BASE}/api/voice/speak`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: payload.text.slice(0, 2400),
      languageCode: payload.languageCode,
      outputAudioCodec: "mp3",
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Speech synthesis failed.");
  return data;
}

export async function transcribeAudio(
  audioBlob: Blob,
  languageCode?: string,
  mode: "codemix" | "transcribe" | "translate" = "codemix"
): Promise<{ transcript: string; languageCode: string }> {
  const form = new FormData();
  form.append("file", audioBlob, "voice-question.webm");
  form.append("mode", mode);
  if (languageCode) form.append("languageCode", languageCode);

  const res = await fetch(`${API_BASE}/api/voice/transcribe`, {
    method: "POST",
    body: form,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Transcription failed.");
  return data;
}

export async function downloadReport(id: string, format: "md" | "json"): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/documents/${encodeURIComponent(id)}/report?format=${format}`,
    { headers: authHeaders() }
  );
  if (!res.ok) throw new Error("Failed to download report.");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `paperless-report-${id}.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
