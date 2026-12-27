import type { BoundingBox, ParsedBlock, ParsedDocument, ParsedPage } from "../types/document.js";

export interface SarvamServiceConfig {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
  maxRetries: number;
}

export class SarvamApiError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly retryable: boolean;

  constructor(message: string, statusCode: number, code = "SARVAM_API_ERROR", retryable = false) {
    super(message);
    this.name = "SarvamApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = retryable;
  }
}

export interface DocAiSubmitResponse {
  job_id: string;
  status?: string;
  [key: string]: unknown;
}

export interface DocAiStatusResponse {
  job_id?: string;
  status: string;
  error?: string;
  message?: string;
  progress?: number;
  [key: string]: unknown;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatCompletionOptions {
  model?: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  reasoning_effort?: "none" | "low" | "medium" | "high" | "max";
  response_format?: { type: "json_object" } | { type: "text" };
}

export interface PrismQuestionNoul {
  type: "noul";
  instructions: string;
}

export interface PrismQuestionScore {
  type: "score";
  instructions: string;
  criteria: string[];
}

export interface PrismQuestionChoice {
  type: "choice";
  instructions: string;
  criteria: Record<string, string>;
}

export type PrismQuestion = PrismQuestionNoul | PrismQuestionScore | PrismQuestionChoice;

export interface PrismEvaluateResult {
  model: string;
  answers: Record<string, unknown>;
  usage?: Record<string, number>;
}

export interface DictateResult {
  text: string;
  transcript: string;
  languageCode?: string;
  model: string;
  durationSec?: number;
  requestId?: string;
}

export interface ChatCompletionResult {
  id?: string;
  model: string;
  content: string;
  usage?: Record<string, number>;
}

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseBBox(raw: unknown): BoundingBox | undefined {
  if (Array.isArray(raw) && raw.length === 4 && raw.every((v) => typeof v === "number")) {
    return { x1: raw[0], y1: raw[1], x2: raw[2], y2: raw[3] };
  }
  const obj = asRecord(raw);
  if (!obj) return undefined;
  const x1 = Number(obj.x1 ?? obj.left ?? obj.x_min);
  const y1 = Number(obj.y1 ?? obj.top ?? obj.y_min);
  const x2 = Number(obj.x2 ?? obj.right ?? obj.x_max);
  const y2 = Number(obj.y2 ?? obj.bottom ?? obj.y_max);
  if ([x1, y1, x2, y2].every((n) => Number.isFinite(n))) {
    return { x1, y1, x2, y2 };
  }
  if (
    typeof obj.x === "number" &&
    typeof obj.y === "number" &&
    typeof obj.width === "number" &&
    typeof obj.height === "number"
  ) {
    return { x1: obj.x, y1: obj.y, x2: obj.x + obj.width, y2: obj.y + obj.height };
  }
  return undefined;
}

export function normalizeDocAiResults(
  rawPayload: unknown,
  meta: { jobId: string; language: string; outputFormat: "md" | "html" | "json" }
): ParsedDocument {
  const root = asRecord(rawPayload) ?? {};
  const pagesOut: ParsedPage[] = [];

  // Handle common Sarvam Document AI response containers:
  // { results: [{ pages: [...] }] }, { documents: [{ pages: [...] }] }, { pages: [...] }, or { data: ... }
  const dataObj = asRecord(root.data) ?? root;
  const rawPages: unknown[] = [];

  if (Array.isArray(dataObj.pages)) {
    rawPages.push(...dataObj.pages);
  } else if (Array.isArray(dataObj.documents)) {
    for (const doc of dataObj.documents) {
      const docRec = asRecord(doc);
      if (docRec && Array.isArray(docRec.pages)) {
        rawPages.push(...docRec.pages);
      }
    }
  } else if (Array.isArray(dataObj.results)) {
    for (const item of dataObj.results) {
      const itemRec = asRecord(item);
      if (itemRec && Array.isArray(itemRec.pages)) {
        rawPages.push(...itemRec.pages);
      } else if (itemRec && (itemRec.blocks || itemRec.text || itemRec.markdown || itemRec.page_num || itemRec.page_number)) {
        rawPages.push(itemRec);
      }
    }
  } else if (Array.isArray(root.blocks)) {
    rawPages.push({ page_number: 1, blocks: root.blocks });
  }

  rawPages.forEach((rawPage, pIdx) => {
    const pageRec = asRecord(rawPage);
    if (!pageRec) return;
    const pageNumber = Number(
      pageRec.page_num ?? pageRec.page_number ?? pageRec.page ?? pIdx + 1
    );
    const safePageNum = Number.isInteger(pageNumber) && pageNumber > 0 ? pageNumber : pIdx + 1;
    const rawBlocks = Array.isArray(pageRec.blocks)
      ? pageRec.blocks
      : Array.isArray(pageRec.elements)
        ? pageRec.elements
        : Array.isArray(pageRec.layout)
          ? pageRec.layout
          : [];

    const blocks: ParsedBlock[] = [];
    rawBlocks.forEach((rawBlock, bIdx) => {
      const bRec = asRecord(rawBlock);
      if (!bRec) return;
      const text = String(bRec.text ?? bRec.content ?? bRec.markdown ?? bRec.html ?? "").trim();
      if (!text) return;
      const blockId = String(bRec.block_id ?? bRec.id ?? `p${safePageNum}-b${bIdx + 1}`);
      const order = Number(bRec.reading_order ?? bRec.order ?? bIdx);
      const confidence =
        typeof bRec.confidence === "number" && bRec.confidence >= 0 && bRec.confidence <= 1
          ? bRec.confidence
          : undefined;
      blocks.push({
        blockId,
        pageNumber: safePageNum,
        order: Number.isInteger(order) && order >= 0 ? order : bIdx,
        type: String(bRec.layout_tag ?? bRec.tag ?? bRec.type ?? bRec.label ?? "text"),
        text,
        bbox: parseBBox(bRec.coordinates ?? bRec.bbox ?? bRec.bounding_box),
        bboxNorm: parseBBox(bRec.bbox_norm),
        confidence,
      });
    });

    blocks.sort((a, b) => a.order - b.order);

    const directPageText = String(pageRec.markdown ?? pageRec.text ?? pageRec.content ?? "").trim();
    const markdown = directPageText || blocks.map((b) => b.text).join("\n\n");

    if (blocks.length === 0 && markdown) {
      blocks.push({
        blockId: `p${safePageNum}-b1`,
        pageNumber: safePageNum,
        order: 0,
        type: "page_text",
        text: markdown,
      });
    }

    pagesOut.push({
      pageNumber: safePageNum,
      width:
        typeof pageRec.image_width === "number"
          ? pageRec.image_width
          : typeof pageRec.width === "number"
            ? pageRec.width
            : undefined,
      height:
        typeof pageRec.image_height === "number"
          ? pageRec.image_height
          : typeof pageRec.height === "number"
            ? pageRec.height
            : undefined,
      markdown,
      blocks,
    });
  });

  // Fallback if API returned only top-level markdown/text without page arrays
  if (pagesOut.length === 0) {
    const fallbackText = String(
      dataObj.markdown ?? dataObj.text ?? dataObj.content ?? root.markdown ?? root.text ?? ""
    ).trim();
    if (fallbackText) {
      pagesOut.push({
        pageNumber: 1,
        markdown: fallbackText,
        blocks: [
          {
            blockId: "p1-b1",
            pageNumber: 1,
            order: 0,
            type: "document_text",
            text: fallbackText,
          },
        ],
      });
    }
  }

  pagesOut.sort((a, b) => a.pageNumber - b.pageNumber);
  const fullText = pagesOut.map((p) => `--- Page ${p.pageNumber} ---\n${p.markdown}`).join("\n\n");

  return {
    provider: "sarvam-doc-ai",
    jobId: meta.jobId,
    language: meta.language,
    outputFormat: meta.outputFormat,
    pageCount: pagesOut.length,
    pages: pagesOut,
    fullText,
    parsedAt: new Date().toISOString(),
  };
}

export class SarvamService {
  private readonly baseUrl: string;

