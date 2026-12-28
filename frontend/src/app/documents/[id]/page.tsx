"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  Download,
  FileDiff,
  Languages,
  Loader2,
  Play,
  Printer,
  ShieldAlert,
  Trash2,
  Volume2,
} from "lucide-react";
import { BrandHeader } from "@/components/BrandHeader";
import { ClauseRadarViewer } from "@/components/ClauseRadarViewer";
import { AgentTimeline } from "@/components/AgentTimeline";
import { AssistantPanel } from "@/components/AssistantPanel";
import { PromiseCheckPanel } from "@/components/PromiseCheckPanel";
import { ReportView } from "@/components/ReportView";
import { Button, SectionLabel, SeverityIndicator } from "@/components/ui/primitives";
import {
  API_BASE,
  buildSseAuthQuery,
  deleteDocument,
  downloadReport,
  fetchAnalysis,
  fetchDocument,
  fetchDocumentFileBlob,
  fetchLanguages,
  generateRedline,
  speakText,
  translateText,
  triggerAnalysis,
  type RedlineResponse,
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

type RightTab = "findings" | "promises" | "report" | "pipeline" | "facts" | "actions" | "ask";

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

  const containerRef = useRef<HTMLDivElement | null>(null);
  const [splitPct, setSplitPct] = useState(54);
  const [resizing, setResizing] = useState(false);

  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [fileBlobUrl, setFileBlobUrl] = useState<string | null>(null);
  const [parseEvents, setParseEvents] = useState<DocumentEvent[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisReport | null>(null);
  const [analysisEvents, setAnalysisEvents] = useState<AnalysisEvent[]>([]);
  const [agentStatuses, setAgentStatuses] = useState<AgentExecutionRecord[]>(DEFAULT_AGENTS);
  const [languages, setLanguages] = useState<SupportedLanguage[]>([]);
  const [targetLang, setTargetLang] = useState("hi-IN");

  const [activeTab, setActiveTab] = useState<RightTab>("pipeline");
  const [currentPage, setCurrentPage] = useState(1);
  const [activeFindingId, setActiveFindingId] = useState<string | null>(null);
  const [severityFilter, setSeverityFilter] = useState<
    "all" | "high" | "medium" | "low" | "contradiction"
  >("all");
  const [focusedClauseId, setFocusedClauseId] = useState<string | null>(null);
  const [extraHighlight, setExtraHighlight] = useState<{
    pageNumber: number;
    boxes: BoundingBox[];
    label?: string;
  } | null>(null);

  const [translations, setTranslations] = useState<Record<string, { lang: string; text: string }>>({});
  const [translatingId, setTranslatingId] = useState<string | null>(null);
  const [redlines, setRedlines] = useState<Record<string, RedlineResponse>>({});
  const [redliningId, setRedliningId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [draftEdits, setDraftEdits] = useState<Record<number, string>>({});
  const [mobilePane, setMobilePane] = useState<"analysis" | "document">("analysis");
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [startingAnalysis, setStartingAnalysis] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const autoStartedRef = useRef(false);
  const analysisSseStartedRef = useRef(false);
  const analysisEsRef = useRef<EventSource | null>(null);
  const findingAudioRef = useRef<HTMLAudioElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Draggable split divider
  useEffect(() => {
    if (!resizing) return;
    const onMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPct(Math.max(36, Math.min(68, pct)));
    };
    const onUp = () => setResizing(false);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [resizing]);

  const connectAnalysisStream = useCallback(() => {
    if (analysisSseStartedRef.current) return;
    analysisSseStartedRef.current = true;
    void buildSseAuthQuery().then((authQuery) => {
      if (!analysisSseStartedRef.current) return;
      const es = new EventSource(
        `${API_BASE}/api/documents/${encodeURIComponent(docId)}/analysis/events?${authQuery}`
      );
      analysisEsRef.current = es;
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
            analysisEsRef.current = null;
            analysisSseStartedRef.current = false;
            void fetchAnalysis(docId).then((res) => {
              if (res) {
                setAnalysis(res.analysis);
                setAgentStatuses(res.analysis.agentStatuses);
                setAnalysisEvents(res.events);
                if (res.analysis.status === "completed") {
                  setActiveTab("findings");
                  if (res.analysis.findings[0]) {
                    setActiveFindingId(res.analysis.findings[0].id);
                    setCurrentPage(res.analysis.findings[0].pageNumber);
                  }
                }
              }
            });
          }
        } catch {
          // ignore
        }
      };
      es.onerror = () => {
        es.close();
        analysisEsRef.current = null;
        analysisSseStartedRef.current = false;
      };
    });
  }, [docId]);

  const startMultiAgentRun = useCallback(async () => {
    setStartingAnalysis(true);
    setError(null);
    setActiveTab("pipeline");
    try {
      const completedReport = await triggerAnalysis(docId);
      if (completedReport) {
        setAnalysis(completedReport);
        setAgentStatuses(completedReport.agentStatuses);
        if (completedReport.status === "completed") {
          setActiveTab("findings");
          if (completedReport.findings[0]) {
            setActiveFindingId(completedReport.findings[0].id);
            setCurrentPage(completedReport.findings[0].pageNumber);
          }
        }
        return;
      }
      connectAnalysisStream();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start analysis.");
    } finally {
      setStartingAnalysis(false);
    }
  }, [docId, connectAnalysisStream]);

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
            setActiveTab("findings");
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
          const authQuery = await buildSseAuthQuery();
          if (!active) return;
          docEs = new EventSource(
            `${API_BASE}/api/documents/${encodeURIComponent(docId)}/events?${authQuery}`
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
        if (active) setError(err instanceof Error ? err.message : "Failed to load workspace.");
      }
    })();

    return () => {
      active = false;
      docEs?.close();
      analysisEsRef.current?.close();
      analysisEsRef.current = null;
      analysisSseStartedRef.current = false;
      if (findingAudioRef.current) {
        findingAudioRef.current.pause();
        findingAudioRef.current = null;
      }
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [docId, connectAnalysisStream, startMultiAgentRun]);

  function handleSelectFinding(f: GroundedFinding) {
    setActiveFindingId(f.id);
    setCurrentPage(f.pageNumber);
    setExtraHighlight(null);
    setActiveTab("findings");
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

  async function handleRedlineFinding(f: GroundedFinding) {
    setRedliningId(f.id);
    setError(null);
    try {
      const res = await generateRedline(docId, f.id);
      setRedlines((prev) => ({ ...prev, [f.id]: res }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate fair rewrite.");
    } finally {
      setRedliningId(null);
    }
  }

  async function handleSpeakFinding(f: GroundedFinding) {
    setError(null);
    if (findingAudioRef.current) {
      findingAudioRef.current.pause();
      findingAudioRef.current = null;
    }
    if (speakingId === f.id) {
      setSpeakingId(null);
      return;
    }
    setSpeakingId(f.id);
    try {
      const tr = translations[f.id];
      const text = tr
        ? tr.text
        : `${f.severity} risk on page ${f.pageNumber}. ${f.title}. ${f.explanation}`;
      const res = await speakText({
        text,
        languageCode: tr ? tr.lang : "en-IN",
      });
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      findingAudioRef.current = audio;
      audio.onended = () => {
        if (findingAudioRef.current === audio) findingAudioRef.current = null;
        setSpeakingId(null);
      };
      audio.onerror = () => {
        if (findingAudioRef.current === audio) findingAudioRef.current = null;
        setSpeakingId(null);
      };
      await audio.play();
    } catch (err) {
      setSpeakingId(null);
      setError(err instanceof Error ? err.message : "Speech playback failed.");
    }
  }

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1500);
  }

  async function handleDeleteDoc() {
    if (!confirm("Permanently delete this document and all generated analysis artifacts?")) return;
    try {
      await deleteDocument(docId);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete document.");
    }
  }

  const allFindings = analysis?.findings ?? [];
  const filteredFindings = allFindings.filter((f) => {
    if (severityFilter === "all") return true;
    if (severityFilter === "contradiction") {
      return f.verificationStatus === "contradiction_confirmed" || f.category === "contradiction";
    }
    return f.severity === severityFilter;
  });

  // Keyboard-first navigation (j/k findings, 1-7 tabs, Esc clear highlight, p printable memo, ? legend)
  useEffect(() => {
    const tabOrder: RightTab[] = [
      "findings",
      "promises",
      "report",
      "pipeline",
      "facts",
      "actions",
      "ask",
    ];
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === "?") {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }
      if (e.key === "Escape") {
        setShowShortcuts(false);
        setExtraHighlight(null);
        return;
      }
      if (e.key === "p" && analysis?.status === "completed") {
        e.preventDefault();
        router.push(`/documents/${docId}/report`);
        return;
      }
      if (e.key >= "1" && e.key <= "7") {
        const nextTab = tabOrder[Number(e.key) - 1];
        if (nextTab) {
          e.preventDefault();
          setActiveTab(nextTab);
        }
        return;
      }
      if ((e.key === "j" || e.key === "k") && filteredFindings.length > 0) {
        e.preventDefault();
        const curIdx = filteredFindings.findIndex((f) => f.id === activeFindingId);
        const delta = e.key === "j" ? 1 : -1;
        const nextIdx =
          curIdx === -1
            ? delta === 1
              ? 0
              : filteredFindings.length - 1
            : (curIdx + delta + filteredFindings.length) % filteredFindings.length;
        const next = filteredFindings[nextIdx];
        setActiveFindingId(next.id);
        setCurrentPage(next.pageNumber);
        setExtraHighlight(null);
        setActiveTab("findings");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filteredFindings, activeFindingId, analysis?.status, docId, router]);

  const tabs: Array<{ id: RightTab; label: string }> = [
    { id: "findings", label: `Findings${allFindings.length ? ` (${allFindings.length})` : ""}` },
    { id: "promises", label: "Promises" },
    { id: "report", label: "Report" },
    { id: "pipeline", label: "Pipeline" },
    { id: "facts", label: "Facts" },
    { id: "actions", label: "Actions" },
    { id: "ask", label: "Ask" },
  ];

  return (
    <div className="flex h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      <BrandHeader
        rightSlot={
          <div className="flex items-center gap-1.5">
            <Link href="/dashboard">
              <Button variant="ghost" size="sm">
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span className="hidden sm:inline">Dashboard</span>
              </Button>
            </Link>
            {analysis?.status === "completed" && (
              <>
                <Link href={`/documents/${docId}/report`}>
                  <Button variant="ghost" size="sm">
                    <Printer className="h-3.5 w-3.5" strokeWidth={1.7} />
                    <span className="hidden md:inline">Printable brief</span>
                  </Button>
                </Link>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void downloadReport(docId, "md")}
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span className="hidden sm:inline">Export report</span>
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void handleDeleteDoc()}
              aria-label="Delete document"
              className="px-2 text-[var(--text-dim)] hover:text-[var(--danger-text)]"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.7} />
            </Button>
          </div>
        }
      />

      {/* Document Meta Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 sm:px-6">
        <div className="min-w-0">
          <h1 className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[var(--text)]">
            {analysis?.classification?.title ?? doc?.originalFilename ?? "Loading document..."}
          </h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-dim)]">
            <span>{doc?.originalFilename}</span>
            {analysis?.classification && (
              <>
                <span>·</span>
                <span className="capitalize">{analysis.classification.category}</span>
              </>
            )}
            {analysis?.totalDurationMs && (
              <>
                <span>·</span>
                <span className="tabular-nums">
                  {(analysis.totalDurationMs / 1000).toFixed(1)}s
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {analysis?.status === "completed" && (
            <>
              <SeverityIndicator
                severity={
                  analysis.riskSummary.overallRiskLevel === "high"
                    ? "high"
                    : analysis.riskSummary.overallRiskLevel === "medium"
                      ? "medium"
                      : "minimal"
                }
                label={`${analysis.riskSummary.overallRiskLevel} attention · ${analysis.riskSummary.riskScore}/100`}
              />
              <span className="hidden h-3.5 w-px bg-[var(--border-strong)] sm:inline-block" />
              <span className="hidden font-mono text-[11px] tabular-nums text-[var(--primary)] sm:inline">
                {analysis.riskSummary.groundedCount}/{analysis.riskSummary.totalActiveFindings} grounded
              </span>
              <button
                type="button"
                onClick={() => setShowShortcuts((v) => !v)}
                title="Keyboard shortcuts (?)"
                className="hidden h-6 w-6 items-center justify-center rounded border border-[var(--border-strong)] font-mono text-[11px] text-[var(--text-dim)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] lg:inline-flex"
              >
                ?
              </button>
            </>
          )}
          {doc &&
            (doc.status === "completed" || doc.status === "partially_completed") &&
            !analysis && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => void startMultiAgentRun()}
                disabled={startingAnalysis}
              >
                {startingAnalysis ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Run audit
              </Button>
            )}
        </div>
      </div>

      {error && (
        <div className="border-b border-[var(--danger)]/35 bg-[var(--danger-soft)] px-4 py-2 text-[12px] text-[var(--danger-text)] sm:px-6">
          {error}
        </div>
      )}

      {showShortcuts && (
        <div className="hidden flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-2)]/80 px-6 py-2 font-mono text-[11px] text-[var(--text-muted)] lg:flex">
          <div className="flex flex-wrap items-center gap-4">
            <span><kbd className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px]">j</kbd> / <kbd className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px]">k</kbd> next / prev finding</span>
            <span><kbd className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px]">1–7</kbd> switch tabs</span>
            <span><kbd className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px]">p</kbd> printable brief</span>
            <span><kbd className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 text-[10px]">Esc</kbd> clear highlight</span>
          </div>
          <button
            type="button"
            onClick={() => setShowShortcuts(false)}
            className="text-[var(--text-dim)] hover:text-[var(--text)]"
          >
            Close
          </button>
        </div>
      )}

      {/* Mobile Pane Switcher (< lg) */}
      <div className="flex border-b border-[var(--border)] bg-[var(--surface)] p-1.5 lg:hidden">
        <div className="grid w-full grid-cols-2 rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5">
          <button
            type="button"
            onClick={() => setMobilePane("analysis")}
            className={`rounded py-1.5 text-[12px] font-medium transition ${
              mobilePane === "analysis"
                ? "bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-subtle)]"
                : "text-[var(--text-dim)]"
            }`}
          >
            Analysis{allFindings.length ? ` (${allFindings.length})` : ""}
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("document")}
            className={`rounded py-1.5 text-[12px] font-medium transition ${
              mobilePane === "document"
                ? "bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-subtle)]"
                : "text-[var(--text-dim)]"
            }`}
          >
            Document (p.{currentPage})
          </button>
        </div>
      </div>

      {/* Resizable Split-Screen Workspace */}
      <div
        ref={containerRef}
        className={`flex min-h-0 flex-1 flex-col lg:flex-row ${resizing ? "select-none cursor-col-resize" : ""}`}
      >
        {/* LEFT: Document Viewer */}
        <div
          style={{ flexBasis: `${splitPct}%` }}
          className={`${mobilePane === "document" ? "flex-1" : "hidden"} min-w-0 shrink-0 lg:block lg:min-h-0`}
        >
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

        {/* Draggable Divider (desktop) */}
        <div
          onMouseDown={() => setResizing(true)}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize document and analysis panels"
          className="group relative hidden w-1.5 shrink-0 cursor-col-resize items-center justify-center border-x border-[var(--border)] bg-[var(--bg)] transition hover:bg-[var(--primary-soft)] lg:flex"
        >
          <div className="h-8 w-[2px] rounded-full bg-[var(--border-strong)] group-hover:bg-[var(--primary)]" />
        </div>

        {/* RIGHT: Analysis Sidebar */}
        <div
          className={`${mobilePane === "analysis" ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 flex-col bg-[var(--surface)] lg:flex`}
        >
          {/* Underline Tab Bar */}
          <div className="flex h-11 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-[var(--border)] px-3">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`h-full shrink-0 border-b-2 px-2.5 text-[12.5px] font-medium transition-colors ${
                  activeTab === tab.id
                    ? "border-[var(--primary)] text-[var(--text)]"
                    : "border-transparent text-[var(--text-dim)] hover:text-[var(--text-muted)]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            {activeTab === "pipeline" && (
              <AgentTimeline
                parseEvents={parseEvents}
                agentStatuses={agentStatuses}
                analysisEvents={analysisEvents}
                promptInjectionDetected={analysis?.promptInjectionDetected}
                promptInjectionNotes={analysis?.promptInjectionNotes}
              />
            )}

            {activeTab === "findings" && (
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                  <div className="flex flex-wrap gap-1">
                    {(["all", "high", "medium", "low", "contradiction"] as const).map((sev) => (
                      <button
                        key={sev}
                        onClick={() => setSeverityFilter(sev)}
                        className={`rounded px-2 py-1 text-[11px] font-medium capitalize transition ${
                          severityFilter === sev
                            ? "bg-[var(--primary-soft)] text-[var(--primary)]"
                            : "text-[var(--text-dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                        }`}
                      >
                        {sev}
                      </button>
                    ))}
                  </div>
                  <select
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value)}
                    aria-label="Translation language"
                    className="h-7 rounded border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-[11.5px] text-[var(--text)] outline-none focus:border-[var(--primary)]"
                  >
                    {languages.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>

                {analysis?.promptInjectionDetected && (
                  <div className="mb-3 flex items-center gap-2 rounded-md border border-[var(--warning)]/45 bg-[var(--warning-soft)] px-3 py-2 text-[11.5px] text-[var(--warning-text)]">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7} />
                    <span>
                      Embedded prompt-injection text ignored ({analysis.promptInjectionNotes.length}).
                    </span>
                  </div>
                )}

                {filteredFindings.length === 0 ? (
                  <div className="py-10 text-center text-[13px] text-[var(--text-dim)]">
                    {analysis?.status === "completed"
                      ? "No findings match this filter."
                      : "Analysis in progress — verified findings appear here when complete."}
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {filteredFindings.map((f) => {
                      const isActive = f.id === activeFindingId;
                      const tr = translations[f.id];
                      return (
                        <article
                          key={f.id}
                          onClick={() => handleSelectFinding(f)}
                          className={`-mx-2 cursor-pointer rounded-md px-3 py-4 transition-colors ${
                            isActive
                              ? "bg-[var(--primary-soft)]/70"
                              : "hover:bg-[var(--surface-2)]/65"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2.5">
                              <SeverityIndicator severity={f.severity} />
                              <span className="font-mono text-[11px] text-[var(--text-dim)]">
                                p.{f.pageNumber}
                                {f.clauseId ? ` · §${f.clauseId}` : ""}
                              </span>
                              {f.verificationStatus === "contradiction_confirmed" && (
                                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--danger-text)]">
                                  Contradiction
                                </span>
                              )}
                            </div>
                            <span className="font-mono text-[10.5px] text-[var(--text-dim)]">
                              {f.groundingVerified ? `${Math.round(f.matchScore * 100)}% match` : f.id}
                            </span>
                          </div>

                          <h3 className="mt-2 text-[14px] font-semibold tracking-[-0.01em] text-[var(--text)]">
                            {f.title}
                          </h3>

                          <blockquote className="mt-2 border-l-2 border-[var(--border-strong)] bg-[var(--surface-2)]/80 px-3 py-2 font-editorial text-[13.5px] leading-[1.55] text-[var(--text)]">
                            “{f.sourceExcerpt}”
                          </blockquote>

                          <p className="mt-2.5 text-[12.5px] leading-[1.6] text-[var(--text-muted)]">
                            {f.explanation}
                          </p>
                          <p className="mt-1.5 text-[12.5px] leading-[1.55] text-[var(--text)]">
                            <span className="font-medium text-[var(--text-muted)]">
                              Potential impact:{" "}
                            </span>
                            {f.potentialConsequence}
                          </p>

                          {f.contradictsClause && (
                            <p className="mt-1.5 text-[12px] text-[var(--danger-text)]">
                              Conflicts with: {f.contradictsClause}
                            </p>
                          )}

                          {tr && (
                            <div className="mt-2.5 rounded-md border border-[var(--primary)]/25 bg-[var(--primary-soft)] p-2.5 text-[12.5px] leading-relaxed text-[var(--text)]">
                              <div className="mb-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--primary)]">
                                {tr.lang} · Sarvam-Translate
                              </div>
                              {tr.text}
                            </div>
                          )}

                          {redlines[f.id] && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="mt-3 space-y-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] p-3"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--primary)]">
                                  Suggested fair rewrite
                                </span>
                                <button
                                  onClick={() =>
                                    void handleCopy(`rl-${f.id}`, redlines[f.id].proposedClause)
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--primary)] hover:underline"
                                >
                                  {copiedId === `rl-${f.id}` ? (
                                    <>
                                      <Check className="h-3 w-3" /> Copied
                                    </>
                                  ) : (
                                    <>
                                      <ClipboardCopy className="h-3 w-3" /> Copy clause
                                    </>
                                  )}
                                </button>
                              </div>
                              <div className="grid gap-2">
                                <div className="rounded-r border-l-2 border-[var(--danger)] bg-[var(--danger-soft)]/55 px-2.5 py-2">
                                  <div className="mb-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--danger-text)]">
                                    Current
                                  </div>
                                  <p className="font-editorial text-[12.5px] leading-[1.5] text-[var(--text-muted)] line-through decoration-[var(--danger)]/45">
                                    {redlines[f.id].originalExcerpt}
                                  </p>
                                </div>
                                <div className="rounded-r border-l-2 border-[var(--primary)] bg-[var(--primary-soft)]/80 px-2.5 py-2">
                                  <div className="mb-0.5 font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--primary)]">
                                    Proposed balanced wording
                                  </div>
                                  <p className="font-editorial text-[13px] leading-[1.55] text-[var(--text)]">
                                    {redlines[f.id].proposedClause}
                                  </p>
                                </div>
                              </div>
                              <p className="text-[11.5px] leading-relaxed text-[var(--text-muted)]">
                                {redlines[f.id].rationale}
                              </p>
                              {redlines[f.id].keyChanges.length > 0 && (
                                <ul className="space-y-0.5 text-[11px] text-[var(--text-dim)]">
                                  {redlines[f.id].keyChanges.map((ch, idx) => (
                                    <li key={idx}>• {ch}</li>
                                  ))}
                                </ul>
                              )}
                              <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-[11px]">
                                <span className="truncate text-[var(--text-dim)]">
                                  “{redlines[f.id].politeNoteForOtherParty}”
                                </span>
                                <button
                                  onClick={() =>
                                    void handleCopy(
                                      `rln-${f.id}`,
                                      redlines[f.id].politeNoteForOtherParty
                                    )
                                  }
                                  className="shrink-0 font-medium text-[var(--primary)] hover:underline"
                                >
                                  {copiedId === `rln-${f.id}` ? "Copied" : "Copy note"}
                                </button>
                              </div>
                            </div>
                          )}

                          <p className="mt-2 text-[11.5px] text-[var(--text-dim)]">
                            <span className="text-[var(--primary)]">Verifier:</span>{" "}
                            {f.verifierNotes}
                          </p>

                          {(f.prism || f.secondOpinion) && (
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10.5px] text-[var(--text-dim)]">
                              {f.prism && (
                                <span>
                                  Prism:{" "}
                                  <span
                                    className={
                                      f.prism.oneSidedProb >= 0.7
                                        ? "text-[var(--danger-text)]"
                                        : f.prism.oneSidedProb >= 0.45
                                          ? "text-[var(--warning-text)]"
                                          : "text-[var(--primary)]"
                                    }
                                  >
                                    {Math.round(f.prism.oneSidedProb * 100)}% one-sided
                                  </span>{" "}
                                  · {f.prism.severityScore.toFixed(1)}/4 · {f.prism.recommendedAction}
                                </span>
                              )}
                              {f.secondOpinion && (
                                <span
                                  title={f.secondOpinion.note}
                                  className={
                                    f.secondOpinion.verdict === "agree"
                                      ? "text-[var(--primary)]"
                                      : f.secondOpinion.verdict === "contest"
                                        ? "text-[var(--warning-text)]"
                                        : "text-[var(--text-muted)]"
                                  }
                                >
                                  {f.secondOpinion.model}: {f.secondOpinion.verdict}
                                </span>
                              )}
                            </div>
                          )}

                          <div
                            className="mt-3 flex flex-wrap items-center gap-3 text-[11.5px]"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              onClick={() => void handleRedlineFinding(f)}
                              disabled={redliningId === f.id}
                              className="inline-flex items-center gap-1 font-medium text-[var(--primary)] hover:text-[var(--primary-hover)]"
                            >
                              {redliningId === f.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <FileDiff className="h-3 w-3" strokeWidth={1.7} />
                              )}
                              {redlines[f.id] ? "Regenerate rewrite" : "Draft fair rewrite"}
                            </button>
                            <button
                              onClick={() => void handleTranslateFinding(f)}
                              disabled={translatingId === f.id}
                              className="inline-flex items-center gap-1 font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                            >
                              {translatingId === f.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Languages className="h-3 w-3" strokeWidth={1.7} />
                              )}
                              Translate
                            </button>
                            <button
                              onClick={() => void handleSpeakFinding(f)}
                              disabled={speakingId === f.id}
                              className="inline-flex items-center gap-1 font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                            >
                              {speakingId === f.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Volume2 className="h-3 w-3" strokeWidth={1.7} />
                              )}
                              Listen
                            </button>
                            <button
                              onClick={() => {
                                setFocusedClauseId(f.clauseId);
                                setActiveTab("ask");
                              }}
                              className="font-medium text-[var(--text-muted)] hover:text-[var(--text)]"
                            >
                              Ask about clause →
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {analysis && (
                  <p className="mt-4 border-t border-[var(--border)] pt-3 text-[11px] leading-relaxed text-[var(--text-dim)]">
                    {analysis.disclaimer}
                  </p>
                )}
              </div>
            )}

            {activeTab === "promises" && (
              <PromiseCheckPanel
                documentId={docId}
                languageCode={targetLang}
                onCiteHighlight={(page, boxes, label) => {
                  setCurrentPage(page);
                  setActiveFindingId(null);
                  setExtraHighlight({ pageNumber: page, boxes, label });
                  setMobilePane("document");
                }}
              />
            )}

            {activeTab === "report" &&
              (analysis?.status === "completed" ? (
                <ReportView
                  documentId={docId}
                  report={analysis}
                  languages={languages}
                  onJumpToPage={(page) => {
                    setCurrentPage(page);
                    setMobilePane("document");
                  }}
                />
              ) : (
                <p className="py-10 text-center text-[13px] text-[var(--text-dim)]">
                  The report renders once all four specialist agents complete.
                </p>
              ))}

            {activeTab === "facts" && (
              <div className="space-y-6">
                {!analysis?.extracted ? (
                  <p className="py-10 text-center text-[13px] text-[var(--text-dim)]">
                    Extracted facts are not ready yet.
                  </p>
                ) : (
                  (
                    [
                      { title: "Parties", items: analysis.extracted.parties },
                      { title: "Amounts & charges", items: analysis.extracted.keyAmounts },
                      { title: "Key dates", items: analysis.extracted.keyDates },
                      { title: "Obligations", items: analysis.extracted.obligations },
                      { title: "Deadlines", items: analysis.extracted.deadlines },
                      {
                        title: "Missing standard information",
                        items: analysis.extracted.missingStandardItems,
                      },
                    ] as const
                  ).map(
                    (section) =>
                      section.items.length > 0 && (
                        <div key={section.title}>
                          <SectionLabel className="mb-2">{section.title}</SectionLabel>
                          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                            {section.items.map((item, idx) => (
                              <button
                                key={idx}
                                onClick={() => item.pageNumber && setCurrentPage(item.pageNumber)}
                                className="flex w-full items-start justify-between gap-3 py-2.5 text-left transition-colors hover:bg-[var(--surface-2)]/70"
                              >
                                <div className="min-w-0">
                                  <div className="text-[12.5px] font-medium text-[var(--text)]">
                                    {item.label}
                                  </div>
                                  <div className="mt-0.5 text-[12px] leading-relaxed text-[var(--text-muted)]">
                                    {item.value}
                                  </div>
                                </div>
                                {item.pageNumber && (
                                  <span className="shrink-0 font-mono text-[11px] text-[var(--text-dim)]">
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

            {activeTab === "actions" && (
              <div className="space-y-6">
                {!analysis?.actionPlan ? (
                  <p className="py-10 text-center text-[13px] text-[var(--text-dim)]">
                    Action plan is not ready yet.
                  </p>
                ) : (
                  <>
                    <div>
                      <SectionLabel className="mb-2">Clarification questions</SectionLabel>
                      <ol className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-[13px]">
                        {analysis.actionPlan.clarificationQuestions.map((q, i) => (
                          <li key={i} className="flex gap-3 py-2.5 leading-relaxed text-[var(--text)]">
                            <span className="font-mono text-[11px] text-[var(--text-dim)]">
                              {String(i + 1).padStart(2, "0")}
                            </span>
                            <span>{q}</span>
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div>
                      <SectionLabel className="mb-2">Negotiation points</SectionLabel>
                      <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-[13px]">
                        {analysis.actionPlan.negotiationPoints.map((n, i) => (
                          <li key={i} className="py-2.5 leading-relaxed text-[var(--text-muted)]">
                            {n}
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-4">
                      <SectionLabel>Editable message drafts</SectionLabel>
                      {analysis.actionPlan.communicationDrafts.map((draft, i) => {
                        const currentBody = draftEdits[i] ?? draft.body;
                        const fullText = draft.subject
                          ? `Subject: ${draft.subject}\n\n${currentBody}`
                          : currentBody;
                        return (
                          <div
                            key={i}
                            className="rounded-md border border-[var(--border-strong)] bg-[var(--bg)] p-3"
                          >
                            <div className="mb-2 flex items-center justify-between">
                              <span className="text-[11.5px] font-medium capitalize text-[var(--text)]">
                                {draft.channel}{" "}
                                <span className="font-normal text-[var(--text-dim)]">
                                  · {draft.purpose}
                                </span>
                              </span>
                              <button
                                onClick={() => void handleCopy(`draft-${i}`, fullText)}
                                className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--primary)] hover:text-[var(--primary-hover)]"
                              >
                                {copiedId === `draft-${i}` ? (
                                  <>
                                    <Check className="h-3 w-3" /> Copied
                                  </>
                                ) : (
                                  <>
                                    <ClipboardCopy className="h-3 w-3" /> Copy
                                  </>
                                )}
                              </button>
                            </div>
                            {draft.subject && (
                              <div className="mb-1.5 text-[12px] font-medium text-[var(--text-muted)]">
                                Subject: {draft.subject}
                              </div>
                            )}
                            <textarea
                              value={currentBody}
                              onChange={(e) =>
                                setDraftEdits((prev) => ({ ...prev, [i]: e.target.value }))
                              }
                              rows={draft.channel === "email" ? 7 : 4}
                              className="w-full rounded border border-[var(--border)] bg-[var(--surface)] p-2.5 text-[12.5px] leading-relaxed text-[var(--text)] outline-none focus:border-[var(--primary)]"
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
                  setMobilePane("document");
                }}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
