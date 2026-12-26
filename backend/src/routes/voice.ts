import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getLanguageOrDefault } from "../config/languages.js";
import { resolveRequestSession } from "../services/auth-service.js";
import type { SarvamService } from "../services/sarvam-service.js";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB limit matching Saaras/Dictate REST spec

const SpeakBodySchema = z.object({
  text: z.string().min(1).max(2500),
  languageCode: z.string().default("en-IN"),
  speaker: z.string().max(64).optional(),
  outputAudioCodec: z.enum(["wav", "mp3"]).default("mp3"),
});

const ALLOWED_AUDIO_MIME = new Set([
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/m4a",
  "audio/flac",
  "audio/aac",
]);

export function detectAudioMimeFromBytes(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  // WAV: RIFF....WAVE
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WAVE"
  ) {
    return "audio/wav";
  }
  // WebM / Matroska EBML
  if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return "audio/webm";
  }
  // OGG
  if (buffer.subarray(0, 4).toString("ascii") === "OggS") {
    return "audio/ogg";
  }
  // FLAC
  if (buffer.subarray(0, 4).toString("ascii") === "fLaC") {
    return "audio/flac";
  }
  // MP3 (ID3 tag or MPEG frame sync)
  if (
    buffer.subarray(0, 3).toString("ascii") === "ID3" ||
    (buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
  ) {
    return "audio/mpeg";
  }
  // MP4 / M4A (ftyp at offset 4)
  if (buffer.subarray(4, 8).toString("ascii") === "ftyp") {
    return "audio/mp4";
  }
  return null;
}

export async function voiceRoutes(
  app: FastifyInstance,
  opts: { sarvam: SarvamService }
): Promise<void> {
  const { sarvam } = opts;

  // Speech-to-Text via Saaras v4 (supports short clips up to 30s REST, code-mix Hinglish, 10+ Indian languages)
  app.post("/api/voice/transcribe", async (req, reply) => {
    const sessionId = await resolveRequestSession(req, reply);
    if (!sessionId) return;

    const file = await req.file();
    if (!file) {
      return reply.code(400).send({ error: "No audio file uploaded. Use field 'file'." });
    }
    const buffer = await file.toBuffer();
    if (buffer.length === 0) {
      return reply.code(400).send({ error: "Audio file is empty." });
    }
    if (buffer.length > MAX_AUDIO_BYTES) {
      return reply.code(413).send({ error: "Audio file exceeds the 10 MB REST limit." });
    }

    const detectedMime = detectAudioMimeFromBytes(buffer);
    const declaredMime = file.mimetype?.toLowerCase().split(";")[0].trim() ?? "";
    if (!detectedMime && !ALLOWED_AUDIO_MIME.has(declaredMime)) {
      return reply.code(415).send({
        error: "Unsupported audio format. Upload WAV, MP3, WebM, OGG, M4A, or FLAC audio.",
      });
    }
    const mimeType = detectedMime ?? declaredMime;

    const fields = file.fields as Record<string, { value?: unknown } | undefined>;
    const rawLang = String(fields?.languageCode?.value ?? "").trim();
    const rawMode = String(fields?.mode?.value ?? "codemix").trim();
    const mode = ["transcribe", "translate", "verbatim", "translit", "codemix"].includes(rawMode)
      ? (rawMode as "transcribe" | "translate" | "verbatim" | "translit" | "codemix")
      : "codemix";

    const stt = await sarvam.speechToText({
      buffer,
      filename: file.filename || "voice-input.wav",
      mimeType,
      languageCode: rawLang || undefined,
      mode,
      model: "saaras:v4",
    });

    return {
      transcript: stt.transcript,
      languageCode: stt.languageCode ?? (rawLang || "unknown"),
      mode,
      model: "saaras:v4",
    };
  });

  // Clean voice dictation via Sarvam Dictate (/v2/dictate)
  app.post("/api/voice/dictate", async (req, reply) => {
    const sessionId = await resolveRequestSession(req, reply);
    if (!sessionId) return;

    const file = await req.file();
    if (!file) {
      return reply.code(400).send({ error: "No audio file uploaded. Use field 'file'." });
    }
    const buffer = await file.toBuffer();
    if (buffer.length === 0) {
      return reply.code(400).send({ error: "Audio file is empty." });
    }
    if (buffer.length > MAX_AUDIO_BYTES) {
      return reply.code(413).send({ error: "Audio file exceeds the 10 MB Dictate limit." });
    }
    const detectedMime = detectAudioMimeFromBytes(buffer);
    const declaredMime = file.mimetype?.toLowerCase().split(";")[0].trim() ?? "";
    if (!detectedMime && !ALLOWED_AUDIO_MIME.has(declaredMime)) {
      return reply.code(415).send({
        error: "Unsupported audio format. Upload WAV, MP3, WebM, OGG, M4A, or FLAC audio.",
      });
    }
    const fields = file.fields as Record<string, { value?: unknown } | undefined>;
    const rawLang = String(fields?.languageCode?.value ?? "").trim();

    const dictated = await sarvam.dictate({
      buffer,
      filename: file.filename || "dictation.wav",
      mimeType: detectedMime ?? declaredMime,
      languageCode: rawLang || undefined,
    });

    return {
      text: dictated.text,
      transcript: dictated.transcript,
      languageCode: dictated.languageCode ?? (rawLang || "unknown"),
      durationSec: dictated.durationSec,
      model: dictated.model,
    };
  });

  // Text-to-Speech via Bulbul v4 Flash
  app.post("/api/voice/speak", async (req, reply) => {
    const sessionId = await resolveRequestSession(req, reply);
    if (!sessionId) return;

    const body = SpeakBodySchema.safeParse(req.body);
    if (!body.success) {
      return reply.code(400).send({
        error: "Invalid speech payload (max 2,500 chars).",
        details: body.error.issues,
      });
    }

    const lang = getLanguageOrDefault(body.data.languageCode);
    const tts = await sarvam.textToSpeech({
      text: body.data.text,
      languageCode: lang.code,
      model: "bulbul:v4-flash",
      speaker: body.data.speaker ?? lang.ttsSpeakerV4,
      outputAudioCodec: body.data.outputAudioCodec,
    });

    return {
      audioBase64: tts.audios[0] ?? "",
      mimeType: body.data.outputAudioCodec === "wav" ? "audio/wav" : "audio/mpeg",
      languageCode: lang.code,
      speaker: body.data.speaker ?? lang.ttsSpeakerV4,
      model: "bulbul:v4-flash",
    };
  });
}
