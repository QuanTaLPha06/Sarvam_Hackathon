export interface BoundingBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface SupportedLanguage {
  code: string;
  label: string;
  nativeLabel: string;
  isIndianLanguage: boolean;
  ttsSpeakerV4: string;
}

export interface ParsedBlock {
  blockId: string;
  pageNumber: number;
  order: number;
  type: string;
  text: string;
  bbox?: BoundingBox;
  bboxNorm?: BoundingBox;
}

export interface ParsedPage {
  pageNumber: number;
  width?: number;
  height?: number;
  markdown: string;
  blocks: ParsedBlock[];
}

export interface ParsedDocument {
  provider: string;
  jobId: string;
  language: string;
  outputFormat: string;
  pageCount: number;
  pages: ParsedPage[];
  fullText: string;
  parsedAt: string;
}

export interface DocumentEvent {
  id: string;
  documentId: string;
  timestamp: string;
  stage: string;
  status: string;
  message: string;
}

export interface DocumentRecord {
  id: string;
  originalFilename: string;
  mimeType: string;
  sizeBytes: number;
  detectedPageCount: number | null;
  category: "auto" | "rental" | "insurance" | "loan" | "government";
  language: string;
  status:
    | "uploaded"
    | "submitted"
    | "processing"
    | "completed"
    | "partially_completed"
    | "failed"
    | "rejected";
  sarvamJobId: string | null;
  lastError: string | null;
  createdAt: string;
  updatedAt: string;
  parsedSummary: {
    pageCount: number;
    blockCount: number;
    charCount: number;
    parsedAt: string;
  } | null;
  parsed?: ParsedDocument | null;
  events?: DocumentEvent[];
}

export interface ExtractedFact {
  label: string;
  value: string;
  pageNumber: number | null;
  clauseId: string | null;
  sourceExcerpt: string;
  evidenceType: "explicit_fact" | "missing_info";
}

export interface GroundedFinding {
  id: string;
  title: string;
  category: string;
  severity: "high" | "medium" | "low";
  pageNumber: number;
  clauseId: string | null;
  sourceExcerpt: string;
  explanation: string;
  potentialConsequence: string;
  evidenceType: string;
  whyFlagged: string[];
  recommendedQuestion: string;
  recommendedNextStep: string;
  confidence: number;
  confidenceBasis: string;
  verificationStatus: "verified" | "contradiction_confirmed" | "downgraded" | "rejected";
  verifierNotes: string;
  contradictsClause: string | null;
  groundingVerified: boolean;
  matchScore: number;
  matchedBlockIds: string[];
  matchedBboxNorm: BoundingBox[];
}

export interface AgentExecutionRecord {
  agent: "orchestrator" | "extractor" | "risk_auditor" | "skeptic_verifier" | "action_planner";
  status: "pending" | "running" | "completed" | "failed";
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  summary: string | null;
  error: string | null;
}

export interface AnalysisEvent {
  id: string;
  documentId: string;
  timestamp: string;
  agent: AgentExecutionRecord["agent"];
  status: AgentExecutionRecord["status"];
  message: string;
}

export interface AnalysisReport {
  documentId: string;
  status: "running" | "completed" | "failed";
  startedAt: string;
  completedAt: string | null;
  totalDurationMs: number | null;
  classification: {
    category: string;
    confidence: number;
    title: string;
    detectedLanguage: string;
    summary: string;
    reasoning: string;
  } | null;
  riskSummary: {
    overallRiskLevel: "high" | "medium" | "low" | "minimal";
    riskScore: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    rejectedCount: number;
    contradictionCount: number;
    groundedCount: number;
    totalActiveFindings: number;
  };
  extracted: {
    parties: ExtractedFact[];
    keyAmounts: ExtractedFact[];
    keyDates: ExtractedFact[];
    obligations: ExtractedFact[];
    deadlines: ExtractedFact[];
    missingStandardItems: ExtractedFact[];
    clauses: Array<{
      clauseId: string;
      title: string;
      pageNumber: number;
      summary: string;
      sourceExcerpt: string;
    }>;
  } | null;
  findings: GroundedFinding[];
  rejectedFindings: GroundedFinding[];
  actionPlan: {
    executiveSummary: string;
    clarificationQuestions: string[];
    negotiationPoints: string[];
    nextSteps: string[];
    communicationDrafts: Array<{
      channel: "email" | "whatsapp" | "letter";
      purpose: string;
      subject?: string;
      body: string;
    }>;
  } | null;
  promptInjectionDetected: boolean;
  promptInjectionNotes: string[];
  agentStatuses: AgentExecutionRecord[];
  disclaimer: string;
  lastError: string | null;
}

export interface AskResponse {
  answer: string;
  citedPage: number | null;
  citedClause: string | null;
  sourceExcerpt: string;
  suggestedFollowUp: string;
  groundingVerified: boolean;
  matchedBboxNorm: BoundingBox[];
  matchedBlockIds: string[];
  languageCode: string;
  disclaimer: string;
}
