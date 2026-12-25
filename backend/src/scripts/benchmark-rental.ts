import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getConfig } from "../config/env.js";
import { AgentOrchestrator } from "../services/agent-orchestrator.js";
import { SarvamService, normalizeDocAiResults } from "../services/sarvam-service.js";
import { LocalStorageService } from "../services/storage-service.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface KnownAnswers {
  planted_findings: Array<{
    id: string;
    page: number;
    clause: string;
    category: string;
    expected_severity: string;
    summary: string;
  }>;
  control_clean_clauses: Array<{
    page: number;
    clause: string;
    summary: string;
  }>;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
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

  const samplePdfPath = path.resolve(__dirname, "../../../samples/synthetic-rental-agreement.pdf");
  const knownAnswersPath = path.resolve(__dirname, "../../../samples/rental-known-answers.json");
  const knownAnswers = JSON.parse(fs.readFileSync(knownAnswersPath, "utf8")) as KnownAnswers;

  // Reuse already-parsed normalized fixture if present from Phase 1; otherwise parse live via Document AI
  let parsed = null;
  const cachedNormPath = path.join(cfg.PAPERLESS_DATA_DIR, "verify-docai-normalized.json");
  if (fs.existsSync(cachedNormPath)) {
    parsed = JSON.parse(fs.readFileSync(cachedNormPath, "utf8"));
    // Re-normalize if bboxNorm wasn't captured yet in an older fixture
    if (!parsed?.pages?.[0]?.blocks?.[0]?.bboxNorm) {
      parsed = null;
    }
  }

  if (!parsed) {
    console.log("Parsing synthetic-rental-agreement.pdf via live Sarvam Document AI...");
    const buf = fs.readFileSync(samplePdfPath);
    const submit = await sarvam.submitParseJob({
      buffer: buf,
      filename: "synthetic-rental-agreement.pdf",
      mimeType: "application/pdf",
      language: "en-IN",
      outputFormat: "md",
    });
    let done = false;
    for (let i = 0; i < 40; i++) {
      await sleep(2500);
      const st = await sarvam.getDocAiStatus(submit.job_id);
      const s = String(st.status ?? "").toLowerCase();
      if (s === "completed" || s === "partially_completed") {
        done = true;
        break;
      }
      if (s === "failed" || s === "rejected") throw new Error(`Doc AI job ${s}`);
    }
    if (!done) throw new Error("Timed out waiting for Document AI.");
    const raw = await sarvam.getDocAiResults(submit.job_id);
    parsed = normalizeDocAiResults(raw, {
      jobId: submit.job_id,
      language: "en-IN",
      outputFormat: "md",
    });
    fs.writeFileSync(cachedNormPath, JSON.stringify(parsed, null, 2), "utf8");
  } else {
    console.log(`Using cached live Sarvam Vision parse (${parsed.jobId}, ${parsed.pageCount} pages).`);
  }

  const docId = "doc_bench_rental_01";
  orchestrator.subscribe(docId, (evt) => {
    console.log(`[${evt.agent}] ${evt.status.toUpperCase()}: ${evt.message}`);
  });

  console.log("\nRunning Master Orchestrator + 4 Specialist Agents on Sarvam 105B...\n");
  const report = await orchestrator.runAnalysis({
    documentId: docId,
    parsed,
    categoryHint: "auto",
    languageHint: "en-IN",
  });

  // Grade against rental-known-answers.json
  const findingsText = report.findings.map((f) => ({
    id: f.id,
    clause: f.clauseId ?? "",
    page: f.pageNumber,
    blob: `${f.clauseId ?? ""} ${f.title} ${f.category} ${f.explanation} ${f.sourceExcerpt} ${f.contradictsClause ?? ""}`.toLowerCase(),
  }));

  const hitDetails = knownAnswers.planted_findings.map((ka) => {
    const clauseNums = ka.clause.match(/\d+\.\d+/g) ?? [];
    const matched = findingsText.find((f) =>
      clauseNums.some((cn) => f.clause.includes(cn) || f.blob.includes(cn))
    );
    return { id: ka.id, clause: ka.clause, hit: Boolean(matched), matchedFindingId: matched?.id ?? null };
  });

  const hits = hitDetails.filter((h) => h.hit).length;
  const controlFlagged = findingsText.filter(
    (f) => f.clause.includes("8.1") || f.blob.includes("8.1") || (f.blob.includes("bescom") && f.blob.includes("actual metered"))
  );

  const summary = {
    totalDurationSec: report.totalDurationMs ? Number((report.totalDurationMs / 1000).toFixed(1)) : null,
    classification: report.classification?.category,
    classificationConfidence: report.classification?.confidence,
    riskSummary: report.riskSummary,
    promptInjectionDetected: report.promptInjectionDetected,
    promptInjectionNotesCount: report.promptInjectionNotes.length,
    plantedRecall: `${hits}/${knownAnswers.planted_findings.length} (${Math.round((hits / knownAnswers.planted_findings.length) * 100)}%)`,
    hitDetails,
    cleanControl8_1FalsePositive: controlFlagged.length > 0,
    groundedRatio: `${report.riskSummary.groundedCount}/${report.riskSummary.totalActiveFindings}`,
    draftChannels: report.actionPlan?.communicationDrafts.map((d) => d.channel) ?? [],
    extractedCounts: {
      parties: report.extracted?.parties.length ?? 0,
      amounts: report.extracted?.keyAmounts.length ?? 0,
      dates: report.extracted?.keyDates.length ?? 0,
      clauses: report.extracted?.clauses.length ?? 0,
      missingItems: report.extracted?.missingStandardItems.length ?? 0,
    },
    agentTimingsMs: report.agentStatuses.map((a) => ({ agent: a.agent, status: a.status, durationMs: a.durationMs })),
  };

  const benchOut = path.join(cfg.PAPERLESS_DATA_DIR, "benchmark-rental-summary.json");
  fs.writeFileSync(benchOut, JSON.stringify({ summary, report }, null, 2), "utf8");
  console.log("\n=== BENCHMARK SUMMARY ===");
  console.log(JSON.stringify(summary, null, 2));
}

void main();
