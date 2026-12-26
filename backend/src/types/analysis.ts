import { z } from "zod";
import { BoundingBoxSchema } from "./document.js";

export const DetectedCategorySchema = z.enum([
  "rental",
  "insurance",
  "loan",
  "government",
  "other",
]);
export type DetectedCategory = z.infer<typeof DetectedCategorySchema>;

export const EvidenceTypeSchema = z.preprocess((val) => {
  if (typeof val !== "string") return "potential_risk";
  const normalized = val.trim().toLowerCase();
  if (
    normalized === "explicit_fact" ||
    normalized === "reasonable_interpretation" ||
    normalized === "potential_risk" ||
    normalized === "missing_info" ||
    normalized === "unverified_claim"
  ) {
    return normalized;
  }
  return "potential_risk";
}, z.enum([
  "explicit_fact",
  "reasonable_interpretation",
  "potential_risk",
  "missing_info",
  "unverified_claim",
]));
export type EvidenceType = z.infer<typeof EvidenceTypeSchema>;

export const SeveritySchema = z.enum(["high", "medium", "low"]);
export type Severity = z.infer<typeof SeveritySchema>;

export const VerificationStatusSchema = z.enum([
  "verified",
  "contradiction_confirmed",
  "downgraded",
  "rejected",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const AgentStatusSchema = z.enum(["pending", "running", "completed", "failed"]);
export type AgentStatus = z.infer<typeof AgentStatusSchema>;

export const AgentNameSchema = z.enum([
  "orchestrator",
  "extractor",
  "risk_auditor",
  "skeptic_verifier",
  "action_planner",
]);
export type AgentName = z.infer<typeof AgentNameSchema>;

export const DocumentClassificationSchema = z.object({
  category: DetectedCategorySchema,
  confidence: z.number().min(0).max(1),
  title: z.string(),
  detectedLanguage: z.string(),
  summary: z.string(),
  reasoning: z.string(),
});
export type DocumentClassification = z.infer<typeof DocumentClassificationSchema>;

export const ExtractedFactSchema = z.object({
  label: z.string(),
  value: z.string(),
  pageNumber: z.number().int().positive().nullable(),
  clauseId: z.string().nullable().default(null),
  sourceExcerpt: z.string().default(""),
  evidenceType: z.enum(["explicit_fact", "missing_info"]).default("explicit_fact"),
});
export type ExtractedFact = z.infer<typeof ExtractedFactSchema>;

export const ExtractedClauseSchema = z.object({
  clauseId: z.string(),
  title: z.string(),
  pageNumber: z.number().int().positive(),
  summary: z.string(),
  sourceExcerpt: z.string(),
});
export type ExtractedClause = z.infer<typeof ExtractedClauseSchema>;

export const ExtractorOutputSchema = z.object({
  parties: z.array(ExtractedFactSchema).default([]),
  keyAmounts: z.array(ExtractedFactSchema).default([]),
  keyDates: z.array(ExtractedFactSchema).default([]),
  obligations: z.array(ExtractedFactSchema).default([]),
  deadlines: z.array(ExtractedFactSchema).default([]),
  missingStandardItems: z.array(ExtractedFactSchema).default([]),
  clauses: z.array(ExtractedClauseSchema).default([]),
});
export type ExtractorOutput = z.infer<typeof ExtractorOutputSchema>;

export const RawRiskFindingSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  severity: SeveritySchema,
  pageNumber: z.number().int().positive(),
  clauseId: z.string().nullable().default(null),
  sourceExcerpt: z.string().min(1),
  explanation: z.string(),
  potentialConsequence: z.string(),
  evidenceType: EvidenceTypeSchema.default("potential_risk"),
  whyFlagged: z.array(z.string()).default([]),
  recommendedQuestion: z.string(),
  recommendedNextStep: z.string(),
  confidence: z.number().min(0).max(1),
  confidenceBasis: z.string(),
  relatedClauseId: z.string().nullable().optional(),
  relatedPageNumber: z.number().int().positive().nullable().optional(),
});
export type RawRiskFinding = z.infer<typeof RawRiskFindingSchema>;

export const RiskAuditorOutputSchema = z.object({
  findings: z.array(RawRiskFindingSchema).default([]),
  cleanControlNotes: z.array(z.string()).default([]),
  documentIntegrityNotes: z.array(z.string()).default([]),
});
export type RiskAuditorOutput = z.infer<typeof RiskAuditorOutputSchema>;

export const VerifierDecisionSchema = z.object({
  findingId: z.string(),
  decision: VerificationStatusSchema,
  adjustedSeverity: SeveritySchema.optional(),
  verifierNotes: z.string(),
  contradictsClause: z.string().nullable().default(null),
  correctedPageNumber: z.number().int().positive().nullable().optional(),
});
export type VerifierDecision = z.infer<typeof VerifierDecisionSchema>;

export const VerifierOutputSchema = z.object({
  decisions: z.array(VerifierDecisionSchema).default([]),
  missedContradictions: z.array(z.string()).default([]),
  overallGroundingSummary: z.string().default(""),
});
export type VerifierOutput = z.infer<typeof VerifierOutputSchema>;

export const PrismMetricsSchema = z.object({
  oneSidedProb: z.number().min(0).max(1),
  severityScore: z.number().min(0).max(4),
  severityMax: z.number().default(4),
  severityConfidence: z.number().min(0).max(1),
  recommendedAction: z.enum(["accept", "clarify", "renegotiate"]),
  actionConfidence: z.number().min(0).max(1),
  model: z.string().default("sarvam-prism"),
});
export type PrismMetrics = z.infer<typeof PrismMetricsSchema>;

