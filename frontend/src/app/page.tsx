"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  FileText,
  FileUp,
  Languages,
  Loader2,
  Mic,
  Radar,
  ShieldAlert,
  Sparkles,
  Trash2,
} from "lucide-react";
import { BrandHeader } from "@/components/BrandHeader";
import {
  deleteDocument,
  fetchHealth,
  fetchLanguages,
  listDocuments,
  loadSampleDocument,
  uploadDocument,
} from "@/lib/api";
import type { DocumentRecord, SupportedLanguage } from "@/lib/types";

const CATEGORIES = [
  { id: "auto", label: "Auto-Detect", desc: "Orchestrator classifies automatically" },
  { id: "rental", label: "Rental Agreement", desc: "Deposits, lock-in, penalties, notice" },
  { id: "insurance", label: "Health Insurance", desc: "Exclusions, waiting periods, sub-limits" },
  { id: "loan", label: "Loan Agreement", desc: "Interest, penal fees, prepayment" },
  { id: "government", label: "Government Form", desc: "Eligibility, deadlines, missing docs" },
] as const;

export default function HomePage() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [online, setOnline] = useState<boolean | null>(null);
  const [maxMb, setMaxMb] = useState(25);
  const [maxPages, setMaxPages] = useState(20);
  const [languages, setLanguages] = useState<SupportedLanguage[]>([]);
  const [indianCount, setIndianCount] = useState(10);
  const [docs, setDocs] = useState<DocumentRecord[]>([]);

  const [category, setCategory] = useState("auto");
  const [language, setLanguage] = useState("en-IN");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    try {
      const [h, l, d] = await Promise.all([
        fetchHealth(),
        fetchLanguages(),
        listDocuments(),
      ]);
      setOnline(h.status === "ok" && h.sarvamConfigured);
      setMaxMb(h.limits.maxFileMb);
      setMaxPages(h.limits.maxPages);
      setLanguages(l.languages);
      setIndianCount(l.indianLanguageCount);
      setDocs(d);
    } catch {
      setOnline(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function handleFile(file: File | null | undefined) {
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const doc = await uploadDocument({ file, category, language });
      router.push(`/documents/${doc.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
      setUploading(false);
    }
  }

  async function handleLoadSample() {
    setError(null);
    setSampleLoading(true);
    try {
      const doc = await loadSampleDocument();
      router.push(`/documents/${doc.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load sample document.");
      setSampleLoading(false);
    }
  }

  async function handleDelete(e: React.MouseEvent, id: string) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await deleteDocument(id);
      setDocs((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <BrandHeader
        rightSlot={
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${
                online === true
                  ? "border-[var(--teal)]/40 bg-[var(--teal-soft)] text-[var(--teal)]"
                  : online === false
                    ? "border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger)]"
                    : "border-[var(--border)] text-[var(--text-dim)]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  online === true
                    ? "bg-[var(--teal)]"
                    : online === false
                      ? "bg-[var(--danger)]"
                      : "bg-[var(--text-dim)]"
                }`}
              />
              {online === true ? "SARVAM LIVE" : online === false ? "API OFFLINE" : "CONNECTING"}
            </span>
          </div>
        }
      />

      <main className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6 lg:py-14">
        {/* Hero */}
        <div className="grid gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
          <div>
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1 font-mono text-[11px] text-[var(--text-muted)]">
              <Radar className="h-3.5 w-3.5 text-[var(--amber)]" />
              AI Document Intelligence & Risk Auditor · 5 Sarvam APIs
            </div>
            <h1 className="text-4xl font-semibold tracking-tight text-[var(--text)] sm:text-5xl">
              Understand before{" "}
              <span className="text-[var(--amber)]">you sign.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[var(--text-muted)]">
              Upload any rental agreement, insurance policy, loan contract, or
              government form. PAPERLESS reads it with Sarvam Vision, runs four
              specialist agents to catch hidden penalties and contradictions,
              highlights the exact clause on the page, and explains it in{" "}
              <span className="text-[var(--text)]">{indianCount} Indian languages</span>{" "}
              or Hinglish — by text or voice.
            </p>

            {/* Pipeline ribbon */}
            <div className="mt-6 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[var(--text-muted)]">
              {[
                "UPLOAD",
                "VISION PARSE",
                "EXTRACT",
                "INVESTIGATE",
                "CHALLENGE",
                "VERIFY",
                "EXPLAIN",
                "ACT",
              ].map((step, i, arr) => (
                <span key={step} className="inline-flex items-center gap-1.5">
                  <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[var(--text)]">
                    {step}
                  </span>
                  {i < arr.length - 1 && <span className="text-[var(--amber)]">→</span>}
                </span>
              ))}
            </div>

            {/* Category selector */}
            <div className="mt-8 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {CATEGORIES.slice(1).map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setCategory(cat.id)}
                  className={`rounded-lg border p-3 text-left transition ${
                    category === cat.id
                      ? "border-[var(--amber)] bg-[var(--amber-soft)]"
                      : "border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]"
                  }`}
                >
                  <div className="text-xs font-medium text-[var(--text)]">{cat.label}</div>
                  <div className="mt-1 text-[11px] leading-snug text-[var(--text-dim)]">
                    {cat.desc}
                  </div>
                </button>
              ))}
            </div>

            {/* Feature proof strip */}
            <div className="mt-6 grid grid-cols-3 gap-3 border-t border-[var(--border)] pt-6 text-xs text-[var(--text-muted)]">
              <div className="flex items-start gap-2">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--amber)]" />
                <div>
                  <div className="font-medium text-[var(--text)]">4 Specialist Agents</div>
                  <div className="text-[11px] text-[var(--text-dim)]">
                    Sarvam 105B + Skeptic verifier
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Languages className="mt-0.5 h-4 w-4 shrink-0 text-[var(--teal)]" />
                <div>
                  <div className="font-medium text-[var(--text)]">10 Indian Languages</div>
                  <div className="text-[11px] text-[var(--text-dim)]">
                    Sarvam-Translate v1 + Hinglish
                  </div>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Mic className="mt-0.5 h-4 w-4 shrink-0 text-[var(--amber)]" />
                <div>
                  <div className="font-medium text-[var(--text)]">Voice Q&A</div>
                  <div className="text-[11px] text-[var(--text-dim)]">
                    Saaras v4 STT + Bulbul v4 Flash
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Upload workstation card */}
          <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-medium text-[var(--text)]">Upload Document</h2>
              <button
                onClick={() => setCategory("auto")}
                className={`rounded border px-2 py-0.5 font-mono text-[10px] transition ${
                  category === "auto"
                    ? "border-[var(--amber)]/60 bg-[var(--amber-soft)] text-[var(--amber)]"
                    : "border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text)]"
                }`}
              >
                Category: {category}
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleFile(e.dataTransfer.files?.[0]);
              }}
              onClick={() => inputRef.current?.click()}
              className={`cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition ${
                dragging
                  ? "border-[var(--amber)] bg-[var(--amber-soft)]"
                  : "border-[var(--border-strong)] bg-[var(--bg)] hover:border-[var(--amber)]/70"
              }`}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp"
                className="hidden"
                onChange={(e) => void handleFile(e.target.files?.[0])}
              />
              {uploading ? (
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="h-7 w-7 animate-spin text-[var(--amber)]" />
                  <p className="text-sm text-[var(--text)]">
                    Uploading & submitting to Sarvam Vision...
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-2">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--amber)]">
                    <FileUp className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-medium text-[var(--text)]">
                    Drop a PDF, scan, or document photo
                  </p>
                  <p className="text-xs text-[var(--text-dim)]">
                    PDF, PNG, JPEG, WEBP · up to {maxMb} MB & {maxPages} pages
                  </p>
                </div>
              )}
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block font-mono text-[10px] uppercase tracking-wider text-[var(--text-dim)]">
                  Document Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] outline-none focus:border-[var(--amber)]"
                >
                  {(languages.length
                    ? languages
                    : [{ code: "en-IN", label: "English (India)", nativeLabel: "English" }]
                  ).map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label} ({l.nativeLabel})
                    </option>
                  ))}
                </select>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-md border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-2.5 text-xs text-[var(--danger)]">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="relative flex items-center py-1">
                <div className="h-px flex-1 bg-[var(--border)]" />
                <span className="px-3 font-mono text-[10px] text-[var(--text-dim)]">OR</span>
                <div className="h-px flex-1 bg-[var(--border)]" />
              </div>

              <button
                onClick={() => void handleLoadSample()}
                disabled={sampleLoading || uploading || online === false}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-[var(--amber)]/50 bg-[var(--amber-soft)] px-4 py-2.5 text-sm font-medium text-[var(--amber)] transition hover:border-[var(--amber)] hover:bg-[var(--amber)]/20 disabled:opacity-40"
              >
                {sampleLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileText className="h-4 w-4" />
                )}
                Try Synthetic Rental Agreement (Live Sarvam Audit)
                <ArrowRight className="h-4 w-4" />
              </button>

              <p className="text-[11px] leading-relaxed text-[var(--text-dim)]">
                Files stay isolated to your session, auto-expire, and can be deleted
                immediately at any time. Flags potential concerns — not legal advice.
              </p>
            </div>
          </div>
        </div>

        {/* History / Saved Documents */}
        {docs.length > 0 && (
          <section className="mt-12 border-t border-[var(--border)] pt-8">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-medium text-[var(--text)]">
                Recent Documents in This Session
              </h2>
              <span className="font-mono text-xs text-[var(--text-dim)]">{docs.length} saved</span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {docs.map((doc) => (
                <Link
                  key={doc.id}
                  href={`/documents/${doc.id}`}
                  className="group flex flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 transition hover:border-[var(--amber)]/60"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium text-[var(--text)] group-hover:text-[var(--amber)]">
                        {doc.originalFilename}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[var(--text-dim)]">
                        {doc.category} · {doc.detectedPageCount ?? "?"} page(s) · {doc.language}
                      </div>
                    </div>
                    <button
                      onClick={(e) => void handleDelete(e, doc.id)}
                      className="rounded p-1 text-[var(--text-dim)] opacity-70 transition hover:bg-[var(--danger-soft)] hover:text-[var(--danger)] hover:opacity-100"
                      title="Delete document"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-[var(--border)] pt-2.5 font-mono text-[11px]">
                    <span
                      className={
                        doc.status === "completed"
                          ? "text-[var(--teal)]"
                          : doc.status === "failed"
                            ? "text-[var(--danger)]"
                            : "text-[var(--amber)]"
                      }
                    >
                      {doc.status}
                    </span>
                    <span className="text-[var(--text-dim)]">
                      {doc.parsedSummary ? `${doc.parsedSummary.blockCount} blocks` : "Open →"}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
