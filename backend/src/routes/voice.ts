import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getLanguageOrDefault } from "../config/languages.js";
import type { SarvamService } from "../services/sarvam-service.js";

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

export async function voiceRoutes(
  app: FastifyInstance,
  opts: { sarvam: SarvamService }
): Promise<void> {
  const { sarvam } = opts;

  // Speech-to-Text via Saaras v4 (supports short clips up to 30s REST, code-mix Hinglish, 10+ Indian languages)
  app.post("/api/voice/transcribe", async (req, reply) => {
    const file = await req.file();
    if (!file) {
      return reply.code(400).send({ error: "No audio file uploaded. Use field 'file'." });
    }
    const buffer = await file.toBuffer();
    if (buffer.length === 0) {
      return reply.code(400).send({ error: "Audio file is empty." });
    }
    const mimeType = file.mimetype && ALLOWED_AUDIO_MIME.has(file.mimetype.toLowerCase())
      ? file.mimetype.toLowerCase()
      : "audio/wav";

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

  // Text-to-Speech via Bulbul v4 Flash
  app.post("/api/voice/speak", async (req, reply) => {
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
