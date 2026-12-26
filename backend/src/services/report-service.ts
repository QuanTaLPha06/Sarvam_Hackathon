import type { AnalysisReport } from "../types/analysis.js";
import type { DocumentRecord } from "../types/document.js";

export function renderMarkdownReport(doc: DocumentRecord, report: AnalysisReport): string {
  const lines: string[] = [];

  lines.push(`# PAPERLESS — Document Intelligence Report`);
  lines.push(``);
  lines.push(`> **Disclaimer:** ${report.disclaimer}`);
  lines.push(``);
  lines.push(`## Overview`);
  lines.push(`- **Document:** ${report.classification?.title ?? doc.originalFilename}`);
  lines.push(`- **File:** ${doc.originalFilename} (${doc.detectedPageCount ?? doc.parsedSummary?.pageCount ?? "?"} page(s))`);
  lines.push(`- **Category:** ${report.classification?.category ?? doc.category} (${Math.round((report.classification?.confidence ?? 0) * 100)}% confidence)`);
  lines.push(`- **Overall Attention Level:** **${report.riskSummary.overallRiskLevel.toUpperCase()}** (Score: ${report.riskSummary.riskScore}/100)`);
  lines.push(`- **Verified Findings:** ${report.riskSummary.totalActiveFindings} (${report.riskSummary.highCount} high, ${report.riskSummary.mediumCount} medium, ${report.riskSummary.lowCount} low, ${report.riskSummary.contradictionCount} contradiction(s))`);
  lines.push(`- **Evidence Grounding:** ${report.riskSummary.groundedCount}/${report.riskSummary.totalActiveFindings} findings matched to Sarvam Vision bounding boxes`);
  lines.push(`- **Prompt-Injection Shield:** ${report.promptInjectionDetected ? `Quarantined ${report.promptInjectionNotes.length} embedded instruction-like passage(s)` : "No override attempts detected"}`);
  if (report.prismSummary) {
    lines.push(`- **Sarvam Prism Calibration:** ${report.prismSummary.scoredCount} finding(s) scored · Avg P(one-sided): ${Math.round(report.prismSummary.avgOneSidedProb * 100)}% · ${report.prismSummary.renegotiateCount} flagged renegotiate`);
  }
  if (report.secondOpinionSummary) {
    lines.push(`- **Independent Second Opinion (${report.secondOpinionSummary.model}):** ${report.secondOpinionSummary.agreedCount} agreed · ${report.secondOpinionSummary.partialCount} partial · ${report.secondOpinionSummary.contestedCount} contested`);
  }
  lines.push(`- **Generated At:** ${report.completedAt ?? new Date().toISOString()}`);
  lines.push(``);

  if (report.actionPlan?.executiveSummary) {
    lines.push(`## Executive Summary`);
    lines.push(report.actionPlan.executiveSummary);
    lines.push(``);
  }

  if (report.extracted) {
    lines.push(`## Key Extracted Facts`);
    if (report.extracted.parties.length) {
      lines.push(`### Parties`);
      for (const p of report.extracted.parties) {
        lines.push(`- **${p.label}:** ${p.value} *(p.${p.pageNumber ?? "?"}${p.clauseId ? `, Clause ${p.clauseId}` : ""})*`);
      }
      lines.push(``);
    }
    if (report.extracted.keyAmounts.length) {
      lines.push(`### Key Amounts & Fees`);
      for (const a of report.extracted.keyAmounts) {
        lines.push(`- **${a.label}:** ${a.value} *(p.${a.pageNumber ?? "?"}${a.clauseId ? `, Clause ${a.clauseId}` : ""})*`);
      }
      lines.push(``);
    }
    if (report.extracted.keyDates.length) {
      lines.push(`### Key Dates`);
      for (const d of report.extracted.keyDates) {
        lines.push(`- **${d.label}:** ${d.value} *(p.${d.pageNumber ?? "?"}${d.clauseId ? `, Clause ${d.clauseId}` : ""})*`);
      }
      lines.push(``);
    }
    if (report.extracted.missingStandardItems.length) {
      lines.push(`### Missing Standard Information`);
      for (const m of report.extracted.missingStandardItems) {
        lines.push(`- **${m.label}:** ${m.value}`);
      }
      lines.push(``);
    }
  }

  lines.push(`## Verified Findings (${report.findings.length})`);
  lines.push(``);
  for (const f of report.findings) {
    lines.push(`### [${f.severity.toUpperCase()}] ${f.id} — ${f.title}`);
    lines.push(`- **Location:** Page ${f.pageNumber}${f.clauseId ? `, Clause ${f.clauseId}` : ""}`);
    lines.push(`- **Category:** \`${f.category}\` | **Verification:** \`${f.verificationStatus}\` | **Evidence Grounded:** ${f.groundingVerified ? `Yes (${Math.round(f.matchScore * 100)}%)` : "No"}`);
    if (f.contradictsClause) {
      lines.push(`- **Contradicts:** ${f.contradictsClause}`);
    }
    if (f.prism) {
      lines.push(`- **Sarvam Prism Calibration:** P(one-sided) ${Math.round(f.prism.oneSidedProb * 100)}% · Severity ${f.prism.severityScore.toFixed(1)}/${f.prism.severityMax} · Action: \`${f.prism.recommendedAction}\` (${Math.round(f.prism.actionConfidence * 100)}% conf.)`);
    }
    if (f.secondOpinion) {
      lines.push(`- **Second Opinion (${f.secondOpinion.model}):** \`${f.secondOpinion.verdict.toUpperCase()}\` — ${f.secondOpinion.note}`);
    }
    lines.push(`- **Source Excerpt:** "${f.sourceExcerpt}"`);
    lines.push(`- **Explanation:** ${f.explanation}`);
    lines.push(`- **Potential Consequence:** ${f.potentialConsequence}`);
    lines.push(`- **Verifier Notes:** ${f.verifierNotes}`);
    lines.push(`- **Suggested Question:** ${f.recommendedQuestion}`);
    lines.push(`- **Recommended Next Step:** ${f.recommendedNextStep}`);
    lines.push(``);
  }

  if (report.actionPlan) {
    lines.push(`## Action Plan`);
    if (report.actionPlan.clarificationQuestions.length) {
      lines.push(`### Clarification Questions`);
      for (const q of report.actionPlan.clarificationQuestions) lines.push(`1. ${q}`);
      lines.push(``);
    }
    if (report.actionPlan.negotiationPoints.length) {
      lines.push(`### Negotiation Points`);
      for (const n of report.actionPlan.negotiationPoints) lines.push(`- ${n}`);
      lines.push(``);
    }
    if (report.actionPlan.nextSteps.length) {
      lines.push(`### Next Steps Before Signing`);
      for (const s of report.actionPlan.nextSteps) lines.push(`- [ ] ${s}`);
      lines.push(``);
    }
    if (report.actionPlan.communicationDrafts.length) {
      lines.push(`### Editable Communication Drafts`);
      for (const draft of report.actionPlan.communicationDrafts) {
        const fence = draft.body.includes("```") ? "````" : "```";
        lines.push(`#### ${draft.channel.toUpperCase()} — ${draft.purpose}`);
        if (draft.subject) lines.push(`**Subject:** ${draft.subject}\n`);
        lines.push(`${fence}text`);
        lines.push(draft.body);
        lines.push(fence);
        lines.push(``);
      }
    }
  }

  if (report.cleanControlNotes && report.cleanControlNotes.length > 0) {
    lines.push(`## Balanced / Standard Clauses Noted`);
    for (const note of report.cleanControlNotes) lines.push(`- ${note}`);
    lines.push(``);
  }

  if (report.promptInjectionDetected || (report.documentIntegrityNotes && report.documentIntegrityNotes.length > 0)) {
    lines.push(`## Document Security Notes`);
    for (const note of report.promptInjectionNotes) lines.push(`- ${note}`);
    for (const note of report.documentIntegrityNotes ?? []) lines.push(`- ${note}`);
    lines.push(``);
  }

  return lines.join("\n");
}
