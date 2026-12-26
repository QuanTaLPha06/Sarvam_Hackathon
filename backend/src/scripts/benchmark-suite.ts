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

  const results = [];
  for (const item of suite.documents) {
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
    let controlOk: boolean | null = null;
    if (item.is_low_risk_control) {
      controlOk = report.riskSummary.highCount <= (item.max_expected_high_findings ?? 0);
    } else if (item.planted_terms?.length) {
      const blobs = report.findings.map((f) =>
        `${f.clauseId ?? ""} ${f.title} ${f.explanation} ${f.sourceExcerpt} ${f.contradictsClause ?? ""}`.toLowerCase()
      );
      const hits = item.planted_terms.filter((term) =>
        blobs.some((b) => b.includes(term.toLowerCase()))
      );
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
      lowRiskControlPassed: controlOk,
      elapsedSec,
    };
    console.log(JSON.stringify(row));
    results.push(row);
  }

  const outPath = path.join(cfg.PAPERLESS_DATA_DIR, "benchmark-suite-summary.json");
  fs.writeFileSync(outPath, JSON.stringify({ runAt: new Date().toISOString(), results }, null, 2), "utf8");
  console.log(`\n=== FULL SUITE COMPLETE (${outPath}) ===`);
  console.table(results);
}

void main();
