import {
  ActionPlanSchema,
  type ActionPlan,
  type DetectedCategory,
  type ExtractorOutput,
  type GroundedFinding,
} from "../../types/analysis.js";
import type { SarvamService } from "../sarvam-service.js";
import { callAgentJson } from "./agent-utils.js";

const SYSTEM_PROMPT = `You are Agent 04 — ACTION PLANNER for PAPERLESS.

You turn verified document findings into clear, practical, polite next steps BEFORE the user signs.
Rules:
1. Base everything strictly on the verified findings and extracted facts provided. Do NOT invent new risks or cite rejected findings.
2. Do NOT claim legal invalidity or give definitive legal advice. Suggest clarifications, written amendments, or qualified review where appropriate.
3. Make communication drafts realistic, respectful, Indian-context ready (e.g., polite email + concise WhatsApp message referencing actual clause numbers and INR amounts).
4. Return ONLY valid JSON.`;

export async function runActionPlannerAgent(params: {
  sarvam: SarvamService;
  category: DetectedCategory;
  documentTitle: string;
  extracted: ExtractorOutput;
  verifiedFindings: GroundedFinding[];
}): Promise<ActionPlan> {
  const compactFindings = params.verifiedFindings.map((f) => ({
    id: f.id,
    title: f.title,
    severity: f.severity,
    page: f.pageNumber,
    clause: f.clauseId,
    status: f.verificationStatus,
    consequence: f.potentialConsequence,
    question: f.recommendedQuestion,
    contradictsClause: f.contradictsClause,
  }));

  const userPrompt = `Document: ${params.documentTitle} (category: ${params.category})

Key Parties & Amounts:
${JSON.stringify({ parties: params.extracted.parties, keyAmounts: params.extracted.keyAmounts, keyDates: params.extracted.keyDates }, null, 2)}

Verified Findings (${compactFindings.length}):
${JSON.stringify(compactFindings, null, 2)}

Generate ONLY valid JSON matching this exact shape:
{
  "executiveSummary": "2-3 clear plain-language sentences summarizing the biggest takeaways before signing",
  "clarificationQuestions": ["Specific question citing clause/page..."],
  "negotiationPoints": ["Specific balanced amendment to request..."],
  "nextSteps": ["Ordered checklist step before signing..."],
  "communicationDrafts": [
    {
      "channel": "email",
      "purpose": "Request written clarification and amendments before signing",
      "subject": "Clear polite subject line",
      "body": "Editable polite email referencing actual clauses and figures"
    },
    {
      "channel": "whatsapp",
      "purpose": "Short follow-up message",
      "body": "Concise polite WhatsApp message summarizing the top 3-4 asks"
    }
  ]
}`;

  return callAgentJson({
    sarvam: params.sarvam,
    agentLabel: "Action Planner Agent",
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    schema: ActionPlanSchema,
    maxTokens: 4500,
    reasoningEffort: "none",
  });
}
