"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  FileJson,
  FileText,
  Languages,
  Loader2,
  MessageSquare,
  Play,
  Radar,
  ShieldAlert,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { BrandHeader } from "@/components/BrandHeader";
import { ClauseRadarViewer } from "@/components/ClauseRadarViewer";
import { AgentTimeline } from "@/components/AgentTimeline";
import { AssistantPanel } from "@/components/AssistantPanel";
import {
  API_BASE,
  deleteDocument,
  downloadReport,
  fetchAnalysis,
  fetchDocument,
  fetchDocumentFileBlob,
  fetchLanguages,
  getOrCreateSessionId,
  speakText,
  translateText,
  triggerAnalysis,
} from "@/lib/api";
import type {
  AgentExecutionRecord,
  AnalysisEvent,
  AnalysisReport,
  BoundingBox,
  DocumentEvent,
  DocumentRecord,
  GroundedFinding,
  SupportedLanguage,
} from "@/lib/types";

type RightTab = "radar" | "agents" | "facts" | "action" | "ask";

const DEFAULT_AGENTS: AgentExecutionRecord[] = [
  "orchestrator",
  "extractor",
  "risk_auditor",
  "skeptic_verifier",
  "action_planner",
].map((agent) => ({
  agent: agent as AgentExecutionRecord["agent"],
  status: "pending",
  startedAt: null,
  completedAt: null,
  durationMs: null,
  summary: null,
  error: null,
}));

