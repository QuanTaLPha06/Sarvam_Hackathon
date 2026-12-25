"use client";

import { Download, FileJson } from "lucide-react";
import { downloadReport } from "@/lib/api";
import type { AnalysisReport } from "@/lib/types";
import { Button, SectionLabel, SeverityIndicator } from "./ui/primitives";

export function ReportView({
  documentId,
  report,
  onJumpToPage,
}: {
  documentId: string;
  report: AnalysisReport;
  onJumpToPage: (page: number) => void;
}) {
  const { riskSummary, extracted, classification, findings, rejectedFindings } = report;
  const total = Math.max(1, riskSummary.highCount + riskSummary.mediumCount + riskSummary.lowCount);
  const highPct = (riskSummary.highCount / total) * 100;
  const medPct = (riskSummary.mediumCount / total) * 100;
  const lowPct = (riskSummary.lowCount / total) * 100;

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
        <div className="flex items-center gap-2">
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

      <p className="text-[11px] leading-relaxed text-[var(--text-dim)]">{report.disclaimer}</p>
    </div>
  );
}
