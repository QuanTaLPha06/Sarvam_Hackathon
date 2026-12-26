import type { DocumentCategory } from "../types/document.js";

export interface SampleDocumentMeta {
  id: "rental" | "clean-rental" | "insurance" | "loan" | "government";
  label: string;
  description: string;
  filename: string;
  category: DocumentCategory;
  tag: string;
}

export const SAMPLE_DOCUMENTS: readonly SampleDocumentMeta[] = [
  {
    id: "rental",
    label: "Risky Rental Agreement",
    description: "Bengaluru lease with hidden fees, lock-in penalty, notice conflict & injection trap",
    filename: "synthetic-rental-agreement.pdf",
    category: "rental",
    tag: "High risk",
  },
  {
    id: "clean-rental",
    label: "Fair Lease (Control)",
    description: "Balanced Pune lease with itemized deductions, 15-day refund & mutual notice",
    filename: "synthetic-clean-rental.pdf",
    category: "rental",
    tag: "Low risk",
  },
  {
    id: "insurance",
    label: "Health Insurance Policy",
    description: "Room-rent cap, proportionate deduction, 48-mo waiting period & senior co-pay",
    filename: "synthetic-health-insurance.pdf",
    category: "insurance",
    tag: "Policy",
  },
  {
    id: "loan",
    label: "Personal Loan Agreement",
    description: "Unilateral rate reset, 4% upfront fee, 3.5%/mo penal interest & recall clause",
    filename: "synthetic-loan-agreement.pdf",
    category: "loan",
    tag: "Loan",
  },
  {
    id: "government",
    label: "Govt Subsidy Notice",
    description: "Strict disqualifiers, conflicting deadlines (May 25 vs May 31) & clawback",
    filename: "synthetic-govt-notification.pdf",
    category: "government",
    tag: "Govt",
  },
] as const;

export const SAMPLE_BY_ID = new Map(SAMPLE_DOCUMENTS.map((s) => [s.id, s]));