export default function DocumentWorkspacePage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const docId = params.id;

  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [fileBlobUrl, setFileBlobUrl] = useState<string | null>(null);
  const [parseEvents, setParseEvents] = useState<DocumentEvent[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisReport | null>(null);
  const [analysisEvents, setAnalysisEvents] = useState<AnalysisEvent[]>([]);
  const [agentStatuses, setAgentStatuses] = useState<AgentExecutionRecord[]>(DEFAULT_AGENTS);
  const [languages, setLanguages] = useState<SupportedLanguage[]>([]);
  const [targetLang, setTargetLang] = useState("hi-IN");

  const [activeTab, setActiveTab] = useState<RightTab>("agents");
  const [currentPage, setCurrentPage] = useState(1);
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<"all" | "high" | "medium" | "low" | "contradiction">("all");
  const [focusedClauseId, setFocusedClauseId] = useState<string | null>(null);
  const [extraHighlight, setExtraHighlight] = useState<{
    pageNumber: number;
    boxes: BoundingBox[];
    label?: string;
  } | null>(null);

  const [translations, setTranslations] = useState<Record<string, { lang: string; text: string }>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [startingAnalysis, setStartingAnalysis] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const autoStartedRef = useRef(false);
  const analysisSseStartedRef = useRef(false);

  const connectAnalysisStream = useCallback(() => {
    if (analysisSseStartedRef.current) return;
    analysisSseStartedRef.current = true;
    const sessionId = getOrCreateSessionId();
    const es = new EventSource(
      `${API_BASE}/api/documents/${encodeURIComponent(docId)}/analysis/events?sessionId=${encodeURIComponent(sessionId)}`
    );
    es.onmessage = (msg) => {
      try {
        const evt = JSON.parse(msg.data) as AnalysisEvent;
        setAnalysisEvents((prev) =>
          prev.some((p) => p.id === evt.id) ? prev : [...prev, evt]
        );
        setAgentStatuses((prev) =>
          prev.map((a) =>
            a.agent === evt.agent
              ? {
                  ...a,
                  status: evt.status,
                  summary: evt.status === "completed" ? evt.message : a.summary,
                  error: evt.status === "failed" ? evt.message : a.error,
                }
              : a
          )
        );
        if (
          evt.agent === "orchestrator" &&
          (evt.status === "failed" ||
            evt.message.startsWith("Final Document Intelligence Report ready"))
        ) {
          es.close();
          analysisSseStartedRef.current = false;
          void fetchAnalysis(docId).then((res) => {
            if (res) {
              setAnalysis(res.analysis);
              setAgentStatuses(res.analysis.agentStatuses);
              setAnalysisEvents(res.events);
              if (res.analysis.status === "completed") {
                setActiveTab("radar");
                if (res.analysis.findings[0]) {
                  setActiveFindingId(res.analysis.findings[0].id);
                  setCurrentPage(res.analysis.findings[0].pageNumber);
                }
              }
            }
          });
        }
      } catch {
        // Ignore malformed event line
      }
    };
    es.onerror = () => {
      es.close();
      analysisSseStartedRef.current = false;
    };
  }, [docId]);

  const startMultiAgentRun = useCallback(async () => {
    setStartingAnalysis(true);
    setError(null);
    setActiveTab("agents");
    try {
      await triggerAnalysis(docId);
      connectAnalysisStream();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start agent analysis.");
    } finally {
      setStartingAnalysis(false);
    }
  }, [docId, connectAnalysisStream]);

  // Initial load + Document AI SSE
  useEffect(() => {
    let active = true;
    let docEs: EventSource | null = null;
    let blobUrl: string | null = null;

    (async () => {
      try {
        const [d, l, existingAnalysis, blob] = await Promise.all([
          fetchDocument(docId),
          fetchLanguages(),
          fetchAnalysis(docId),
          fetchDocumentFileBlob(docId),
        ]);
        if (!active) return;

        setDoc(d);
        setParseEvents(d.events ?? []);
        setLanguages(l.languages);
        blobUrl = URL.createObjectURL(blob);
        setFileBlobUrl(blobUrl);

        if (existingAnalysis) {
          setAnalysis(existingAnalysis.analysis);
          setAgentStatuses(existingAnalysis.analysis.agentStatuses);
          setAnalysisEvents(existingAnalysis.events);
          if (existingAnalysis.analysis.status === "completed") {
            setActiveTab("radar");
            if (existingAnalysis.analysis.findings[0]) {
              setActiveFindingId(existingAnalysis.analysis.findings[0].id);
              setCurrentPage(existingAnalysis.analysis.findings[0].pageNumber);
            }
          } else if (existingAnalysis.analysis.status === "running") {
            connectAnalysisStream();
          }
        } else if (
          (d.status === "completed" || d.status === "partially_completed") &&
          !autoStartedRef.current
        ) {
          autoStartedRef.current = true;
          void startMultiAgentRun();
        } else if (
          d.status === "uploaded" ||
          d.status === "submitted" ||
          d.status === "processing"
        ) {
          const sessionId = getOrCreateSessionId();
          docEs = new EventSource(
            `${API_BASE}/api/documents/${encodeURIComponent(docId)}/events?sessionId=${encodeURIComponent(sessionId)}`
          );
          docEs.onmessage = (msg) => {
            try {
              const evt = JSON.parse(msg.data) as DocumentEvent;
              setParseEvents((prev) =>
                prev.some((p) => p.id === evt.id) ? prev : [...prev, evt]
              );
              if (evt.stage === "complete") {
                docEs?.close();
                void fetchDocument(docId).then((updated) => {
                  setDoc(updated);
                  if (!autoStartedRef.current) {
                    autoStartedRef.current = true;
                    void startMultiAgentRun();
                  }
                });
              } else if (evt.stage === "error") {
                docEs?.close();
                setError(evt.message);
              }
            } catch {
              // ignore
            }
          };
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load workspace.");
        }
      }
    })();

    return () => {
      active = false;
      docEs?.close();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [docId, connectAnalysisStream, startMultiAgentRun]);

  function handleSelectFinding(f: GroundedFinding) {
    setActiveFindingId(f.id);
    setCurrentPage(f.pageNumber);
    setExtraHighlight(null);
    setActiveTab("radar");
  }

  async function handleTranslateFinding(f: GroundedFinding) {
    setTranslatingId(f.id);
    setError(null);
    try {
      const text = `${f.title}. ${f.explanation} Potential consequence: ${f.potentialConsequence}`;
      const res = await translateText(docId, {
        text,
        sourceLanguageCode: "en-IN",
        targetLanguageCode: targetLang,
      });
      setTranslations((prev) => ({
        ...prev,
        [f.id]: { lang: res.targetLanguageCode, text: res.translatedText },
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Translation failed.");
    } finally {
      setTranslatingId(null);
    }
  }

  async function handleSpeakFinding(f: GroundedFinding) {
    setSpeakingId(f.id);
    setError(null);
    try {
      const tr = translations[f.id];
      const text = tr
        ? tr.text
        : `${f.severity} risk on page ${f.pageNumber}. ${f.title}. ${f.explanation} ${f.potentialConsequence}`;
      const res = await speakText({
        text,
        languageCode: tr ? tr.lang : "en-IN",
      });
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audio.onended = () => setSpeakingId(null);
      audio.onerror = () => setSpeakingId(null);
      await audio.play();
    } catch (err) {
      setSpeakingId(null);
      setError(err instanceof Error ? err.message : "Speech playback failed.");
    }
  }

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
  }

  async function handleDeleteDoc() {
    if (!confirm("Permanently delete this document and all parsed/analysis artifacts?")) return;
    await deleteDocument(docId);
    router.push("/");
  }

  const allFindings = analysis?.findings ?? [];
  const filteredFindings = allFindings.filter((f) => {
    if (severityFilter === "all") return true;
    if (severityFilter === "contradiction") {
      return f.verificationStatus === "contradiction_confirmed" || f.category === "contradiction";
    }
    return f.severity === severityFilter;
  });

  const riskBadgeColor =
    analysis?.riskSummary.overallRiskLevel === "high"
      ? "border-[var(--danger)]/50 bg-[var(--danger-soft)] text-[var(--danger)]"
      : analysis?.riskSummary.overallRiskLevel === "medium"
        ? "border-[var(--amber)]/50 bg-[var(--amber-soft)] text-[var(--amber)]"
        : "border-[var(--teal)]/50 bg-[var(--teal-soft)] text-[var(--teal)]";

  return (
    <div className="flex h-screen flex-col bg-[var(--bg)]">
      <BrandHeader
        rightSlot={
          <div className="flex items-center gap-2">
            <Link
              href="/"
              className="hidden items-center gap-1 rounded border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)] sm:inline-flex"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              All Docs
            </Link>
            {analysis?.status === "completed" && (
              <>
                <button
                  onClick={() => void downloadReport(docId, "md")}
                  className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--text)] hover:border-[var(--amber)]"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--amber)]" />
                  .MD Report
                </button>
                <button
                  onClick={() => void downloadReport(docId, "json")}
                  className="hidden items-center gap-1 rounded border border-[var(--border)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text)] sm:inline-flex"
                >
                  <FileJson className="h-3.5 w-3.5" />
                  JSON
                </button>
              </>
            )}
            <button
              onClick={() => void handleDeleteDoc()}
              className="rounded border border-[var(--border)] p-1.5 text-[var(--text-dim)] hover:border-[var(--danger)]/50 hover:text-[var(--danger)]"
              title="Delete document"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        }
      />

      {/* Document Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2">
        <div className="flex min-w-0 items-center gap-3">
          <FileText className="h-4 w-4 shrink-0 text-[var(--amber)]" />
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-[var(--text)]">
              {analysis?.classification?.title || doc?.originalFilename || "Loading document..."}
            </div>
            <div className="font-mono text-[11px] text-[var(--text-dim)]">
              {doc?.originalFilename}
              {analysis?.classification
                ? ` · ${analysis.classification.category.toUpperCase()} (${Math.round(analysis.classification.confidence * 100)}%)`
                : ""}
              {analysis?.totalDurationMs
                ? ` · audited in ${(analysis.totalDurationMs / 1000).toFixed(1)}s`
                : ""}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {analysis?.status === "completed" && (
            <>
              <span className={`rounded border px-2 py-0.5 font-mono text-xs font-semibold ${riskBadgeColor}`}>
                {analysis.riskSummary.overallRiskLevel.toUpperCase()} · {analysis.riskSummary.riskScore}/100
              </span>
              <span className="hidden rounded border border-[var(--teal)]/40 bg-[var(--teal-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--teal)] md:inline">
                {analysis.riskSummary.groundedCount}/{analysis.riskSummary.totalActiveFindings} bbox-grounded
              </span>
            </>
          )}
          {doc && (doc.status === "completed" || doc.status === "partially_completed") && !analysis && (
            <button
              onClick={() => void startMultiAgentRun()}
              disabled={startingAnalysis}
              className="inline-flex items-center gap-1.5 rounded bg-[var(--amber)] px-3 py-1 text-xs font-medium text-black"
            >
              {startingAnalysis ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              Run 4-Agent Audit
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="border-b border-[var(--danger)]/40 bg-[var(--danger-soft)] px-4 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {/* Split-Screen Clause Radar Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[1.12fr_0.88fr]">
        {/* LEFT: Original Document + Clause Radar Overlay */}
        <div className="min-h-[420px] border-b border-[var(--border)] lg:min-h-0 lg:border-b-0 lg:border-r">
          <ClauseRadarViewer
            fileBlobUrl={fileBlobUrl}
            mimeType={doc?.mimeType ?? "application/pdf"}
            parsed={doc?.parsed}
            findings={allFindings}
            activeFindingId={activeFindingId}
            extraHighlight={extraHighlight}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
            onSelectFinding={handleSelectFinding}
          />
        </div>

        {/* RIGHT: Live Intelligence Panel */}
        <div className="flex min-h-0 flex-col bg-[var(--surface)]">
          {/* Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--border)] px-3 pt-2">
            {(
              [
                { id: "radar", label: `Radar (${allFindings.length})`, icon: Radar },
                { id: "agents", label: "Agents", icon: Sparkles },
                { id: "facts", label: "Facts", icon: CheckCircle2 },
                { id: "action", label: "Action Plan", icon: AlertTriangle },
                { id: "ask", label: "Ask & Voice", icon: MessageSquare },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-medium transition ${
                    activeTab === tab.id
                      ? "border-[var(--amber)] text-[var(--amber)]"
                      : "border-transparent text-[var(--text-muted)] hover:text-[var(--text)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Tab Body */}
          <div className="flex-1 overflow-y-auto p-4">
            {activeTab === "agents" && (
              <AgentTimeline
                parseEvents={parseEvents}
                agentStatuses={agentStatuses}
                analysisEvents={analysisEvents}
                promptInjectionDetected={analysis?.promptInjectionDetected}
                promptInjectionNotes={analysis?.promptInjectionNotes}
              />
            )}

            {activeTab === "radar" && (
              <div className="space-y-3">
                {/* Language selector & severity filters */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {(["all", "high", "medium", "low", "contradiction"] as const).map((sev) => (
                      <button
                        key={sev}
                        onClick={() => setSeverityFilter(sev)}
                        className={`rounded border px-2 py-0.5 font-mono text-[11px] capitalize transition ${
                          severityFilter === sev
                            ? "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]"
                            : "border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text)]"
                        }`}
                      >
                        {sev}
                      </button>
                    ))}
                  </div>
                  <select
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    className="rounded border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--text)] outline-none focus:border-[var(--amber)]"
                    title="Target translation language (Sarvam-Translate v1)"
                  >
                    {languages.map((l) => (
                      <option key={l.code} value={l.code}>
                        Translate: {l.label}
                      </option>
                    ))}
                  </select>
                </div>

                {analysis?.promptInjectionDetected && (
                  <div className="flex items-center gap-2 rounded-md border border-[var(--amber)]/40 bg-[var(--amber-soft)] px-3 py-2 text-xs text-[var(--amber)]">
                    <ShieldAlert className="h-4 w-4 shrink-0" />
                    <span>
                      Embedded prompt-injection text detected & ignored ({analysis.promptInjectionNotes.length} passage).
                    </span>
                  </div>
                )}

                {filteredFindings.length === 0 ? (
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-6 text-center text-sm text-[var(--text-muted)]">
                    {analysis?.status === "completed"
                      ? "No findings match this filter."
                      : "Running agents — verified findings will appear here shortly."}
                  </div>
                ) : (
                  filteredFindings.map((f) => {
                    const isActive = f.id === activeFindingId;
                    const tr = translations[f.id];
                    return (
                      <article
                        key={f.id}
                        onClick={() => handleSelectFinding(f)}
                        className={`cursor-pointer rounded-lg border p-3.5 transition ${
                          isActive
                            ? "border-[var(--amber)] bg-[var(--amber-soft)]/60"
                            : "border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--border-strong)]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                            <span
                              className={`rounded px-1.5 py-0.5 font-semibold uppercase ${
                                f.severity === "high"
                                  ? "bg-[var(--danger)] text-white"
                                  : f.severity === "medium"
                                    ? "bg-[var(--amber)] text-black"
                                    : "bg-[var(--teal)] text-black"
                              }`}
                            >
                              {f.severity}
                            </span>
                            <span className="rounded border border-[var(--border-strong)] px-1.5 py-0.5 text-[var(--text-muted)]">
                              Page {f.pageNumber}
                              {f.clauseId ? ` · §${f.clauseId}` : ""}
                            </span>
                            {f.verificationStatus === "contradiction_confirmed" && (
                              <span className="rounded border border-[var(--danger)]/50 bg-[var(--danger-soft)] px-1.5 py-0.5 text-[var(--danger)]">
                                CONTRADICTION
                              </span>
                            )}
                            {f.groundingVerified && (
                              <span className="rounded border border-[var(--teal)]/40 bg-[var(--teal-soft)] px-1.5 py-0.5 text-[var(--teal)]">
                                ✓ {Math.round(f.matchScore * 100)}% grounded
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-[var(--text-dim)]">
                            {f.id}
                          </span>
                        </div>

                        <h3 className="mt-2 text-sm font-semibold text-[var(--text)]">
                          {f.title}
                        </h3>

                        <blockquote className="mt-2 border-l-2 border-[var(--amber)]/60 bg-[var(--bg)]/70 px-2.5 py-1.5 font-mono text-[11px] leading-relaxed text-[var(--text-muted)]">
                          “{f.sourceExcerpt}”
                        </blockquote>

                        <p className="mt-2 text-xs leading-relaxed text-[var(--text)]">
                          {f.explanation}
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                          <strong className="text-[var(--amber)]">Consequence:</strong>{" "}
                          {f.potentialConsequence}
                        </p>

                        {f.contradictsClause && (
                          <p className="mt-1.5 text-xs text-[var(--danger)]">
                            <strong>Conflicts with:</strong> {f.contradictsClause}
                          </p>
                        )}

                        {tr && (
                          <div className="mt-2 rounded border border-[var(--teal)]/40 bg-[var(--teal-soft)] p-2.5 text-xs leading-relaxed text-[var(--text)]">
                            <div className="mb-1 font-mono text-[10px] uppercase text-[var(--teal)]">
                              Translated ({tr.lang}) · Sarvam-Translate v1
                            </div>
                            {tr.text}
                          </div>
                        )}

                        <p className="mt-2 border-t border-[var(--border)] pt-2 text-[11px] text-[var(--text-dim)]">
                          <span className="text-[var(--teal)]">Verifier:</span> {f.verifierNotes}
                        </p>

                        <div
                          className="mt-2.5 flex flex-wrap gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => void handleTranslateFinding(f)}
                            disabled={translatingId === f.id}
                            className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:border-[var(--teal)] hover:text-[var(--teal)]"
                          >
                            {translatingId === f.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Languages className="h-3 w-3" />
                            )}
                            Translate
                          </button>
                          <button
                            onClick={() => void handleSpeakFinding(f)}
                            disabled={speakingId === f.id}
                            className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:border-[var(--amber)] hover:text-[var(--amber)]"
                          >
                            {speakingId === f.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Volume2 className="h-3 w-3" />
                            )}
                            Listen
                          </button>
                          <button
                            onClick={() => {
                              setFocusedClauseId(f.clauseId);
                              setActiveTab("ask");
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                          >
                            <MessageSquare className="h-3 w-3" />
                            Ask about clause
                          </button>
                        </div>
                      </article>
                    );
                  })
                )}

                <p className="pt-2 text-[11px] text-[var(--text-dim)]">
                  {analysis?.disclaimer}
                </p>
              </div>
            )}

            {activeTab === "facts" && (
              <div className="space-y-5">
                {!analysis?.extracted ? (
                  <p className="text-sm text-[var(--text-dim)]">Extraction results not ready yet.</p>
                ) : (
                  (
                    [
                      { title: "Parties", items: analysis.extracted.parties },
                      { title: "Key Amounts & Fees", items: analysis.extracted.keyAmounts },
                      { title: "Key Dates", items: analysis.extracted.keyDates },
                      { title: "Obligations", items: analysis.extracted.obligations },
                      { title: "Deadlines", items: analysis.extracted.deadlines },
                      {
                        title: "Missing Standard Information",
                        items: analysis.extracted.missingStandardItems,
                      },
                    ] as const
                  ).map(
                    (section) =>
                      section.items.length > 0 && (
                        <div key={section.title}>
                          <h3 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[var(--amber)]">
                            {section.title}
                          </h3>
                          <div className="space-y-1.5">
                            {section.items.map((item, idx) => (
                              <button
                                key={idx}
                                onClick={() => item.pageNumber && setCurrentPage(item.pageNumber)}
                                className="flex w-full items-start justify-between gap-3 rounded-md border border-[var(--border)] bg-[var(--surface-2)] p-2.5 text-left transition hover:border-[var(--border-strong)]"
                              >
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-[var(--text)]">
                                    {item.label}
                                  </div>
                                  <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                                    {item.value}
                                  </div>
                                </div>
                                {item.pageNumber && (
                                  <span className="shrink-0 rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--teal)]">
                                    p.{item.pageNumber}
                                    {item.clauseId ? ` §${item.clauseId}` : ""}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      )
                  )
                )}
              </div>
            )}

            {activeTab === "action" && (
              <div className="space-y-5">
                {!analysis?.actionPlan ? (
                  <p className="text-sm text-[var(--text-dim)]">Action plan not ready yet.</p>
                ) : (
                  <>
                    <div className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-2)] p-3.5">
                      <h3 className="font-mono text-[11px] uppercase tracking-wider text-[var(--amber)]">
                        Executive Summary
                      </h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-[var(--text)]">
                        {analysis.actionPlan.executiveSummary}
                      </p>
                    </div>

                    <div>
                      <h3 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[var(--teal)]">
                        Clarification Questions
                      </h3>
                      <ol className="space-y-1.5 text-xs text-[var(--text-muted)]">
                        {analysis.actionPlan.clarificationQuestions.map((q, i) => (
                          <li
                            key={i}
                            className="rounded border border-[var(--border)] bg-[var(--surface-2)] p-2.5 leading-relaxed"
                          >
                            <span className="mr-1.5 font-mono text-[var(--amber)]">
                              {i + 1}.
                            </span>
                            {q}
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div>
                      <h3 className="mb-2 font-mono text-[11px] uppercase tracking-wider text-[var(--amber)]">
                        Negotiation Points
                      </h3>
                      <ul className="space-y-1.5 text-xs text-[var(--text-muted)]">
                        {analysis.actionPlan.negotiationPoints.map((n, i) => (
                          <li
                            key={i}
                            className="rounded border border-[var(--border)] bg-[var(--surface-2)] p-2.5 leading-relaxed"
                          >
                            • {n}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-3">
                      <h3 className="font-mono text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                        Editable Communication Drafts
                      </h3>
                      {analysis.actionPlan.communicationDrafts.map((draft, i) => {
                        const fullText = draft.subject
                          ? `Subject: ${draft.subject}\n\n${draft.body}`
                          : draft.body;
                        return (
                          <div
                            key={i}
                            className="rounded-lg border border-[var(--border-strong)] bg-[#0f1217] p-3"
                          >
                            <div className="mb-2 flex items-center justify-between">
                              <span className="font-mono text-[11px] uppercase text-[var(--amber)]">
                                {draft.channel} · {draft.purpose}
                              </span>
                              <button
                                onClick={() => void handleCopy(`draft-${i}`, fullText)}
                                className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--text-muted)] hover:text-[var(--text)]"
                              >
                                {copiedId === `draft-${i}` ? (
                                  <>
                                    <Check className="h-3 w-3 text-[var(--teal)]" /> Copied
                                  </>
                                ) : (
                                  <>
                                    <ClipboardCopy className="h-3 w-3" /> Copy
                                  </>
                                )}
                              </button>
                            </div>
                            {draft.subject && (
                              <div className="mb-1.5 text-xs font-medium text-[var(--text)]">
                                Subject: {draft.subject}
                              </div>
                            )}
                            <textarea
                              defaultValue={draft.body}
                              rows={draft.channel === "email" ? 7 : 4}
                              className="w-full rounded border border-[var(--border)] bg-[var(--surface)] p-2 text-xs leading-relaxed text-[var(--text-muted)] outline-none focus:border-[var(--amber)]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === "ask" && (
              <AssistantPanel
                documentId={docId}
                languages={languages}
                selectedLang={targetLang}
                onLangChange={setTargetLang}
                focusedClauseId={focusedClauseId}
                onClearFocus={() => setFocusedClauseId(null)}
                onCiteHighlight={(page, boxes, label) => {
                  setCurrentPage(page);
                  setActiveFindingId(null);
                  setExtraHighlight({ pageNumber: page, boxes, label });
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