  constructor(private readonly cfg: SarvamServiceConfig) {
    this.baseUrl = cfg.baseUrl.replace(/\/+$/, "");
  }

  private redact(text: string): string {
    if (!this.cfg.apiKey) return text;
    return text.split(this.cfg.apiKey).join("[REDACTED]");
  }

  private async requestJson<T>(
    endpoint: string,
    init: RequestInit,
    retries = this.cfg.maxRetries
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs);

      try {
        const headers = new Headers(init.headers);
        headers.set("api-subscription-key", this.cfg.apiKey);

        const res = await fetch(url, {
          ...init,
          headers,
          signal: controller.signal,
        });

        const rawText = await res.text();
        clearTimeout(timer);

        if (!res.ok) {
          const safeDetail = this.redact(rawText).slice(0, 500);
          const retryable = RETRYABLE_STATUSES.has(res.status);
          let code = `HTTP_${res.status}`;
          try {
            const parsed = JSON.parse(rawText) as Record<string, unknown>;
            const errObj = asRecord(parsed.error);
            if (typeof errObj?.code === "string") code = errObj.code;
            else if (typeof parsed.code === "string") code = parsed.code;
          } catch {
            // Non-JSON error body
          }
          const err = new SarvamApiError(
            `Sarvam API ${endpoint} failed (${res.status}): ${safeDetail}`,
            res.status,
            code,
            retryable
          );
          if (retryable && attempt < retries) {
            await sleep(500 * 2 ** attempt);
            lastError = err;
            continue;
          }
          throw err;
        }

        if (!rawText) return {} as T;
        try {
          return JSON.parse(rawText) as T;
        } catch {
          throw new SarvamApiError(
            `Sarvam API ${endpoint} returned invalid JSON (status ${res.status}).`,
            502,
            "INVALID_JSON_RESPONSE",
            false
          );
        }
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof SarvamApiError) {
          throw err;
        }
        const isAbort = err instanceof Error && err.name === "AbortError";
        const message = isAbort
          ? `Sarvam API ${endpoint} timed out after ${this.cfg.timeoutMs}ms`
          : `Sarvam API ${endpoint} network error: ${this.redact(err instanceof Error ? err.message : String(err))}`;
        const wrapped = new SarvamApiError(message, isAbort ? 504 : 502, isAbort ? "TIMEOUT" : "NETWORK_ERROR", true);
        if (attempt < retries) {
          await sleep(500 * 2 ** attempt);
          lastError = wrapped;
          continue;
        }
        throw wrapped;
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new SarvamApiError(`Sarvam API ${endpoint} failed`, 502);
  }

