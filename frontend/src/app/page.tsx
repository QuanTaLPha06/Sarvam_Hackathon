"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Loader2 } from "lucide-react";
import { BrandHeader } from "@/components/BrandHeader";
import { useAuth } from "@/components/AuthProvider";
import { Button, SeverityIndicator } from "@/components/ui/primitives";
import { loadSampleDocument } from "@/lib/api";

const PREVIEW_CLAUSES = [
  {
    id: "5.2",
    label: "Clause 5.2",
    page: "Page 2",
    severity: "high" as const,
    heading: "5.2 Retention & Deductions",
    quote:
      "The Landlord may retain any portion or the entirety of the security deposit at the Landlord’s sole discretion upon termination… No itemized invoices, receipts, or fixed refund timeline shall be required.",
    why: "Grants unilateral discretion over ₹1,92,000 with no defined deductions, receipts, or refund deadline.",
    question:
      "Can the agreement specify permitted deductions, supporting invoices, and a fixed refund window after handover?",
  },
  {
    id: "6.2",
    label: "Clause 6.2",
    page: "Page 2",
    severity: "high" as const,
    heading: "6.2 Early Exit Penalty",
    quote:
      "If the Tenant terminates during the lock-in period for any reason… the Tenant shall forfeit the entire INR 1,92,000 security deposit AND pay four (4) additional months’ rent (INR 1,28,000).",
    why: "One-sided penalty totals ₹3,20,000; landlord may terminate anytime on 15 days notice with zero penalty.",
    question:
      "Can the lock-in apply mutually, with reduced exit terms for relocation or medical emergencies?",
  },
  {
    id: "7.1",
    label: "7.1 vs 10.3",
    page: "Pages 2–3",
    severity: "medium" as const,
    heading: "7.1 / 10.3 Contradictory Notice",
    quote:
      "Page 2 (Clause 7.1): “either Party may terminate by providing two (2) months’ written notice.”  ·  Page 3 (Clause 10.3): “Tenant must give three (3) full calendar months’ written notice.”",
    why: "Two sections state different notice periods, creating a potential 1-month rent dispute at move-out.",
    question:
      "Should both clauses be aligned to a single mutual notice period across the agreement?",
  },
] as const;

const CATEGORIES = [
  {
    name: "Rental agreements",
    focus: "Security deposit discretion, lock-in asymmetry, notice contradictions, repair liability, entry rights",
    tag: "Lease",
  },
  {
    name: "Health insurance",
    focus: "Waiting periods, room-rent sub-limits, co-pay clauses, exclusions, claim notification windows",
    tag: "Policy",
  },
  {
    name: "Loan contracts",
    focus: "Interest reset discretion, penal compounding, foreclosure charges, recall clauses, fee schedules",
    tag: "Credit",
  },
  {
    name: "Government forms",
    focus: "Eligibility disqualifiers, submission deadlines, mandatory attachments, verification requirements",
    tag: "Public",
  },
];

const LANGUAGES = [
  { native: "हिन्दी", name: "Hindi" },
  { native: "मराठी", name: "Marathi" },
  { native: "বাংলা", name: "Bengali" },
  { native: "தமிழ்", name: "Tamil" },
  { native: "తెలుగు", name: "Telugu" },
  { native: "ગુજરાતી", name: "Gujarati" },
  { native: "ಕನ್ನಡ", name: "Kannada" },
  { native: "മലയാളം", name: "Malayalam" },
  { native: "ਪੰਜਾਬੀ", name: "Punjabi" },
  { native: "ଓଡ଼ିଆ", name: "Odia" },
];

