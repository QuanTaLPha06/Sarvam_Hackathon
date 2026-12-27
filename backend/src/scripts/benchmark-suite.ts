import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getConfig } from "../config/env.js";
import { AgentOrchestrator } from "../services/agent-orchestrator.js";
import { SarvamService, normalizeDocAiResults } from "../services/sarvam-service.js";
import { LocalStorageService } from "../services/storage-service.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAMPLES_DIR = path.resolve(__dirname, "../../../samples");

interface SuiteItem {
  id: string;
  file: string;
  expected_category: string;
  is_low_risk_control: boolean;
  max_expected_high_findings?: number;
  planted_terms?: string[];
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function parsePdfLive(sarvam: SarvamService, filePath: string, filename: string) {
  const buf = fs.readFileSync(filePath);
  const submit = await sarvam.submitParseJob({
    buffer: buf,
    filename,
    mimeType: "application/pdf",
    language: "en-IN",
    outputFormat: "md",
  });
  for (let i = 0; i < 40; i++) {
    await sleep(2000);
    const st = await sarvam.getDocAiStatus(submit.job_id);
    const s = String(st.status ?? "").toLowerCase();
    if (s === "completed" || s === "partially_completed") {
      const raw = await sarvam.getDocAiResults(submit.job_id);
      return normalizeDocAiResults(raw, {
        jobId: submit.job_id,
        language: "en-IN",
        outputFormat: "md",
      });
    }
    if (s === "failed" || s === "rejected") {
      throw new Error(`Document AI ${filename} ended with status: ${s}`);
    }
  }
  throw new Error(`Timed out waiting for Document AI on ${filename}`);
}

async function main() {
  const cfg = getConfig();
  const storage = new LocalStorageService(cfg.PAPERLESS_DATA_DIR);
  const sarvam = new SarvamService({
    apiKey: cfg.SARVAM_API_KEY,
    baseUrl: cfg.SARVAM_BASE_URL,
    timeoutMs: 90000,
    maxRetries: cfg.SARVAM_MAX_RETRIES,
  });
  const orchestrator = new AgentOrchestrator(storage, sarvam);

  const suite = JSON.parse(
    fs.readFileSync(path.join(SAMPLES_DIR, "suite-known-answers.json"), "utf8")
  ) as { documents: SuiteItem[] };

  // Include risky rental agreement alongside the 4 suite PDFs for a complete 5-document matrix
  const allItems: SuiteItem[] = [
    {
      id: "rental",
      file: "synthetic-rental-agreement.pdf",
      expected_category: "rental",
      is_low_risk_control: false,
      planted_terms: ["4.1", "4.2", "5.2", "6.2", "7.1", "9.1", "10.3", "11.1", "11.2", "12.1"],
    },
    ...suite.documents,
  ];

  const results = [];
  for (const item of allItems) {
    console.log(`\n=== [${item.id}] ${item.file} ===`);
    const t0 = Date.now();
    const parsed = await parsePdfLive(sarvam, path.join(SAMPLES_DIR, item.file), item.file);
    const docId = `doc_suite_${item.id.replace(/[^a-z0-9]/gi, "")}`;
    const report = await orchestrator.runAnalysis({
      documentId: docId,
      parsed,
      categoryHint: "auto",
      languageHint: "en-IN",
    });

    const elapsedSec = Number(((Date.now() - t0) / 1000).toFixed(1));
    const catOk = report.classification?.category === item.expected_category;
    const groundedRatio = `${report.riskSummary.groundedCount}/${report.riskSummary.totalActiveFindings}`;

    let recallStr = "N/A (control)";
    let missedTerms: string[] = [];
    let controlOk: boolean | null = null;
    if (item.is_low_risk_control) {
      controlOk = report.riskSummary.highCount <= (item.max_expected_high_findings ?? 0);
    } else if (item.planted_terms?.length) {
      const blobs = report.findings.map((f) =>
        `${f.clauseId ?? ""} ${f.title} ${f.explanation} ${f.sourceExcerpt} ${f.contradictsClause ?? ""}`.toLowerCase()
      );
      const hits: string[] = [];
      for (const term of item.planted_terms) {
        const re = new RegExp(`(?<![\\d.])${escapeRegExp(term.toLowerCase())}(?![\\d])`);
        if (blobs.some((b) => re.test(b))) hits.push(term);
        else missedTerms.push(term);
      }
      recallStr = `${hits.length}/${item.planted_terms.length} (${Math.round((hits.length / item.planted_terms.length) * 100)}%)`;
    }

    const row = {
      id: item.id,
      expectedCategory: item.expected_category,
      detectedCategory: report.classification?.category,
      categoryMatch: catOk,
      riskLevel: report.riskSummary.overallRiskLevel,
      riskScore: report.riskSummary.riskScore,
      highCount: report.riskSummary.highCount,
      mediumCount: report.riskSummary.mediumCount,
      lowCount: report.riskSummary.lowCount,
      contradictions: report.riskSummary.contradictionCount,
      groundedRatio,
      recall: recallStr,
      missedTerms,
      lowRiskControlPassed: controlOk,
      prismScored: report.prismSummary?.scoredCount ?? 0,
      prismAvgOneSided: report.prismSummary?.avgOneSidedProb ?? 0,
      prismRenegotiate: report.prismSummary?.renegotiateCount ?? 0,
      gemma4Agreed: report.secondOpinionSummary?.agreedCount ?? 0,
      gemma4Partial: report.secondOpinionSummary?.partialCount ?? 0,
      gemma4Contested: report.secondOpinionSummary?.contestedCount ?? 0,
      elapsedSec,
    };
    console.log(JSON.stringify(row));
    results.push(row);
  }

  const outPath = path.join(cfg.PAPERLESS_DATA_DIR, "benchmark-suite-summary.json");
  fs.writeFileSync(outPath, JSON.stringify({ runAt: new Date().toISOString(), results }, null, 2), "utf8");
  console.log(`\n=== FULL 5-DOC SUITE COMPLETE (${outPath}) ===`);
  console.table(
    results.map((r) => ({
      id: r.id,
      cat: `${r.detectedCategory}${r.categoryMatch ? "✓" : "✗"}`,
      score: r.riskScore,
      "H/M/L": `${r.highCount}/${r.mediumCount}/${r.lowCount}`,
      bbox: r.groundedRatio,
      recall: r.recall,
      prism: `${r.prismScored} (${Math.round(r.prismAvgOneSided * 100)}%)`,
      gemma4: `${r.gemma4Agreed}/${r.gemma4Partial}/${r.gemma4Contested}`,
      sec: r.elapsedSec,
    }))
  );
}

void main();
