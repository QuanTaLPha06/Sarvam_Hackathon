"use client";

import { CheckCircle2, Loader2, ShieldAlert, XCircle } from "lucide-react";
import type { AgentExecutionRecord, AnalysisEvent, DocumentEvent } from "@/lib/types";
import { SectionLabel } from "./ui/primitives";

const AGENT_META: Record<
  AgentExecutionRecord["agent"],
  { code: string; label: string; role: string }
> = {
  orchestrator: {
    code: "00",
    label: "Master Orchestrator",
    role: "Classifies document, coordinates parallel runs & scores findings",
  },
  extractor: {
    code: "01",
    label: "Extractor",
    role: "Parties, amounts, dates, obligations, deadlines & missing items",
  },
  risk_auditor: {
    code: "02",
    label: "Risk Auditor",
    role: "Hidden fees, penalties, contradictions & missing protections",
  },
  skeptic_verifier: {
    code: "03",
    label: "Skeptic / Verifier",
    role: "Challenges findings & matches excerpts to Vision bboxNorm",
  },
  action_planner: {
    code: "04",
    label: "Action Planner",
    role: "Clarification questions, negotiation points & message drafts",
  },
};

export function AgentTimeline({
  parseEvents,
  agentStatuses,
  analysisEvents,
  promptInjectionDetected,
  promptInjectionNotes,
}: {
  parseEvents: DocumentEvent[];
  agentStatuses: AgentExecutionRecord[];
  analysisEvents: AnalysisEvent[];
  promptInjectionDetected?: boolean;
  promptInjectionNotes?: string[];
}) {
  return (
    <div className="space-y-6">
      {promptInjectionDetected && (
        <div className="rounded-md border border-[var(--warning)]/45 bg-[var(--warning-soft)] p-3">
          <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--warning-text)]">
            <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.7} />
            Embedded instruction text quarantined
          </div>
          <ul className="mt-1.5 space-y-1 text-[11.5px] leading-relaxed text-[var(--text-muted)]">
            {(promptInjectionNotes ?? []).map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <SectionLabel className="mb-2">Agent execution pipeline</SectionLabel>
        <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
          {agentStatuses.map((rec) => {
            const meta = AGENT_META[rec.agent];
            return (
              <div key={rec.agent} className="py-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-[10.5px] text-[var(--text-dim)]">
                      {meta.code}
                    </span>
                    <div>
                      <div className="text-[13px] font-medium text-[var(--text)]">
                        {meta.label}
                      </div>
                      <div className="mt-0.5 text-[11.5px] text-[var(--text-dim)]">
                        {meta.role}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                    {rec.durationMs !== null && (
                      <span className="text-[var(--text-dim)]">
                        {(rec.durationMs / 1000).toFixed(1)}s
                      </span>
                    )}
                    {rec.status === "completed" && (
                      <CheckCircle2 className="h-3.5 w-3.5 text-[var(--primary)]" strokeWidth={1.8} />
                    )}
                    {rec.status === "running" && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--warning)]" strokeWidth={1.8} />
                    )}
                    {rec.status === "failed" && (
                      <XCircle className="h-3.5 w-3.5 text-[var(--danger)]" strokeWidth={1.8} />
                    )}
                    {rec.status === "pending" && (
                      <span className="h-2 w-2 rounded-full bg-[var(--border-strong)]" />
                    )}
                  </div>
                </div>
                {rec.summary && (
                  <p className="mt-2 pl-7 text-[12px] leading-relaxed text-[var(--text-muted)]">
                    {rec.summary}
                  </p>
                )}
                {rec.error && (
                  <p className="mt-2 pl-7 text-[12px] text-[var(--danger-text)]">{rec.error}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <SectionLabel className="mb-2">Event stream (SSE)</SectionLabel>
        <div className="max-h-64 space-y-1.5 overflow-y-auto rounded-md border border-[var(--border)] bg-[var(--surface-2)]/70 p-3 font-mono text-[11px] leading-relaxed">
          {parseEvents.map((e) => (
            <div key={e.id} className="flex gap-2.5 text-[var(--text-muted)]">
              <span className="w-24 shrink-0 text-[var(--primary)]">vision</span>
              <span>{e.message}</span>
            </div>
          ))}
          {analysisEvents.map((e) => (
            <div key={e.id} className="flex gap-2.5 text-[var(--text-muted)]">
              <span
                className={`w-24 shrink-0 truncate ${
                  e.status === "failed"
                    ? "text-[var(--danger-text)]"
                    : e.status === "completed"
                      ? "text-[var(--primary)]"
                      : "text-[var(--warning-text)]"
                }`}
              >
                {e.agent}
              </span>
              <span>{e.message}</span>
            </div>
          ))}
          {parseEvents.length === 0 && analysisEvents.length === 0 && (
            <div className="text-[var(--text-dim)]">Waiting for live execution events...</div>
          )}
        </div>
      </div>
    </div>
  );
}