const STACK_ROWS = [
  { role: "Document parsing", product: "Sarvam Vision / Document AI", detail: "Extracts layout blocks, reading order, and normalized bounding boxes across PDFs and scans." },
  { role: "Multi-agent audit", product: "Sarvam 105B", detail: "Coordinates Extractor, Risk Auditor, Skeptic Verifier, and Action Planner with schema validation." },
  { role: "Risk calibration", product: "Sarvam Prism", detail: "Scores one-sidedness probability, severity (0–4), and action choice with zero generation tokens." },
  { role: "Second opinion", product: "Token Factory (gemma4)", detail: "Runs an independent open-weight model family to challenge Sarvam 105B findings and cut false alarms." },
  { role: "Promise checker", product: "Sarvam Dictate", detail: "Turns broker call notes and voice memos into clean text checked directly against written clauses." },
  { role: "Voice transcription", product: "Saaras v4", detail: "Transcribes short voice questions across English, Hinglish code-mix, and Indian languages." },
  { role: "Spoken explanations", product: "Bulbul v4 Flash", detail: "Reads flagged risks, Q&A replies, and 60-second voice briefs aloud in your language." },
  { role: "Family dubbing", product: "Content Studio (Dubbing API)", detail: "Dubs the Voice Brief into Indian languages with voice cloning and downloadable .srt captions." },
  { role: "Translation", product: "Sarvam-Translate v1", detail: "Translates findings and summaries across 10 official Indian languages." },
];

