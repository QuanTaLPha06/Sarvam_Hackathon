import type { DetectedCategory, GroundedFinding, PrismMetrics } from "../../types/analysis.js";
import type { SarvamService } from "../sarvam-service.js";

function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function asObj(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function parseAction(value: unknown): "accept" | "clarify" | "renegotiate" {
  if (value === "accept" || value === "clarify" || value === "renegotiate") return value;
  return "clarify";
}

/**
 * Calibrates verified findings using Sarvam Prism (POST /v2/systemone, model: "sarvam-prism").
 * Produces zero-generation-token probabilities for one-sidedness, severity score (0-4),
 * and recommended pre-signing action.
 */
export async function scoreFindingsWithPrism(params: {
  sarvam: SarvamService;
  category: DetectedCategory;
  findings: GroundedFinding[];
}): Promise<{
  scoredFindings: GroundedFinding[];
  summary: {
    model: string;
    scoredCount: number;
    avgOneSidedProb: number;
    renegotiateCount: number;
  };
}> {
  if (params.findings.length === 0) {
    return {
      scoredFindings: [],
      summary: {
        model: "sarvam-prism",
        scoredCount: 0,
        avgOneSidedProb: 0,
        renegotiateCount: 0,
      },
    };
  }

  // Score up to 10 findings in parallel (each call returns 0 output tokens, very fast)
  const maxToScore = 10;
  const targets = params.findings.slice(0, maxToScore);

  const results = await Promise.allSettled(
    targets.map(async (f) => {
      const state = [
        `Document type: ${params.category}`,
        `Clause: ${f.clauseId ?? "unspecified"} (Page ${f.pageNumber})`,
        `Excerpt: "${f.sourceExcerpt}"`,
        `Concern noted: ${f.title} — ${f.explanation}`,
      ].join("\n");

      const res = await params.sarvam.prismEvaluate({
        state,
        questions: {
          one_sided: {
            type: "noul",
            instructions:
              "Is this clause meaningfully one-sided, burdensome, or risky for the person signing?",
          },
          severity: {
            type: "score",
            instructions: "Rate practical risk severity before signing.",
            criteria: ["fair", "minor", "moderate", "significant", "severe"],
          },
          action: {
            type: "choice",
            instructions: "What is the most proportionate pre-signing action?",
            criteria: {
              accept: "Fair or standard clause, acceptable as written",
              clarify: "Minor ambiguity or missing detail, ask a polite clarification question",
              renegotiate: "Material one-sided risk, penalty, or contradiction; amend before signing",
            },
          },
        },
      });

      const oneSidedObj = asObj(res.answers.one_sided);
      const severityObj = asObj(res.answers.severity);
      const actionObj = asObj(res.answers.action);

      const metrics: PrismMetrics = {
        oneSidedProb: Number(Math.max(0, Math.min(1, num(oneSidedObj?.noul, 0.5))).toFixed(3)),
        severityScore: Number(Math.max(0, Math.min(4, num(severityObj?.score, 2))).toFixed(2)),
        severityMax: 4,
        severityConfidence: Number(
          Math.max(0, Math.min(1, num(severityObj?.confidence, 0.5))).toFixed(3)
        ),
        recommendedAction: parseAction(actionObj?.choice),
        actionConfidence: Number(
          Math.max(0, Math.min(1, num(actionObj?.confidence, 0.5))).toFixed(3)
        ),
        model: res.model || "sarvam-prism",
      };
      return { id: f.id, metrics };
    })
  );

  const byId = new Map<string, PrismMetrics>();
  for (const r of results) {
    if (r.status === "fulfilled") {
      byId.set(r.value.id, r.value.metrics);
    }
  }

  const scoredFindings = params.findings.map((f) => {
    const prism = byId.get(f.id);
    return prism ? { ...f, prism } : f;
  });

  const scoredValues = [...byId.values()];
  const avgOneSidedProb = scoredValues.length
    ? Number(
        (scoredValues.reduce((sum, m) => sum + m.oneSidedProb, 0) / scoredValues.length).toFixed(3)
      )
    : 0;
  const renegotiateCount = scoredValues.filter((m) => m.recommendedAction === "renegotiate").length;

  return {
    scoredFindings,
    summary: {
      model: "sarvam-prism",
      scoredCount: scoredValues.length,
      avgOneSidedProb,
      renegotiateCount,
    },
  };
}
