"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ClipboardCopy, Loader2, MapPin, Mic, Square, Upload } from "lucide-react";
import { checkPromisesAudio, checkPromisesText } from "@/lib/api";
import type { BoundingBox, PromiseCheckResponse } from "@/lib/types";
import { Button, SectionLabel } from "./ui/primitives";

const SAMPLE_PROMISES =
  "The broker told me there is zero penalty if I leave early for a job relocation, full security deposit refund within 15 days without painting deduction, and only 1 month notice is required to vacate.";

export function PromiseCheckPanel({
  documentId,
  languageCode,
  onCiteHighlight,
}: {
  documentId: string;
  languageCode: string;
  onCiteHighlight: (page: number, boxes: BoundingBox[], label: string) => void;
}) {
  const [promisesText, setPromisesText] = useState("");
  const [recording, setRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PromiseCheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [copiedClauseIdx, setCopiedClauseIdx] = useState<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  async function handleCopyClause(idx: number, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedClauseIdx(idx);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedClauseIdx(null), 1500);
  }

  async function runTextCheck(textOverride?: string) {
    const text = (textOverride ?? promisesText).trim();
    if (text.length < 4 || loading) return;
    setError(null);
    setLoading(true);
    try {
      const res = await checkPromisesText(documentId, text);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Promise check failed.");
    } finally {
      setLoading(false);
    }
  }

  async function runAudioCheck(blob: Blob, filename: string) {
    setError(null);
    setLoading(true);
    try {
      const res = await checkPromisesAudio(documentId, blob, filename, languageCode);
      setResult(res);
      setPromisesText(res.transcript);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Voice promise check failed.");
    } finally {
      setLoading(false);
    }
  }

  async function toggleMic() {
    setError(null);
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        void runAudioCheck(blob, "verbal-promise.webm");
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError("Microphone access denied or unavailable.");
    }
  }

  const statusStyle = (status: "confirmed" | "contradicted" | "missing_in_contract") => {
    if (status === "confirmed") {
      return {
        label: "Confirmed",
        dot: "bg-[var(--primary)]",
        text: "text-[var(--primary)]",
      };
    }
    if (status === "contradicted") {
      return {
        label: "Contradicted",
        dot: "bg-[var(--danger)]",
        text: "text-[var(--danger-text)]",
      };
    }
    return {
      label: "Not in contract",
      dot: "bg-[var(--warning)]",
      text: "text-[var(--warning-text)]",
    };
  };

  return (
    <div className="space-y-5">
      <div className="border-b border-[var(--border)] pb-3">
        <SectionLabel>Verbal Promise Checker</SectionLabel>
        <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--text-muted)]">
          Record a voice note, upload call audio (via Sarvam Dictate), or paste what the broker or
          agent promised verbally. paperless checks every claim against the written contract.
        </p>
      </div>

      <div className="space-y-3 rounded-md border border-[var(--border-strong)] bg-[var(--bg)] p-3.5">
        <textarea
          value={promisesText}
          onChange={(e) => setPromisesText(e.target.value)}
          rows={4}
          placeholder="Example: Broker promised 15-day deposit refund, zero painting deduction, and 1-month notice..."
          className="w-full rounded border border-[var(--border)] bg-[var(--surface)] p-2.5 text-[12.5px] leading-relaxed text-[var(--text)] placeholder:text-[var(--text-dim)] outline-none focus:border-[var(--primary)]"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant={recording ? "danger" : "secondary"}
              size="sm"
              disabled={loading}
              onClick={() => void toggleMic()}
            >
              {recording ? (
                <>
                  <Square className="h-3 w-3 fill-current" /> Stop & check
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5" strokeWidth={1.7} /> Record note
                </>
              )}
            </Button>

            <input
              ref={fileRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void runAudioCheck(file, file.name);
                e.target.value = "";
              }}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={loading}
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.7} /> Upload audio
            </Button>

            <button
              type="button"
              onClick={() => {
                setPromisesText(SAMPLE_PROMISES);
              }}
              className="px-2 py-1 text-[11.5px] font-medium text-[var(--primary)] hover:underline"
            >
              Use sample
            </button>
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={loading || promisesText.trim().length < 4}
            onClick={() => void runTextCheck()}
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Compare promises
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 py-2 text-[12px] text-[var(--danger-text)]">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 divide-x divide-[var(--border)] border-y border-[var(--border)]">
            <div className="py-2.5 pr-3">
              <div className="text-[10.5px] text-[var(--text-dim)]">Contradicted</div>
              <div className="mt-0.5 font-mono text-[18px] font-medium tabular-nums text-[var(--danger-text)]">
                {result.counts.contradicted}
              </div>
            </div>
            <div className="px-3 py-2.5">
              <div className="text-[10.5px] text-[var(--text-dim)]">Not written</div>
              <div className="mt-0.5 font-mono text-[18px] font-medium tabular-nums text-[var(--warning-text)]">
                {result.counts.missing}
              </div>
            </div>
            <div className="py-2.5 pl-3">
              <div className="text-[10.5px] text-[var(--text-dim)]">Confirmed</div>
              <div className="mt-0.5 font-mono text-[18px] font-medium tabular-nums text-[var(--primary)]">
                {result.counts.confirmed}
              </div>
            </div>
          </div>

          <p className="text-[12.5px] leading-relaxed text-[var(--text)]">{result.summary}</p>
          {result.source === "dictate" && (
            <p className="font-mono text-[10.5px] text-[var(--text-dim)]">
              Transcribed via {result.dictateModel || "Sarvam Dictate"} ({result.languageCode})
            </p>
          )}

          <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {result.items.map((item, idx) => {
              const s = statusStyle(item.status);
              return (
                <div key={idx} className="space-y-2 py-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${s.text}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
                      {s.label}
                    </span>
                    {item.pageNumber && (
                      <button
                        onClick={() =>
                          onCiteHighlight(
                            item.pageNumber!,
                            item.matchedBboxNorm,
                            item.clauseId ? `§${item.clauseId}` : `p.${item.pageNumber}`
                          )
                        }
                        className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--primary)] hover:underline"
                      >
                        <MapPin className="h-3 w-3" strokeWidth={1.7} />
                        p.{item.pageNumber}
                        {item.clauseId ? ` · §${item.clauseId}` : ""}
                      </button>
                    )}
                  </div>

                  <p className="text-[13px] font-medium text-[var(--text)]">“{item.promise}”</p>

                  {item.contractExcerpt && (
                    <blockquote className="border-l-2 border-[var(--border-strong)] bg-[var(--surface-2)]/75 px-3 py-1.5 font-editorial text-[12.5px] leading-[1.5] text-[var(--text-muted)]">
                      {item.contractExcerpt}
                    </blockquote>
                  )}

                  <p className="text-[12px] leading-relaxed text-[var(--text-muted)]">
                    {item.explanation}
                  </p>

                  {item.suggestedClause && item.status !== "confirmed" && (
                    <div className="rounded border border-[var(--primary)]/25 bg-[var(--primary-soft)]/70 px-2.5 py-2 text-[11.5px] leading-relaxed text-[var(--text)]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium uppercase tracking-[0.06em] text-[var(--primary)]">
                          <Check className="h-3 w-3" /> Add to contract
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleCopyClause(idx, item.suggestedClause)}
                          className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--primary)] hover:underline"
                        >
                          {copiedClauseIdx === idx ? (
                            <>
                              <Check className="h-3 w-3" /> Copied
                            </>
                          ) : (
                            <>
                              <ClipboardCopy className="h-3 w-3" /> Copy
                            </>
                          )}
                        </button>
                      </div>
                      <p className="mt-1">{item.suggestedClause}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
