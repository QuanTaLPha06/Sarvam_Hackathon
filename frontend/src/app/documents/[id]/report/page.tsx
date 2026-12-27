"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Download, Loader2, Printer } from "lucide-react";
import { downloadReport, fetchAnalysis, fetchDocument } from "@/lib/api";
import type { AnalysisReport, DocumentRecord } from "@/lib/types";
import {
  Button,
  PaperlessMark,
  SectionLabel,
  SeverityIndicator,
} from "@/components/ui/primitives";

export default function PrintableReportPage() {
  const params = useParams<{ id: string }>();
  const docId = params.id;

  const [doc, setDoc] = useState<DocumentRecord | null>(null);
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [d, a] = await Promise.all([fetchDocument(docId), fetchAnalysis(docId)]);
        setDoc(d);
        if (!a) {
          setError("No analysis report found yet. Run the audit in the workspace first.");
        } else {
          setReport(a.analysis);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load report.");
      } finally {
        setLoading(false);
      }
    })();
  }, [docId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] text-[13px] text-[var(--text-dim)]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--primary)]" />
        Preparing briefing memo...
      </div>
    );
  }

  if (error || !report || !doc) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg)] px-4 text-center">
        <p className="text-sm text-[var(--danger-text)]">{error ?? "Report unavailable."}</p>
        <Link href={`/documents/${docId}`} className="mt-4">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to workspace
          </Button>
        </Link>
      </div>
    );
  }

  const { riskSummary, extracted, classification, findings, actionPlan } = report;
  const total = Math.max(1, riskSummary.highCount + riskSummary.mediumCount + riskSummary.lowCount);

  return (
    <div className="min-h-screen bg-[var(--bg)] py-6 sm:py-10">
      {/* Screen-only toolbar */}
      <div className="print-hide mx-auto mb-6 flex max-w-[820px] flex-wrap items-center justify-between gap-2 px-4 sm:px-0">
        <Link href={`/documents/${docId}`}>
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.7} />
            Back to workspace
          </Button>
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void downloadReport(docId, "md")}>
            <Download className="h-3.5 w-3.5" strokeWidth={1.7} />
            Markdown
          </Button>
          <Button variant="primary" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" strokeWidth={1.7} />
            Print / Save as PDF
          </Button>
        </div>
      </div>

      {/* Editorial Briefing Memo Sheet */}
      <article className="print-sheet mx-auto max-w-[820px] rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-7 py-10 shadow-[var(--shadow-sheet)] sm:px-12 sm:py-14">
        {/* Memo Masthead */}
        <header className="border-b border-[var(--border-strong)] pb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[var(--text)]">
              <PaperlessMark className="h-5 w-5" />
              <span className="text-[15px] font-semibold tracking-[-0.02em]">paperless</span>
            </div>
            <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[var(--text-dim)]">
              Document Intelligence Memo
            </span>
          </div>

          <h1 className="font-editorial mt-6 text-[34px] font-normal leading-[1.12] tracking-[-0.02em] text-[var(--text)]">
            {classification?.title ?? doc.originalFilename}
          </h1>

          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-[var(--border)] pt-4 text-[12px] sm:grid-cols-4">
            <div>
              <dt className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-dim)]">File</dt>
              <dd className="mt-0.5 truncate font-medium text-[var(--text)]">{doc.originalFilename}</dd>
            </div>
            <div>
              <dt className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-dim)]">Category</dt>
              <dd className="mt-0.5 capitalize font-medium text-[var(--text)]">
                {classification?.category ?? doc.category}
              </dd>
            </div>
            <div>
              <dt className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-dim)]">Pages</dt>
              <dd className="mt-0.5 font-mono tabular-nums text-[var(--text)]">
                {doc.detectedPageCount ?? doc.parsedSummary?.pageCount ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-dim)]">Generated</dt>
              <dd className="mt-0.5 font-mono text-[var(--text)]">
                {new Date(report.completedAt ?? Date.now()).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </dd>
            </div>
          </dl>
        </header>

        {/* Executive Summary & Metrics */}
        <section className="print-avoid-break mt-7">
          <SectionLabel>Executive Summary</SectionLabel>
          {actionPlan?.executiveSummary && (
            <p className="mt-2 font-editorial text-[16px] leading-[1.6] text-[var(--text)]">
              {actionPlan.executiveSummary}
            </p>
          )}

          <div className="mt-5 grid grid-cols-2 divide-y divide-[var(--border)] border-y border-[var(--border)] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="py-3 sm:px-4 sm:first:pl-0">
              <div className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-dim)]">Risk index</div>
              <div className="mt-1 font-mono text-[22px] font-medium tabular-nums">
                {riskSummary.riskScore}
                <span className="text-[11px] font-normal text-[var(--text-dim)]">/100</span>
              </div>
            </div>
            <div className="py-3 sm:px-4">
              <div className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-dim)]">Verified findings</div>
              <div className="mt-1 font-mono text-[22px] font-medium tabular-nums">
                {riskSummary.totalActiveFindings}
              </div>
            </div>
            <div className="py-3 sm:px-4">
              <div className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-dim)]">Contradictions</div>
              <div className="mt-1 font-mono text-[22px] font-medium tabular-nums">
                {riskSummary.contradictionCount}
              </div>
            </div>
            <div className="py-3 sm:px-4 sm:last:pr-0">
              <div className="text-[10.5px] uppercase tracking-[0.06em] text-[var(--text-dim)]">BBox grounded</div>
              <div className="mt-1 font-mono text-[22px] font-medium tabular-nums text-[var(--primary)]">
                {riskSummary.groundedCount}/{riskSummary.totalActiveFindings}
              </div>
            </div>
          </div>

          <div className="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
            <div style={{ width: `${(riskSummary.highCount / total) * 100}%` }} className="bg-[var(--danger)]" />
            <div style={{ width: `${(riskSummary.mediumCount / total) * 100}%` }} className="bg-[var(--warning)]" />
            <div style={{ width: `${(riskSummary.lowCount / total) * 100}%` }} className="bg-[var(--primary)]" />
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[10.5px] text-[var(--text-dim)]">
            <span>{riskSummary.highCount} high · {riskSummary.mediumCount} medium · {riskSummary.lowCount} low</span>
            <span>{report.rejectedFindings.length} unsupported claim(s) rejected by verifier</span>
          </div>
        </section>

        {/* Financial Obligations Table */}
        {extracted && extracted.keyAmounts.length > 0 && (
          <section className="print-avoid-break mt-8">
            <SectionLabel className="mb-2">Financial Obligations & Charges</SectionLabel>
            <table className="w-full border-collapse border-y border-[var(--border)] text-left text-[12.5px]">
              <tbody className="divide-y divide-[var(--border)]">
                {extracted.keyAmounts.map((a, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-4 font-medium text-[var(--text)]">{a.label}</td>
                    <td className="py-2 pr-4 font-mono text-[12px] text-[var(--text-muted)]">{a.value}</td>
                    <td className="py-2 text-right font-mono text-[11px] text-[var(--text-dim)]">
                      p.{a.pageNumber ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Key Dates */}
        {extracted && extracted.keyDates.length > 0 && (
          <section className="print-avoid-break mt-8">
            <SectionLabel className="mb-2">Key Dates & Terms</SectionLabel>
            <table className="w-full border-collapse border-y border-[var(--border)] text-left text-[12.5px]">
              <tbody className="divide-y divide-[var(--border)]">
                {extracted.keyDates.map((d, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-4 font-medium text-[var(--text)]">{d.label}</td>
                    <td className="py-2 pr-4 text-[var(--text-muted)]">{d.value}</td>
                    <td className="py-2 text-right font-mono text-[11px] text-[var(--text-dim)]">
                      p.{d.pageNumber ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {/* Evidence-Backed Findings */}
        <section className="mt-9">
          <SectionLabel className="mb-3">Evidence-Backed Findings ({findings.length})</SectionLabel>
          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {findings.map((f) => (
              <div key={f.id} className="print-avoid-break py-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <SeverityIndicator severity={f.severity} />
                    <span className="font-mono text-[11px] text-[var(--text-dim)]">
                      Page {f.pageNumber}
                      {f.clauseId ? ` · Clause ${f.clauseId}` : ""}
                    </span>
                    {f.verificationStatus === "contradiction_confirmed" && (
                      <span className="font-mono text-[10px] font-medium uppercase text-[var(--danger-text)]">
                        Contradiction
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-[10.5px] text-[var(--text-dim)]">{f.id}</span>
                </div>
                <h3 className="mt-2 text-[15px] font-semibold text-[var(--text)]">{f.title}</h3>
                <blockquote className="mt-2 border-l-2 border-[var(--border-strong)] bg-[var(--surface-2)]/70 px-3.5 py-2 font-editorial text-[13.5px] leading-[1.55] text-[var(--text)]">
                  “{f.sourceExcerpt}”
                </blockquote>
                <p className="mt-2 text-[12.5px] leading-[1.6] text-[var(--text-muted)]">
                  {f.explanation}
                </p>
                <p className="mt-1 text-[12.5px] leading-[1.55] text-[var(--text)]">
                  <span className="font-medium text-[var(--text-muted)]">Potential impact: </span>
                  {f.potentialConsequence}
                </p>
                <p className="mt-1.5 text-[12px] text-[var(--primary)]">
                  Ask before signing: “{f.recommendedQuestion}”
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Action Plan */}
        {actionPlan && (
          <section className="print-avoid-break mt-9">
            <SectionLabel className="mb-2">Recommended Questions Before Signing</SectionLabel>
            <ol className="space-y-1.5 text-[13px] text-[var(--text)]">
              {actionPlan.clarificationQuestions.map((q, i) => (
                <li key={i} className="flex gap-2.5">
                  <span className="font-mono text-[11px] text-[var(--text-dim)]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span>{q}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Footer Disclaimer */}
        <footer className="mt-10 border-t border-[var(--border-strong)] pt-4 text-[11px] leading-relaxed text-[var(--text-dim)]">
          <p>{report.disclaimer}</p>
          <p className="mt-1 font-mono text-[10px]">
            Audited with Sarvam Vision (Document AI), Sarvam 105B, Sarvam Prism, Token Factory (gemma4), Sarvam Dictate, Saaras v4, Bulbul v4 Flash, Content Studio (Dubbing API), and Sarvam-Translate v1.
          </p>
        </footer>
      </article>
    </div>
  );
}
