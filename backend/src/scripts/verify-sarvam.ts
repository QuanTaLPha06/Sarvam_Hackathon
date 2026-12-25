import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getConfig } from "../config/env.js";
import { SarvamService, normalizeDocAiResults } from "../services/sarvam-service.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  const cfg = getConfig();
  const sarvam = new SarvamService({
    apiKey: cfg.SARVAM_API_KEY,
    baseUrl: cfg.SARVAM_BASE_URL,
    timeoutMs: cfg.SARVAM_TIMEOUT_MS,
    maxRetries: cfg.SARVAM_MAX_RETRIES,
  });

  const samplePdfPath = path.resolve(__dirname, "../../../samples/synthetic-rental-agreement.pdf");
  const outDir = path.resolve(__dirname, "../../data");
  fs.mkdirSync(outDir, { recursive: true });

  console.log("=== 1. Verify Chat Completions (sarvam-105b on /v2/chat/completions) ===");
  try {
    const chat = await sarvam.chatCompletion({
      model: "sarvam-105b",
      messages: [
        { role: "user", content: "Reply with the exact words: PAPERLESS_READY" },
      ],
      reasoning_effort: "low",
      max_tokens: 400,
    });
    console.log("OK:", { model: chat.model, content: chat.content.slice(0, 120), usage: chat.usage });
  } catch (err) {
    console.error("CHAT FAIL:", err instanceof Error ? err.message : err);
  }

  console.log("\n=== 2. Verify Translate (sarvam-translate:v1) ===");
  try {
    const tr = await sarvam.translate({
      input: "The landlord may retain the entire security deposit without specifying deductions.",
      sourceLanguageCode: "en-IN",
      targetLanguageCode: "hi-IN",
      model: "sarvam-translate:v1",
    });
    console.log("OK:", { translatedText: tr.translatedText });
  } catch (err) {
    console.error("TRANSLATE FAIL:", err instanceof Error ? err.message : err);
  }

  console.log("\n=== 3. Verify TTS (bulbul:v4-flash) -> STT (saaras:v4) roundtrip ===");
  try {
    const tts = await sarvam.textToSpeech({
      text: "Namaste! Aapka rental agreement analyze ho gaya hai.",
      languageCode: "hi-IN",
      model: "bulbul:v4-flash",
      outputAudioCodec: "wav",
    });
    console.log("TTS OK:", { chunks: tts.audios.length, firstChunkBytes: tts.audios[0]?.length ?? 0 });

    if (tts.audios[0]) {
      const wavBuf = Buffer.from(tts.audios[0], "base64");
      const stt = await sarvam.speechToText({
        buffer: wavBuf,
        filename: "roundtrip.wav",
        mimeType: "audio/wav",
        languageCode: "hi-IN",
        mode: "codemix",
        model: "saaras:v4",
      });
      console.log("STT OK:", { transcript: stt.transcript, languageCode: stt.languageCode });
    }
  } catch (err) {
    console.error("SPEECH FAIL:", err instanceof Error ? err.message : err);
  }

  console.log("\n=== 4. Verify Document AI Parse (/doc-ai/v1/job/parse) on synthetic PDF ===");
  try {
    const pdfBuf = fs.readFileSync(samplePdfPath);
    const submit = await sarvam.submitParseJob({
      buffer: pdfBuf,
      filename: "synthetic-rental-agreement.pdf",
      mimeType: "application/pdf",
      language: "en-IN",
      outputFormat: "md",
    });
    console.log("Submitted:", submit);

    let terminal = false;
    for (let i = 1; i <= 40; i++) {
      await sleep(2500);
      const status = await sarvam.getDocAiStatus(submit.job_id);
      console.log(`Poll ${i}:`, JSON.stringify(status));
      const s = String(status.status ?? "").toLowerCase();
      if (["completed", "partially_completed", "failed", "rejected"].includes(s)) {
        terminal = true;
        if (s === "failed" || s === "rejected") {
          throw new Error(`Parse job ended with ${s}`);
        }
        break;
      }
    }
    if (!terminal) throw new Error("Timed out polling Document AI job.");

    const rawResults = await sarvam.getDocAiResults(submit.job_id);
    const rawOutPath = path.join(outDir, "verify-docai-raw.json");
    fs.writeFileSync(rawOutPath, JSON.stringify(rawResults, null, 2), "utf8");

    const topKeys =
      rawResults && typeof rawResults === "object" ? Object.keys(rawResults as object) : [];
    const normalized = normalizeDocAiResults(rawResults, {
      jobId: submit.job_id,
      language: "en-IN",
      outputFormat: "md",
    });
    const normOutPath = path.join(outDir, "verify-docai-normalized.json");
    fs.writeFileSync(normOutPath, JSON.stringify(normalized, null, 2), "utf8");

    console.log("DOC AI OK:", {
      jobId: submit.job_id,
      topKeys,
      normalizedPageCount: normalized.pageCount,
      blockCounts: normalized.pages.map((p) => ({ page: p.pageNumber, blocks: p.blocks.length, chars: p.markdown.length })),
      rawSavedTo: rawOutPath,
      normalizedSavedTo: normOutPath,
    });
  } catch (err) {
    console.error("DOC AI FAIL:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  }
}

void main();
