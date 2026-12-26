"use client";

import { useState } from "react";
import Link from "next/link";
import { Download, FileJson, Loader2, Printer, Volume2 } from "lucide-react";
import {
  downloadReport,
  generateVoiceBrief,
  type VoiceBriefResponse,
} from "@/lib/api";
import type { AnalysisReport, SupportedLanguage } from "@/lib/types";
import { Button, SectionLabel, SeverityIndicator } from "./ui/primitives";

export function ReportView({
  documentId,
  report,
  languages,
  onJumpToPage,
}: {
  documentId: string;
  report: AnalysisReport;
  languages: SupportedLanguage[];
  onJumpToPage: (page: number) => void;
}) {
  const { riskSummary, extracted, classification, findings, rejectedFindings } = report;
  const total = Math.max(1, riskSummary.highCount + riskSummary.mediumCount + riskSummary.lowCount);
  const highPct = (riskSummary.highCount / total) * 100;
  const medPct = (riskSummary.mediumCount / total) * 100;
  const lowPct = (riskSummary.lowCount / total) * 100;

  const [briefLang, setBriefLang] = useState("hi-IN");
  const [briefHinglish, setBriefHinglish] = useState(true);
  const [briefLoading, setBriefLoading] = useState(false);
  const [briefError, setBriefError] = useState<string | null>(null);
  const [brief, setBrief] = useState<VoiceBriefResponse | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);

  async function handleGenerateBrief() {
    setBriefError(null);
    setBriefLoading(true);
    try {
      const res = await generateVoiceBrief(documentId, {
        languageCode: briefLang,
        mode: briefHinglish ? "hinglish" : "standard",
      });
      setBrief(res);
    } catch (err) {
      setBriefError(err instanceof Error ? err.message : "Could not generate voice brief.");
    } finally {
      setBriefLoading(false);
    }
  }

  return (
    <div className="space-y-7">
      {/* Header & Exports */}
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div>
          <SectionLabel>Risk Report</SectionLabel>
          <h2 className="font-editorial mt-1 text-[22px] font-normal tracking-[-0.015em] text-[var(--text)]">
            {classification?.title ?? "Document Intelligence Report"}
          </h2>
          {report.actionPlan?.executiveSummary && (
            <p className="mt-2 max-w-prose text-[13px] leading-relaxed text-[var(--text-muted)]">
              {report.actionPlan.executiveSummary}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href={`/documents/${documentId}/report`}>
            <Button variant="primary" size="sm">
              <Printer className="h-3.5 w-3.5" strokeWidth={1.7} />
              Printable PDF
            </Button>
          </Link>
          <Button variant="secondary" size="sm" onClick={() => void downloadReport(documentId, "md")}>
            <Download className="h-3.5 w-3.5" strokeWidth={1.65} />
            Markdown
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void downloadReport(documentId, "json")}>
            <FileJson className="h-3.5 w-3.5" strokeWidth={1.65} />
            JSON
          </Button>
        </div>
      </div>

      {/* 60-Second Multilingual Voice Brief */}
      <div className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-2)]/65 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-[var(--primary)]" strokeWidth={1.7} />
            <div>
              <div className="text-[12.5px] font-medium text-[var(--text)]">
                60-second voice brief
              </div>
              <div className="text-[11px] text-[var(--text-dim)]">
                Spoken summary via Sarvam-Translate & Bulbul v4 Flash
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={briefLang}
              onChange={(e) => {
                setBriefLang(e.target.value);
                if (e.target.value !== "hi-IN") setBriefHinglish(false);
              }}
              aria-label="Voice brief language"
              className="h-8 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-[11.5px] text-[var(--text)] outline-none focus:border-[var(--primary)]"
            >
              {(languages.length
                ? languages
                : [{ code: "en-IN", label: "English (India)", nativeLabel: "English" }]
              ).map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setBriefHinglish((v) => !v)}
              className={`h-8 rounded-md border px-2 text-[11.5px] transition ${
                briefHinglish
                  ? "border-[var(--primary)]/50 bg-[var(--primary-soft)] font-medium text-[var(--primary)]"
                  : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-muted)]"
              }`}
            >
              Hinglish
            </button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleGenerateBrief()}
              disabled={briefLoading}
            >
              {briefLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" strokeWidth={1.7} />
              )}
              {brief ? "Regenerate" : "Generate audio"}
            </Button>
          </div>
        </div>

        {briefError && (
          <p className="mt-2 text-[11.5px] text-[var(--danger-text)]">{briefError}</p>
        )}

        {brief && (
          <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
            <audio
              controls
              autoPlay
              src={`data:${brief.mimeType};base64,${brief.audioBase64}`}
              className="h-9 w-full"
            />
            <div className="flex items-center justify-between text-[11px] text-[var(--text-dim)]">
              <span className="font-mono">
                ~{brief.estimatedDurationSec}s · {brief.languageCode} · {brief.model}
              </span>
              <button
                onClick={() => setShowTranscript((v) => !v)}
                className="font-medium text-[var(--primary)] hover:underline"
              >
                {showTranscript ? "Hide transcript" : "Read transcript"}
              </button>
            </div>
            {showTranscript && (
              <p className="rounded border border-[var(--border)] bg-[var(--surface)] p-2.5 text-[12px] leading-relaxed text-[var(--text-muted)]">
                {brief.script}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Minimalist Key Metrics Ledger (flat hairline strip, NOT boxes) */}
      <div className="grid grid-cols-2 divide-y divide-[var(--border)] border-y border-[var(--border)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="py-3 sm:px-4 sm:first:pl-0">
          <div className="text-[11px] text-[var(--text-dim)]">Risk index</div>
          <div className="mt-1 flex items-baseline gap-1 font-mono text-[22px] font-medium tabular-nums text-[var(--text)]">
            {riskSummary.riskScore}
            <span className="text-[11px] font-normal text-[var(--text-dim)]">/100</span>
          </div>
          <div className="mt-0.5">
            <SeverityIndicator
              severity={
                riskSummary.overallRiskLevel === "high"
                  ? "high"
                  : riskSummary.overallRiskLevel === "medium"
                    ? "medium"
                    : "minimal"
              }
              label={`${riskSummary.overallRiskLevel} attention`}
            />
          </div>
        </div>
        <div className="py-3 sm:px-4">
          <div className="text-[11px] text-[var(--text-dim)]">Active findings</div>
          <div className="mt-1 font-mono text-[22px] font-medium tabular-nums text-[var(--text)]">
            {riskSummary.totalActiveFindings}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-dim)]">
            {riskSummary.contradictionCount} contradiction{riskSummary.contradictionCount === 1 ? "" : "s"}
          </div>
        </div>
        <div className="py-3 sm:px-4">
          <div className="text-[11px] text-[var(--text-dim)]">Evidence grounded</div>
          <div className="mt-1 font-mono text-[22px] font-medium tabular-nums text-[var(--primary)]">
            {riskSummary.groundedCount}/{riskSummary.totalActiveFindings}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-dim)]">
            Matched to Vision bbox
          </div>
        </div>
        <div className="py-3 sm:px-4 sm:last:pr-0">
          <div className="text-[11px] text-[var(--text-dim)]">Rejected claims</div>
          <div className="mt-1 font-mono text-[22px] font-medium tabular-nums text-[var(--text)]">
            {rejectedFindings.length}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-dim)]">
            Filtered by verifier
          </div>
        </div>
      </div>

      {/* Minimalist Severity Distribution Bar (SVG) */}
      <div>
        <div className="mb-2 flex items-center justify-between text-[11px]">
          <span className="font-medium text-[var(--text-muted)]">Severity distribution</span>
          <span className="font-mono tabular-nums text-[var(--text-dim)]">
            {riskSummary.highCount} high · {riskSummary.mediumCount} medium · {riskSummary.lowCount} low
          </span>
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
          {highPct > 0 && (
            <div style={{ width: `${highPct}%` }} className="bg-[var(--danger)] transition-all" />
          )}
          {medPct > 0 && (
            <div style={{ width: `${medPct}%` }} className="bg-[var(--warning)] transition-all" />
          )}
          {lowPct > 0 && (
            <div style={{ width: `${lowPct}%` }} className="bg-[var(--primary)] transition-all" />
          )}
        </div>
      </div>

      {/* Financial Obligations Table */}
      {extracted && extracted.keyAmounts.length > 0 && (
        <div>
          <SectionLabel className="mb-2">Financial obligations & charges</SectionLabel>
          <div className="overflow-x-auto border-y border-[var(--border)]">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <tbody className="divide-y divide-[var(--border)]">
                {extracted.keyAmounts.map((item, i) => (
                  <tr
                    key={i}
                    onClick={() => item.pageNumber && onJumpToPage(item.pageNumber)}
                    className="cursor-pointer transition-colors hover:bg-[var(--surface-2)]/70"
                  >
                    <td className="py-2.5 pr-3 font-medium text-[var(--text)]">{item.label}</td>
                    <td className="py-2.5 pr-3 font-mono text-[12px] tabular-nums text-[var(--text-muted)]">
                      {item.value}
                    </td>
                    <td className="py-2.5 text-right font-mono text-[11px] text-[var(--text-dim)]">
                      {item.pageNumber ? `p.${item.pageNumber}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Important Deadlines & Dates Table */}
      {extracted && (extracted.keyDates.length > 0 || extracted.deadlines.length > 0) && (
        <div>
          <SectionLabel className="mb-2">Key dates & deadlines</SectionLabel>
          <div className="overflow-x-auto border-y border-[var(--border)]">
            <table className="w-full border-collapse text-left text-[12.5px]">
              <tbody className="divide-y divide-[var(--border)]">
                {[...extracted.keyDates, ...extracted.deadlines].map((item, i) => (
                  <tr
                    key={i}
                    onClick={() => item.pageNumber && onJumpToPage(item.pageNumber)}
                    className="cursor-pointer transition-colors hover:bg-[var(--surface-2)]/70"
                  >
                    <td className="py-2.5 pr-3 font-medium text-[var(--text)]">{item.label}</td>
                    <td className="py-2.5 pr-3 text-[var(--text-muted)]">{item.value}</td>
                    <td className="py-2.5 text-right font-mono text-[11px] text-[var(--text-dim)]">
                      {item.pageNumber ? `p.${item.pageNumber}` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Findings Index */}
      <div>
        <SectionLabel className="mb-2">Evidence-backed findings index</SectionLabel>
        <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {findings.map((f) => (
            <button
              key={f.id}
              onClick={() => onJumpToPage(f.pageNumber)}
              className="grid w-full grid-cols-[64px_1fr_56px] items-baseline gap-3 py-2.5 text-left text-[12.5px] transition-colors hover:bg-[var(--surface-2)]/70"
            >
              <SeverityIndicator severity={f.severity} />
              <span className="truncate font-medium text-[var(--text)]">{f.title}</span>
              <span className="text-right font-mono text-[11px] text-[var(--text-dim)]">
                p.{f.pageNumber}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Cross-Model Calibration Summary (Sarvam Prism + Token Factory) */}
      {(report.prismSummary || report.secondOpinionSummary) && (
        <div className="grid gap-3 border-b border-[var(--border)] pb-5 sm:grid-cols-2">
          {report.prismSummary && report.prismSummary.scoredCount > 0 && (
            <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-3">
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--primary)]">
                Sarvam Prism · System-1 calibration
              </div>
              <div className="mt-1.5 text-[12.5px] text-[var(--text)]">
                Avg one-sided probability:{" "}
                <span className="font-mono font-medium tabular-nums">
                  {Math.round(report.prismSummary.avgOneSidedProb * 100)}%
                </span>
              </div>
              <p className="mt-0.5 text-[11.5px] text-[var(--text-dim)]">
                {report.prismSummary.scoredCount} finding(s) calibrated ·{" "}
                {report.prismSummary.renegotiateCount} flagged renegotiate
              </p>
            </div>
          )}
          {report.secondOpinionSummary && report.secondOpinionSummary.totalReviewed > 0 && (
            <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-3">
              <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--primary)]">
                Token Factory · {report.secondOpinionSummary.model} second opinion
              </div>
              <div className="mt-1.5 text-[12.5px] text-[var(--text)]">
                <span className="font-mono font-medium tabular-nums">
                  {report.secondOpinionSummary.agreedCount}
                </span>{" "}
                agreed ·{" "}
                <span className="font-mono font-medium tabular-nums">
                  {report.secondOpinionSummary.partialCount}
                </span>{" "}
                partial ·{" "}
                <span className="font-mono font-medium tabular-nums">
                  {report.secondOpinionSummary.contestedCount}
                </span>{" "}
                contested
              </div>
              <p className="mt-0.5 text-[11.5px] text-[var(--text-dim)]">
                Independent open-weight cross-check against Sarvam 105B
              </p>
            </div>
          )}
        </div>
      )}

      {/* Balanced Clauses Noted */}
      {report.cleanControlNotes && report.cleanControlNotes.length > 0 && (
        <div>
          <SectionLabel className="mb-2">Balanced / standard clauses noted</SectionLabel>
          <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-[12px] text-[var(--text-muted)]">
            {report.cleanControlNotes.map((note, idx) => (
              <li key={idx} className="py-2">
                {note}
              </li>
            ))}
          </ul>
        </div>
      )}

      <p className="text-[11px] leading-relaxed text-[var(--text-dim)]">{report.disclaimer}</p>
    </div>
  );
}
