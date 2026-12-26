import { z } from "zod";
import {
  SeveritySchema,
  type DetectedCategory,
  type GroundedFinding,
  type SecondOpinion,
} from "../../types/analysis.js";
import type { SarvamService } from "../sarvam-service.js";

const TOKEN_FACTORY_MODEL = "gemma4";

const SecondOpinionResponseSchema = z.object({
  reviews: z
    .array(
      z.object({
        findingId: z.string(),
        verdict: z.enum(["agree", "partial", "contest"]),
        adjustedSeverity: SeveritySchema,
        note: z.string(),
      })
    )
    .default([]),
});

function extractJsonObject(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) {
    throw new Error("Token Factory model did not return a JSON object.");
  }
  return candidate.slice(start, end + 1);
}

/**
 * Independent adversarial cross-model verifier using Sarvam Token Factory (`gemma4`),
 * a distinct open-weight model family from `sarvam-105b`, to catch groupthink and false alarms.
 */
export async function runSecondOpinionVerifier(params: {
  sarvam: SarvamService;
  category: DetectedCategory;
  findings: GroundedFinding[];
  model?: string;
}): Promise<{
  findings: GroundedFinding[];
  summary: {
    model: string;
    totalReviewed: number;
    agreedCount: number;
    contestedCount: number;
    partialCount: number;
    note?: string;
  };
}> {
  const model = params.model ?? TOKEN_FACTORY_MODEL;

  if (params.findings.length === 0) {
    return {
      findings: [],
      summary: {
        model,
        totalReviewed: 0,
        agreedCount: 0,
        contestedCount: 0,
        partialCount: 0,
        note: "No active findings to cross-check.",
      },
    };
  }

  const compact = params.findings.slice(0, 12).map((f) => ({
    id: f.id,
    title: f.title,
    severity: f.severity,
    page: f.pageNumber,
    clause: f.clauseId,
    excerpt: f.sourceExcerpt.slice(0, 280),
    explanation: f.explanation.slice(0, 220),
    contradictsClause: f.contradictsClause,
  }));

  try {
    const res = await params.sarvam.chatCompletion({
      model,
      temperature: 0.1,
      max_tokens: 1800,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are an independent second-opinion contract reviewer checking risk findings produced by another AI model (Sarvam 105B).
Your job is to verify proportionality and prevent false alarms.
For each finding:
- "agree": genuinely harmful, abusive, contradicted, or high-impact issue matching the quoted excerpt.
- "partial": valid concern, though severity should be slightly higher/lower or wording could be softer.
- "contest": fair/standard/balanced clause or minor nitpick that should NOT be overstated.
Return ONLY valid JSON: { "reviews": [{ "findingId": "R-01", "verdict": "agree|partial|contest", "adjustedSeverity": "high|medium|low", "note": "1 crisp sentence describing practical impact without declaring legal invalidity" }] }.`,
        },
        {
          role: "user",
          content: `Document category: ${params.category}\nFindings to independently review:\n${JSON.stringify(compact, null, 2)}`,
        },
      ],
    });

    const parsed = SecondOpinionResponseSchema.safeParse(
      JSON.parse(extractJsonObject(res.content))
    );
    if (!parsed.success) {
      throw new Error("Second-opinion JSON did not match schema.");
    }

    const byId = new Map<string, SecondOpinion>();
    for (const r of parsed.data.reviews) {
      byId.set(r.findingId, {
        model,
        verdict: r.verdict,
        agrees: r.verdict === "agree",
        adjustedSeverity: r.adjustedSeverity,
        note: r.note.trim(),
      });
    }

    const updated = params.findings.map((f) => {
      const opinion = byId.get(f.id);
      return opinion ? { ...f, secondOpinion: opinion } : f;
    });

    const values = [...byId.values()];
    return {
      findings: updated,
      summary: {
        model,
        totalReviewed: values.length,
        agreedCount: values.filter((v) => v.verdict === "agree").length,
        partialCount: values.filter((v) => v.verdict === "partial").length,
        contestedCount: values.filter((v) => v.verdict === "contest").length,
      },
    };
  } catch (err) {
    return {
      findings: params.findings,
      summary: {
        model,
        totalReviewed: 0,
        agreedCount: 0,
        contestedCount: 0,
        partialCount: 0,
        note: `Second opinion skipped: ${err instanceof Error ? err.message : String(err)}`,
      },
    };
  }
}
