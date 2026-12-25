import type { z } from "zod";
import type { SarvamService } from "../sarvam-service.js";

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  // Strip ```json ... ``` fences if present
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Model response did not contain a valid JSON object.");
  }
  return candidate.slice(start, end + 1);
}

export async function callAgentJson<T>(params: {
  sarvam: SarvamService;
  agentLabel: string;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  maxTokens?: number;
  temperature?: number;
  reasoningEffort?: "none" | "low" | "medium" | "high" | "max";
}): Promise<T> {
  const baseMessages = [
    { role: "system" as const, content: params.systemPrompt },
    { role: "user" as const, content: params.userPrompt },
  ];

  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const messages =
      attempt === 0
        ? baseMessages
        : [
            ...baseMessages,
            {
              role: "user" as const,
              content: `Your previous output failed JSON/schema validation (${lastErr instanceof Error ? lastErr.message : String(lastErr)}). Return ONLY a single valid JSON object matching the exact required schema — no prose, no markdown outside JSON.`,
            },
          ];

    const res = await params.sarvam.chatCompletion({
      model: "sarvam-105b",
      messages,
      temperature: params.temperature ?? 0.1,
      max_tokens: params.maxTokens ?? 4096,
      reasoning_effort: params.reasoningEffort ?? "none",
      response_format: { type: "json_object" },
    });

    if (!res.content.trim()) {
      const usageInfo = res.usage ? ` usage=${JSON.stringify(res.usage)}` : "";
      lastErr = new Error(`${params.agentLabel} returned empty content.${usageInfo}`);
      continue;
    }

    try {
      const jsonStr = extractJsonObject(res.content);
      const parsedJson = JSON.parse(jsonStr);
      const validated = params.schema.safeParse(parsedJson);
      if (!validated.success) {
        const issues = validated.error.issues
          .slice(0, 8)
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ");
        throw new Error(`Schema mismatch: ${issues}`);
      }
      return validated.data;
    } catch (err) {
      lastErr = err;
    }
  }

  throw new Error(
    `${params.agentLabel} failed to produce schema-valid JSON: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`
  );
}