export const SecondOpinionSchema = z.object({
  model: z.string(),
  verdict: z.enum(["agree", "partial", "contest"]),
  agrees: z.boolean(),
  adjustedSeverity: SeveritySchema,
  note: z.string(),
});
export type SecondOpinion = z.infer<typeof SecondOpinionSchema>;

export const GroundedFindingSchema = RawRiskFindingSchema.extend({
  verificationStatus: VerificationStatusSchema,
  verifierNotes: z.string(),
  contradictsClause: z.string().nullable(),
  groundingVerified: z.boolean(),
  matchScore: z.number().min(0).max(1),
  matchedBlockIds: z.array(z.string()),
  matchedBboxNorm: z.array(BoundingBoxSchema),
  prism: PrismMetricsSchema.optional(),
  secondOpinion: SecondOpinionSchema.optional(),
});
export type GroundedFinding = z.infer<typeof GroundedFindingSchema>;

export const CommunicationDraftSchema = z.object({
  channel: z.enum(["email", "whatsapp", "letter"]),
  purpose: z.string(),
  subject: z.string().optional(),
  body: z.string(),
});
export type CommunicationDraft = z.infer<typeof CommunicationDraftSchema>;

export const ActionPlanSchema = z.object({
  executiveSummary: z.string(),
  clarificationQuestions: z.array(z.string()).default([]),
  negotiationPoints: z.array(z.string()).default([]),
  nextSteps: z.array(z.string()).default([]),
  communicationDrafts: z.array(CommunicationDraftSchema).default([]),
});
export type ActionPlan = z.infer<typeof ActionPlanSchema>;

export const AgentExecutionRecordSchema = z.object({
  agent: AgentNameSchema,
  status: AgentStatusSchema,
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  durationMs: z.number().nullable(),
  summary: z.string().nullable(),
  error: z.string().nullable(),
});
export type AgentExecutionRecord = z.infer<typeof AgentExecutionRecordSchema>;

export const AnalysisEventSchema = z.object({
  id: z.string(),
  documentId: z.string(),
  timestamp: z.string(),
  agent: AgentNameSchema,
  status: AgentStatusSchema,
  message: z.string(),
  metadata: z.record(z.unknown()).optional(),
});
export type AnalysisEvent = z.infer<typeof AnalysisEventSchema>;

export const AnalysisReportSchema = z.object({
  documentId: z.string(),
  status: z.enum(["running", "completed", "failed"]),
  startedAt: z.string(),
  completedAt: z.string().nullable(),
  totalDurationMs: z.number().nullable(),
  classification: DocumentClassificationSchema.nullable(),
  riskSummary: z.object({
    overallRiskLevel: z.enum(["high", "medium", "low", "minimal"]),
    riskScore: z.number().int().min(0).max(100),
    highCount: z.number().int().nonnegative(),
    mediumCount: z.number().int().nonnegative(),
    lowCount: z.number().int().nonnegative(),
    rejectedCount: z.number().int().nonnegative(),
    contradictionCount: z.number().int().nonnegative(),
    groundedCount: z.number().int().nonnegative(),
    totalActiveFindings: z.number().int().nonnegative(),
  }),
  extracted: ExtractorOutputSchema.nullable(),
  findings: z.array(GroundedFindingSchema),
  rejectedFindings: z.array(GroundedFindingSchema),
  actionPlan: ActionPlanSchema.nullable(),
  promptInjectionDetected: z.boolean(),
  promptInjectionNotes: z.array(z.string()),
  cleanControlNotes: z.array(z.string()).optional(),
  documentIntegrityNotes: z.array(z.string()).optional(),
  prismSummary: z
    .object({
      model: z.string(),
      scoredCount: z.number().int().nonnegative(),
      avgOneSidedProb: z.number().min(0).max(1),
      renegotiateCount: z.number().int().nonnegative(),
    })
    .optional(),
  secondOpinionSummary: z
    .object({
      model: z.string(),
      totalReviewed: z.number().int().nonnegative(),
      agreedCount: z.number().int().nonnegative(),
      contestedCount: z.number().int().nonnegative(),
      partialCount: z.number().int().nonnegative(),
      note: z.string().optional(),
    })
    .optional(),
  agentStatuses: z.array(AgentExecutionRecordSchema),
  disclaimer: z.string(),
  lastError: z.string().nullable(),
});
export type AnalysisReport = z.infer<typeof AnalysisReportSchema>;

export const PromiseCheckItemSchema = z.object({
  promise: z.string(),
  status: z.enum(["confirmed", "contradicted", "missing_in_contract"]),
  pageNumber: z.number().int().positive().nullable().default(null),
  clauseId: z.string().nullable().default(null),
  contractExcerpt: z.string().default(""),
  explanation: z.string(),
  suggestedClause: z.string().default(""),
  groundingVerified: z.boolean().default(false),
  matchedBboxNorm: z.array(BoundingBoxSchema).default([]),
});
export type PromiseCheckItem = z.infer<typeof PromiseCheckItemSchema>;

export const PAPERLESS_DISCLAIMER =
  "PAPERLESS identifies potential concerns, ambiguities, and missing protections based on the uploaded document. It does not provide legal advice or definitive legal conclusions. Consult a qualified professional before signing high-stakes agreements.";
