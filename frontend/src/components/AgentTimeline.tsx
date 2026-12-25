"use client";

import {
  CheckCircle2,
  Loader2,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { AgentExecutionRecord, AnalysisEvent, DocumentEvent } from "@/lib/types";

const AGENT_META: Record<
  AgentExecutionRecord["agent"],
  { code: string; label: string; role: string }
> = {
  orchestrator: {
    code: "MSTR",
    label: "Master Orchestrator",
    role: "Classifies document, coordinates agents & computes score",
  },
  extractor: {
    code: "01",
    label: "Extractor Agent",
    role: "Extracts clauses, parties, dates, amounts & missing items",
  },
  risk_auditor: {
    code: "02",
    label: "Risk Auditor",
    role: "Hunts hidden fees, penalties, contradictions & exclusions",
  },
  skeptic_verifier: {
    code: "03",
    label: "Skeptic / Verifier",
    role: "Challenges claims & grounds excerpts to Vision bboxNorm",
  },
  action_planner: {
    code: "04",
    label: "Action Planner",
    role: "Drafts clarification questions, negotiation points & messages",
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
    <div className="space-y-4">
      {promptInjectionDetected && (
        <div className="rounded-lg border border-[var(--amber)]/50 bg-[var(--amber-soft)] p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--amber)]">
            <ShieldAlert className="h-4 w-4" />
            Prompt-Injection Shield Activated
          </div>
          <ul className="mt-1.5 space-y-1 text-xs text-[var(--text-muted)]">
            {(promptInjectionNotes ?? []).map((note, idx) => (
              <li key={idx}>{note}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Specialist Agent Status Cards */}
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-[var(--text-dim)]">
          <Sparkles className="h-3 w-3 text-[var(--amber)]" />
          Live Multi-Agent Pipeline (Sarvam 105B)
        </div>
        {agentStatuses.map((rec) => {
          const meta = AGENT_META[rec.agent];
          return (
            <div
              key={rec.agent}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--amber)]">
                    {meta.code}
                  </span>
                  <div>
                    <div className="text-sm font-medium text-[var(--text)]">{meta.label}</div>
                    <div className="text-xs text-[var(--text-dim)]">{meta.role}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1.5 font-mono text-[11px]">
                  {rec.durationMs !== null && (
                    <span className="text-[var(--text-dim)]">
                      {(rec.durationMs / 1000).toFixed(1)}s
                    </span>
                  )}
                  {rec.status === "completed" && (
                    <CheckCircle2 className="h-4 w-4 text-[var(--teal)]" />
                  )}
                  {rec.status === "running" && (
                    <Loader2 className="h-4 w-4 animate-spin text-[var(--amber)]" />
                  )}
                  {rec.status === "failed" && (
                    <XCircle className="h-4 w-4 text-[var(--danger)]" />
                  )}
                  {rec.status === "pending" && (
                    <span className="h-2.5 w-2.5 rounded-full border border-[var(--border-strong)]" />
                  )}
                </div>
              </div>
              {rec.summary && (
                <p className="mt-2 border-t border-[var(--border)] pt-2 text-xs leading-relaxed text-[var(--text-muted)]">
                  {rec.summary}
                </p>
              )}
              {rec.error && (
                <p className="mt-2 border-t border-[var(--danger)]/30 pt-2 text-xs text-[var(--danger)]">
                  {rec.error}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {/* Real SSE Execution Log */}
      <div className="space-y-2">
        <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-dim)]">
          Execution Event Stream (SSE)
        </div>
        <div className="max-h-72 space-y-1.5 overflow-y-auto rounded-lg border border-[var(--border)] bg-[#0a0c10] p-2.5 font-mono text-[11px]">
          {parseEvents.map((e) => (
            <div key={e.id} className="flex gap-2 text-[var(--text-muted)]">
              <span className="shrink-0 text-[var(--teal)]">[vision]</span>
              <span>{e.message}</span>
            </div>
          ))}
          {analysisEvents.map((e) => (
            <div key={e.id} className="flex gap-2 text-[var(--text-muted)]">
              <span
                className={`shrink-0 ${
                  e.status === "failed"
                    ? "text-[var(--danger)]"
                    : e.status === "completed"
                      ? "text-[var(--teal)]"
                      : "text-[var(--amber)]"
                }`}
              >
                [{e.agent}]
              </span>
              <span>{e.message}</span>
            </div>
          ))}
          {parseEvents.length === 0 && analysisEvents.length === 0 && (
            <div className="text-[var(--text-dim)]">Waiting for execution events...</div>
          )}
        </div>
      </div>
    </div>
  );
}