  async submitParseJob(params: {
    buffer: Buffer;
    filename: string;
    mimeType: string;
    language?: string;
    outputFormat?: "md" | "html" | "json";
  }): Promise<DocAiSubmitResponse> {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(params.buffer)], { type: params.mimeType });
    form.append("file", blob, params.filename);
    form.append("language", params.language ?? "en-IN");
    form.append("output_format", params.outputFormat ?? "md");

    const res = await this.requestJson<DocAiSubmitResponse>("/doc-ai/v1/job/parse", {
      method: "POST",
      body: form,
    });
    if (!res.job_id || typeof res.job_id !== "string") {
      throw new SarvamApiError(
        "Sarvam Document AI did not return a job_id.",
        502,
        "MISSING_JOB_ID",
        false
      );
    }
    return res;
  }

  async getDocAiStatus(jobId: string): Promise<DocAiStatusResponse> {
    return this.requestJson<DocAiStatusResponse>(
      `/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
      { method: "GET" }
    );
  }

  async getDocAiResults(jobId: string): Promise<unknown> {
    return this.requestJson<unknown>(
      `/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
      { method: "GET" }
    );
  }

  async getDocAiDownloadUrl(jobId: string): Promise<unknown> {
    return this.requestJson<unknown>(
      `/doc-ai/v1/job/${encodeURIComponent(jobId)}/download-url`,
      { method: "GET" }
    );
  }

  async chatCompletion(options: ChatCompletionOptions): Promise<ChatCompletionResult> {
    const model = options.model ?? "sarvam-105b";
    const body: Record<string, unknown> = {
      model,
      messages: options.messages,
    };
    if (options.temperature !== undefined) body.temperature = options.temperature;
    if (options.max_tokens !== undefined) body.max_tokens = options.max_tokens;
    if (options.reasoning_effort !== undefined) body.reasoning_effort = options.reasoning_effort;
    if (options.response_format !== undefined) body.response_format = options.response_format;

    const res = await this.requestJson<Record<string, unknown>>("/v2/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    const choices = Array.isArray(res.choices) ? res.choices : [];
    const first = asRecord(choices[0]);
    const msg = asRecord(first?.message);
    const content = typeof msg?.content === "string" ? msg.content : "";

    return {
      id: typeof res.id === "string" ? res.id : undefined,
      model: typeof res.model === "string" ? res.model : model,
      content,
      usage: asRecord(res.usage) as Record<string, number> | undefined,
    };
  }

  async translate(params: {
    input: string;
    sourceLanguageCode: string;
    targetLanguageCode: string;
    model?: "sarvam-translate:v1" | "mayura:v1";
    mode?: "formal" | "modern-colloquial" | "classic-colloquial" | "code-mixed";
  }): Promise<{ translatedText: string; requestId?: string }> {
    const model = params.model ?? "sarvam-translate:v1";
    const body: Record<string, unknown> = {
      input: params.input,
      source_language_code: params.sourceLanguageCode,
      target_language_code: params.targetLanguageCode,
      model,
    };
    body.mode = model === "sarvam-translate:v1" ? "formal" : params.mode ?? "formal";

    const res = await this.requestJson<Record<string, unknown>>("/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return {
      translatedText: String(res.translated_text ?? ""),
      requestId: typeof res.request_id === "string" ? res.request_id : undefined,
    };
  }

  async textToSpeech(params: {
    text: string;
    languageCode: string;
    model?: "bulbul:v4-flash" | "bulbul:v3";
    speaker?: string;
    outputAudioCodec?: "wav" | "mp3";
    speechSampleRate?: number;
  }): Promise<{ audios: string[]; requestId?: string }> {
    const model = params.model ?? "bulbul:v4-flash";
    const res = await this.requestJson<Record<string, unknown>>("/text-to-speech", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: params.text,
        language_code: params.languageCode,
        model,
        speaker: params.speaker ?? (model === "bulbul:v4-flash" ? "simran_en_customer" : "shubh"),
        output_audio_codec: params.outputAudioCodec ?? "wav",
        speech_sample_rate: params.speechSampleRate ?? 24000,
        enable_preprocessing: true,
      }),
    });
    const audios = Array.isArray(res.audios) ? res.audios.map(String) : [];
    return {
      audios,
      requestId: typeof res.request_id === "string" ? res.request_id : undefined,
    };
  }

  async speechToText(params: {
    buffer: Buffer;
    filename: string;
    mimeType: string;
    languageCode?: string;
    mode?: "transcribe" | "translate" | "verbatim" | "translit" | "codemix";
    model?: "saaras:v4";
  }): Promise<{ transcript: string; languageCode?: string; requestId?: string }> {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(params.buffer)], { type: params.mimeType }), params.filename);
    form.append("model", params.model ?? "saaras:v4");
    form.append("mode", params.mode ?? "transcribe");
    if (params.languageCode) form.append("language_code", params.languageCode);

    const res = await this.requestJson<Record<string, unknown>>("/speech-to-text", {
      method: "POST",
      body: form,
    });
    return {
      transcript: String(res.transcript ?? ""),
      languageCode: typeof res.language_code === "string" ? res.language_code : undefined,
      requestId: typeof res.request_id === "string" ? res.request_id : undefined,
    };
  }

  /**
   * Sarvam Prism (System-1 Decision Model API) — calibrated probabilities without free-form text generation.
   */
  async prismEvaluate(params: {
    state: string;
    questions: Record<string, PrismQuestion>;
    model?: "sarvam-prism";
  }): Promise<PrismEvaluateResult> {
    const res = await this.requestJson<Record<string, unknown>>("/v2/systemone", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: params.model ?? "sarvam-prism",
        state: params.state,
        questions: params.questions,
      }),
    });
    return {
      model: typeof res.model === "string" ? res.model : "sarvam-prism",
      answers: asRecord(res.answers) ?? {},
      usage: asRecord(res.usage) as Record<string, number> | undefined,
    };
  }

  /**
   * Sarvam Dictate — converts short voice memos (<=30s, <=10MB) into clean formatted text.
   */
  async dictate(params: {
    buffer: Buffer;
    filename: string;
    mimeType: string;
    languageCode?: string;
    vocabulary?: string[];
  }): Promise<DictateResult> {
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(params.buffer)], { type: params.mimeType }),
      params.filename
    );
    if (params.languageCode) form.append("language_code", params.languageCode);
    if (params.vocabulary && params.vocabulary.length > 0) {
      form.append("vocabulary", JSON.stringify(params.vocabulary.slice(0, 1000)));
    }
    const res = await this.requestJson<Record<string, unknown>>("/v2/dictate", {
      method: "POST",
      body: form,
    });
    const usage = asRecord(res.usage);
    return {
      text: String(res.text ?? res.transcript ?? "").trim(),
      transcript: String(res.transcript ?? res.text ?? "").trim(),
      languageCode: typeof res.language_code === "string" ? res.language_code : undefined,
      model: typeof res.model === "string" ? res.model : "dictate-v1",
      durationSec: typeof usage?.audio_duration_s === "number" ? usage.audio_duration_s : undefined,
      requestId: typeof res.request_id === "string" ? res.request_id : undefined,
    };
  }

  /**
   * Sarvam Content Studio — Dubbing API (POST /dubbing/jobs).
   * Asynchronous voice-cloned dubbing into Indian languages with optional SRT captions.
   */
  async createDubbingJob(params: {
    jobName: string;
    srcLang: string;
    targetLangs: string[];
    exportOptions?: Array<"video" | "audio" | "audio_vocals" | "srt" | "vtt">;
    voiceCloning?: boolean;
    numSpeakers?: number;
    register?: "modern-colloquial" | "formal" | "classic-colloquial" | "auto";
  }): Promise<{ jobId: string; uploadUrl: string }> {
    const res = await this.requestJson<Record<string, unknown>>("/dubbing/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        job_name: params.jobName,
        src_lang: params.srcLang,
        target_langs: params.targetLangs,
        export_options: params.exportOptions ?? ["audio", "srt"],
        voice_cloning: params.voiceCloning ?? true,
        num_speakers: params.numSpeakers ?? 1,
        register: params.register ?? "modern-colloquial",
        editor_flow: false,
      }),
    });
    const data = asRecord(res.data) ?? res;
    const jobId = String(data.job_id ?? data.id ?? "").trim();
    const uploadUrl = String(data.upload_url ?? data.input_upload_url ?? "").trim();
    if (!jobId || !uploadUrl) {
      throw new SarvamApiError(
        "Sarvam Dubbing API did not return job_id and upload_url.",
        502,
        "MISSING_DUBBING_JOB",
        false
      );
    }
    return { jobId, uploadUrl };
  }

  async uploadDubbingMedia(uploadUrl: string, buffer: Buffer): Promise<void> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.cfg.timeoutMs);
    try {
      const res = await fetch(uploadUrl, {
        method: "PUT",
        body: new Uint8Array(buffer),
        signal: controller.signal,
      });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new SarvamApiError(
          `Dubbing media upload failed (${res.status}): ${this.redact(text).slice(0, 300)}`,
          res.status,
          "DUBBING_UPLOAD_FAILED",
          false
        );
      }
    } finally {
      clearTimeout(timer);
    }
  }

  async startDubbingJob(jobId: string): Promise<void> {
    await this.requestJson<Record<string, unknown>>(
      `/dubbing/jobs/${encodeURIComponent(jobId)}/start`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }
    );
  }

  async getDubbingLiveStatus(jobId: string): Promise<{
    jobId: string;
    status: string;
    progress: number;
    stepLabel: string;
    errorMessage: string | null;
  }> {
    const res = await this.requestJson<Record<string, unknown>>(
      `/dubbing/jobs/${encodeURIComponent(jobId)}/live-status`,
      { method: "GET" }
    );
    const data = asRecord(res.data) ?? res;
    return {
      jobId: String(data.job_id ?? jobId),
      status: String(data.status ?? "unknown").toLowerCase(),
      progress: typeof data.progress === "number" ? data.progress : 0,
      stepLabel: String(data.current_step_label ?? data.current_step ?? "Processing"),
      errorMessage: typeof data.error_message === "string" ? data.error_message : null,
    };
  }

  async getDubbingExportStatus(jobId: string): Promise<
    Array<{
      id: string;
      exportType: string;
      targetLanguage: string;
      status: string;
      downloadUrl: string | null;
    }>
  > {
    const res = await this.requestJson<Record<string, unknown>>(
      `/dubbing/jobs/${encodeURIComponent(jobId)}/export-status`,
      { method: "GET" }
    );
    const data = asRecord(res.data) ?? res;
    const rawExports = Array.isArray(data.exports) ? data.exports : [];
    return rawExports
      .map((entry) => asRecord(entry))
      .filter((e): e is Record<string, unknown> => e !== null)
      .map((e) => ({
        id: String(e.id ?? ""),
        exportType: String(e.export_type ?? ""),
        targetLanguage: String(e.target_language ?? ""),
        status: String(e.status ?? "pending").toLowerCase(),
        downloadUrl: typeof e.download_url === "string" ? e.download_url : null,
      }));
  }
}