export default function LandingPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [selectedId, setSelectedId] = useState<string>("5.2");
  const [loadingSample, setLoadingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);

  const activeClause =
    PREVIEW_CLAUSES.find((c) => c.id === selectedId) ?? PREVIEW_CLAUSES[0];

  async function handleTrySample() {
    setSampleError(null);
    setLoadingSample(true);
    try {
      const doc = await loadSampleDocument();
      router.push(`/documents/${doc.id}`);
    } catch (err) {
      setSampleError(
        err instanceof Error
          ? err.message
          : "Backend unavailable — start the API server on port 4000."
      );
      setLoadingSample(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <BrandHeader
        rightSlot={
          <div className="flex items-center gap-2">
            {user ? (
              <Link
                href="/dashboard"
                className="hidden px-3 py-1.5 text-[13px] text-[var(--text-muted)] transition hover:text-[var(--text)] sm:inline"
              >
                {user.displayName || user.email?.split("@")[0]}
              </Link>
            ) : (
              <Link
                href="/login"
                className="hidden px-3 py-1.5 text-[13px] text-[var(--text-muted)] transition hover:text-[var(--text)] sm:inline"
              >
                Sign in
              </Link>
            )}
            <Link href="/dashboard">
              <Button variant="primary" size="sm">
                Open workspace
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        }
      />

      {/* Asymmetric Editorial Hero */}
      <section className="mx-auto max-w-[1280px] px-4 pb-16 pt-12 sm:px-6 lg:pb-24 lg:pt-20">
        <div className="grid items-start gap-12 lg:grid-cols-[0.95fr_1.05fr] lg:gap-16">
          <div className="lg:pt-6">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--primary)]">
              Document Intelligence · Built with Sarvam AI
            </p>
            <h1 className="font-editorial mt-4 text-[40px] font-normal leading-[1.08] tracking-[-0.025em] text-[var(--text)] sm:text-[54px]">
              Understand every clause before you sign.
            </h1>
            <p className="mt-5 max-w-[46ch] text-[15px] leading-[1.65] text-[var(--text-muted)]">
              Upload a rental agreement, insurance policy, loan contract, or
              government form. paperless reads every page, challenges its own
              findings against the original passage, and explains what deserves
              attention in your language.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/dashboard">
                <Button variant="primary">
                  Analyze a document
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
              <Button
                variant="secondary"
                onClick={() => void handleTrySample()}
                disabled={loadingSample}
              >
                {loadingSample && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Try sample rental agreement
              </Button>
            </div>

            {sampleError && (
              <p className="mt-3 text-xs text-[var(--danger-text)]">{sampleError}</p>
            )}

            <p className="mt-8 border-t border-[var(--border)] pt-5 text-[12px] leading-relaxed text-[var(--text-dim)]">
              Flags potential concerns, ambiguities, and missing protections for
              informed review — not legal advice. Every finding cites its exact
              page and source text.
            </p>
          </div>

          {/* Interactive Clause Radar Paper-Sheet Preview */}
          <div>
            <div className="overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] shadow-[var(--shadow-sheet)]">
              <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--surface-2)] px-4 py-2.5">
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  synthetic-rental-agreement.pdf · Bengaluru
                </span>
                <span className="text-[11px] text-[var(--text-dim)]">
                  Interactive excerpt preview
                </span>
              </div>

              <div className="flex gap-1 border-b border-[var(--border)] px-4 pt-2">
                {PREVIEW_CLAUSES.map((clause) => (
                  <button
                    key={clause.id}
                    onClick={() => setSelectedId(clause.id)}
                    className={`border-b-2 px-2.5 py-2 font-mono text-[11px] transition-colors ${
                      selectedId === clause.id
                        ? "border-[var(--primary)] font-medium text-[var(--text)]"
                        : "border-transparent text-[var(--text-dim)] hover:text-[var(--text-muted)]"
                    }`}
                  >
                    {clause.label}
                  </button>
                ))}
              </div>

              <div className="p-6">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <SeverityIndicator
                      severity={activeClause.severity}
                      label={
                        activeClause.severity === "high"
                          ? "High attention"
                          : "Contradiction"
                      }
                    />
                    <span className="h-3 w-px bg-[var(--border-strong)]" />
                    <span className="font-mono text-[11px] text-[var(--text-dim)]">
                      {activeClause.page}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--primary)]">
                    Grounded
                  </span>
                </div>

                <h2 className="mt-4 text-[15px] font-semibold tracking-[-0.01em] text-[var(--text)]">
                  {activeClause.heading}
                </h2>

                <blockquote
                  className={`mt-3 rounded-r-md border-l-2 px-4 py-3 font-editorial text-[15px] leading-[1.6] text-[var(--text)] ${
                    activeClause.severity === "high"
                      ? "border-[var(--danger)] bg-[var(--danger-soft)]/55"
                      : "border-[var(--warning)] bg-[var(--warning-soft)]/65"
                  }`}
                >
                  “{activeClause.quote}”
                </blockquote>

                <div className="mt-5 grid gap-4 border-t border-[var(--border)] pt-4 sm:grid-cols-2">
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-dim)]">
                      Why it was flagged
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-muted)]">
                      {activeClause.why}
                    </p>
                  </div>
                  <div>
                    <div className="text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--text-dim)]">
                      Suggested question
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text)]">
                      “{activeClause.question}”
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <p className="mt-2.5 text-right text-[11px] text-[var(--text-dim)]">
              Illustrative excerpt from the included synthetic lease · Run live analysis in workspace
            </p>
          </div>
        </div>
      </section>

      {/* Verified Benchmarks Ledger (real live runs, zero decorative stats) */}
      <section className="border-t border-[var(--border)] bg-[var(--bg)]">
        <div className="mx-auto max-w-[1280px] px-4 py-10 sm:px-6">
          <div className="grid grid-cols-2 divide-y divide-[var(--border)] border-y border-[var(--border)] sm:grid-cols-5 sm:divide-x sm:divide-y-0">
            {[
              { value: "9", label: "Sarvam AI products", sub: "Live end-to-end" },
              { value: "32/32", label: "BBox grounded", sub: "100% Vision matched" },
              { value: "0/100", label: "Fair control lease", sub: "Zero false positives" },
              { value: "5/5", label: "Auto-classification", sub: "Across 4 categories" },
              { value: "10", label: "Indian languages", sub: "Plus English & Hinglish" },
            ].map((stat) => (
              <div key={stat.label} className="py-4 sm:px-5 sm:first:pl-0 sm:last:pr-0">
                <div className="font-mono text-[22px] font-medium tabular-nums text-[var(--text)]">
                  {stat.value}
                </div>
                <div className="mt-0.5 text-[12px] font-medium text-[var(--text)]">{stat.label}</div>
                <div className="text-[11px] text-[var(--text-dim)]">{stat.sub}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Hairline-ruled 4-category index (no card grid soup) */}
      <section className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--text-dim)]">
                Coverage
              </p>
              <h2 className="font-editorial mt-2 text-[28px] font-normal tracking-[-0.02em] text-[var(--text)]">
                Four high-stakes document types.
              </h2>
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-[var(--text-muted)]">
              Specialist prompts adjust risk checks automatically based on the
              classified document category.
            </p>
          </div>

          <div className="mt-10 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {CATEGORIES.map((cat) => (
              <div
                key={cat.name}
                className="grid gap-2 py-5 sm:grid-cols-[220px_1fr_80px] sm:items-center sm:gap-6"
              >
                <div className="text-[15px] font-medium text-[var(--text)]">
                  {cat.name}
                </div>
                <p className="text-[13.5px] leading-relaxed text-[var(--text-muted)]">
                  {cat.focus}
                </p>
                <span className="font-mono text-[11px] text-[var(--text-dim)] sm:text-right">
                  {cat.tag}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Sarvam Stack Ledger */}
      <section className="border-t border-[var(--border)] bg-[var(--bg)]">
        <div className="mx-auto max-w-[1280px] px-4 py-16 sm:px-6">
          <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--text-dim)]">
                Architecture
              </p>
              <h2 className="font-editorial mt-2 text-[28px] font-normal leading-tight tracking-[-0.02em] text-[var(--text)]">
                Nine Sarvam AI products working as one pipeline.
              </h2>
              <p className="mt-3 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
                Upload → Vision parse → Parallel extraction & risk audit →
                Skeptical verification with deterministic bounding-box matching
                → Multilingual explanation & action plan.
              </p>
            </div>
            <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
              {STACK_ROWS.map((row) => (
                <div
                  key={row.role}
                  className="grid gap-1.5 py-4 sm:grid-cols-[150px_190px_1fr] sm:items-baseline sm:gap-4"
                >
                  <span className="text-[12px] text-[var(--text-dim)]">{row.role}</span>
                  <span className="text-[13px] font-medium text-[var(--text)]">
                    {row.product}
                  </span>
                  <span className="text-[13px] leading-relaxed text-[var(--text-muted)]">
                    {row.detail}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 10 Indian Languages Strip */}
      <section id="languages" className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-[1280px] px-4 py-14 sm:px-6">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-baseline">
            <h2 className="font-editorial text-[24px] font-normal tracking-[-0.02em] text-[var(--text)]">
              Explanations across ten Indian languages.
            </h2>
            <span className="font-mono text-[11px] text-[var(--text-dim)]">
              Plus English (India) & Hinglish code-mix
            </span>
          </div>
          <div className="mt-7 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-[var(--border)] pt-6 sm:grid-cols-5">
            {LANGUAGES.map((lang) => (
              <div key={lang.name} className="flex items-baseline justify-between border-b border-[var(--border)] pb-2.5">
                <span className="text-[16px] text-[var(--text)]">{lang.native}</span>
                <span className="text-[11px] text-[var(--text-dim)]">{lang.name}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Restrained Footer */}
      <footer className="border-t border-[var(--border)] bg-[var(--bg)]">
        <div className="mx-auto flex max-w-[1280px] flex-col justify-between gap-4 px-4 py-8 text-[12px] text-[var(--text-dim)] sm:flex-row sm:items-center sm:px-6">
          <p>
            paperless · Understand before you sign. Not a substitute for qualified legal review.
          </p>
          <div className="flex items-center gap-5">
            <Link href="/dashboard" className="hover:text-[var(--text)]">
              Workspace
            </Link>
            <a
              href="https://github.com/QuanTaLPha06/Sarvam_Hackathon"
              target="_blank"
              rel="noreferrer"
              className="hover:text-[var(--text)]"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
