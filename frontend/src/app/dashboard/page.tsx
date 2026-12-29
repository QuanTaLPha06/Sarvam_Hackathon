"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, FileUp, Loader2, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { AppSidebar } from "@/components/ui/AppSidebar";
import {
  Button,
  EmptyState,
  PaperlessMark,
  SectionLabel,
} from "@/components/ui/primitives";
import {
  deleteDocument,
  fetchHealth,
  fetchLanguages,
  fetchSamples,
  listDocuments,
  loadSampleDocument,
  uploadDocument,
  type SampleDocumentMeta,
} from "@/lib/api";
import type { DocumentRecord, SupportedLanguage } from "@/lib/types";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning.";
  if (hour < 17) return "Good afternoon.";
  return "Good evening.";
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [online, setOnline] = useState<boolean | null>(null);
  const [maxMb, setMaxMb] = useState(25);
  const [maxPages, setMaxPages] = useState(20);
  const [languages, setLanguages] = useState<SupportedLanguage[]>([]);
  const [indianCount, setIndianCount] = useState(10);
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [samples, setSamples] = useState<SampleDocumentMeta[]>([]);
  const [loadingList, setLoadingList] = useState(true);

  const [category, setCategory] = useState("auto");
  const [language, setLanguage] = useState("en-IN");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [sampleLoadingId, setSampleLoadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    (async () => {
      try {
        const [h, l, d, s] = await Promise.all([
          fetchHealth(),
          fetchLanguages(),
          listDocuments(),
          fetchSamples(),
        ]);
        setOnline(h.status === "ok" && h.sarvamConfigured);
        setMaxMb(h.limits.maxFileMb);
        setMaxPages(h.limits.maxPages);
        setLanguages(l.languages);
        setIndianCount(l.indianLanguageCount);
        setDocs(d);
        setSamples(s);
      } catch {
        setOnline(false);
      } finally {
        setLoadingList(false);
      }
    })();
  }, [authLoading, user?.uid]);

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

  async function handleLoadSample(sampleId: SampleDocumentMeta["id"] = "rental") {
    setError(null);
    setSampleLoadingId(sampleId);
    try {
      const doc = await loadSampleDocument(sampleId);
      router.push(`/documents/${doc.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample agreement.");
      setSampleLoadingId(null);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Permanently delete this document and its analysis?")) return;
    try {
      await deleteDocument(id);
      setDocs((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  return (
    <div className="flex min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <AppSidebar
        online={online}
        docCount={docs.length}
        indianLangCount={indianCount}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile header */}
        <header className="flex h-14 items-center justify-between border-b border-[var(--border)] bg-[var(--surface)] px-4 lg:hidden">
          <Link href="/" className="flex items-center gap-2 text-[var(--text)]">
            <PaperlessMark className="h-[18px] w-[18px]" />
            <span className="text-[15px] font-semibold tracking-[-0.02em]">
              paperless
            </span>
          </Link>
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)]">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                online === true ? "bg-[var(--primary)]" : "bg-[var(--danger)]"
              }`}
            />
            {online === true ? "Live" : "Offline"}
          </span>
        </header>

        <main className="mx-auto w-full max-w-[980px] flex-1 px-4 py-8 sm:px-8 lg:py-12">
          {/* Breadcrumb */}
          <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[var(--text-dim)]">
            Document Intelligence / Overview
          </p>

          {/* Editorial Greeting */}
          <h1 className="font-editorial mt-3 text-[34px] font-normal leading-[1.12] tracking-[-0.025em] text-[var(--text)] sm:text-[42px]">
            {user?.displayName
              ? `${getGreeting().replace(".", "")}, ${user.displayName.split(" ")[0]}.`
              : getGreeting()}
          </h1>
          <p className="mt-1.5 text-[15px] text-[var(--text-muted)]">
            Understand your documents. Make informed decisions.
          </p>

          {/* Instant 1-Click Sample Bar (above the fold) */}
          {samples.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[var(--text-dim)]">
                Quick try:
              </span>
              {samples.map((s) => (
                <button
                  key={`quick-${s.id}`}
                  type="button"
                  disabled={sampleLoadingId !== null || uploading || online === false}
                  onClick={() => void handleLoadSample(s.id)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-1 text-[12px] text-[var(--text-muted)] transition hover:border-[var(--primary)]/60 hover:text-[var(--primary)] disabled:opacity-45"
                >
                  {sampleLoadingId === s.id && <Loader2 className="h-3 w-3 animate-spin" />}
                  {s.tag} · {s.category === "government" ? "Govt" : s.id === "clean-rental" ? "Fair Lease" : s.id === "rental" ? "Risky Lease" : s.category === "insurance" ? "Insurance" : "Loan"}
                </button>
              ))}
            </div>
          )}

          {/* Analyze a document */}
          <section id="analyze" className="mt-10">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-baseline">
              <div>
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--text)]">
                  Analyze a document
                </h2>
                <p className="mt-0.5 text-[13px] text-[var(--text-dim)]">
                  Upload a PDF, scan, or photograph to uncover obligations, risks, and hidden terms.
                </p>
              </div>
              <button
                onClick={() => void handleLoadSample("rental")}
                disabled={sampleLoadingId !== null || uploading || online === false}
                className="inline-flex items-center gap-1.5 self-start text-[12.5px] font-medium text-[var(--primary)] transition hover:text-[var(--primary-hover)] disabled:opacity-45 sm:self-auto"
              >
                {sampleLoadingId === "rental" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Use sample rental agreement
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 shadow-[var(--shadow-subtle)]">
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
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    inputRef.current?.click();
                  }
                }}
                className={`flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed px-6 py-11 text-center transition-colors ${
                  dragging
                    ? "border-[var(--primary)] bg-[var(--primary-soft)]"
                    : "border-[var(--border-strong)] bg-[var(--bg)] hover:border-[var(--primary)]/60 hover:bg-[var(--surface-2)]/60"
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
                    <Loader2 className="h-5 w-5 animate-spin text-[var(--primary)]" />
                    <p className="text-[13px] font-medium text-[var(--text)]">
                      Uploading and submitting to Sarvam Vision...
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="flex h-9 w-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--surface)] text-[var(--primary)]">
                      <FileUp className="h-4 w-4" strokeWidth={1.7} />
                    </div>
                    <p className="mt-3 text-[13.5px] font-medium text-[var(--text)]">
                      Drop your document here
                    </p>
                    <p className="mt-1 text-[12px] text-[var(--text-dim)]">
                      PDF, PNG, JPEG, WEBP · up to {maxMb} MB, {maxPages} pages · Select a file
                    </p>
                  </>
                )}
              </div>

              <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--text-dim)]">
                    Category
                  </span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-9 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text)] outline-none focus:border-[var(--primary)]"
                  >
                    <option value="auto">Auto-detect</option>
                    <option value="rental">Rental agreement</option>
                    <option value="insurance">Health insurance policy</option>
                    <option value="loan">Loan agreement</option>
                    <option value="government">Government document</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[var(--text-dim)]">
                    Document language
                  </span>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                    className="h-9 w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text)] outline-none focus:border-[var(--primary)]"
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
                </label>
              </div>

              {error && (
                <div className="mt-3 rounded-md border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-text)]">
                  {error}
                </div>
              )}
            </div>
          </section>

          {/* Recent documents table (hairline-ruled enterprise ledger) */}
          <section id="documents" className="mt-12">
            <div className="mb-3 flex items-center justify-between">
              <SectionLabel>Recent documents</SectionLabel>
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-dim)]">
                {docs.length} {docs.length === 1 ? "item" : "items"}
              </span>
            </div>

            {loadingList ? (
              <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface)]">
                {[0, 1].map((i) => (
                  <div key={i} className="flex h-14 items-center justify-between px-4">
                    <div className="h-3.5 w-48 animate-pulse rounded bg-[var(--surface-2)]" />
                    <div className="h-3 w-20 animate-pulse rounded bg-[var(--surface-2)]" />
                  </div>
                ))}
              </div>
            ) : docs.length === 0 ? (
              <EmptyState
                title="No documents analyzed yet"
                description="Upload a contract above or run the included synthetic rental agreement to see Clause Radar in action."
                action={
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleLoadSample("rental")}
                    disabled={sampleLoadingId !== null || online === false}
                  >
                    {sampleLoadingId === "rental" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Load sample agreement
                  </Button>
                }
              />
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-subtle)]">
                <table className="w-full min-w-[600px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-2)]/60 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-dim)]">
                      <th className="px-4 py-2.5 font-medium">Document</th>
                      <th className="px-4 py-2.5 font-medium">Category</th>
                      <th className="px-4 py-2.5 font-medium">Pages</th>
                      <th className="px-4 py-2.5 font-medium">Updated</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                      <th className="w-24 px-4 py-2.5 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] text-[13px]">
                    {docs.map((doc) => (
                      <tr
                        key={doc.id}
                        className="group transition-colors hover:bg-[var(--surface-2)]/60"
                      >
                        <td className="px-4 py-3.5">
                          <Link
                            href={`/documents/${doc.id}`}
                            className="font-medium text-[var(--text)] hover:text-[var(--primary)]"
                          >
                            {doc.originalFilename}
                          </Link>
                        </td>
                        <td className="px-4 py-3.5 capitalize text-[var(--text-muted)]">
                          {doc.category}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
                          {doc.detectedPageCount ?? "—"}
                        </td>
                        <td className="px-4 py-3.5 text-[12.5px] text-[var(--text-dim)]">
                          {formatDate(doc.updatedAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 text-[12px] ${
                              doc.status === "completed" || doc.status === "partially_completed"
                                ? "text-[var(--primary)]"
                                : doc.status === "failed" || doc.status === "rejected"
                                  ? "text-[var(--danger-text)]"
                                  : "text-[var(--warning-text)]"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                doc.status === "completed" || doc.status === "partially_completed"
                                  ? "bg-[var(--primary)]"
                                  : doc.status === "failed" || doc.status === "rejected"
                                    ? "bg-[var(--danger)]"
                                    : "bg-[var(--warning)]"
                              }`}
                            />
                            {doc.status === "completed" ? "Parsed" : doc.status}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Link
                              href={`/documents/${doc.id}`}
                              className="rounded px-2 py-1 text-[12px] font-medium text-[var(--primary)] hover:bg-[var(--primary-soft)]"
                            >
                              Open
                            </Link>
                            <button
                              onClick={() => void handleDelete(doc.id)}
                              className="rounded p-1.5 text-[var(--text-dim)] transition hover:bg-[var(--danger-soft)] hover:text-[var(--danger-text)]"
                              aria-label={`Delete ${doc.originalFilename}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {/* Synthetic Benchmark Library (hairline-ruled index) */}
          {samples.length > 0 && (
            <section className="mt-12">
              <div className="mb-3 flex items-baseline justify-between">
                <SectionLabel>Sample library (live Sarvam runs)</SectionLabel>
                <span className="text-[11.5px] text-[var(--text-dim)]">
                  Test all 4 categories & a low-risk control lease
                </span>
              </div>
              <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-subtle)]">
                {samples.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-col justify-between gap-2 px-4 py-3 transition-colors hover:bg-[var(--surface-2)]/60 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-medium text-[var(--text)]">
                          {s.label}
                        </span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--text-dim)]">
                          {s.tag}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                        {s.description}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={sampleLoadingId !== null || online === false}
                      onClick={() => void handleLoadSample(s.id)}
                      className="shrink-0 self-start sm:self-auto"
                    >
                      {sampleLoadingId === s.id && (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      )}
                      Analyze
                    </Button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
