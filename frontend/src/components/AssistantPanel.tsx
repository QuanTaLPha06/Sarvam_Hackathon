"use client";

import { useRef, useState } from "react";
import { ArrowUp, Loader2, MapPin, Mic, Square, Volume2 } from "lucide-react";
import { askQuestion, speakText, transcribeAudio } from "@/lib/api";
import type { AskResponse, BoundingBox, SupportedLanguage } from "@/lib/types";

interface MessageItem {
  role: "user" | "assistant";
  text: string;
  response?: AskResponse;
}

export function AssistantPanel({
  documentId,
  languages,
  selectedLang,
  onLangChange,
  focusedClauseId,
  onClearFocus,
  onCiteHighlight,
}: {
  documentId: string;
  languages: SupportedLanguage[];
  selectedLang: string;
  onLangChange: (code: string) => void;
  focusedClauseId: string | null;
  onClearFocus: () => void;
  onCiteHighlight: (page: number, boxes: BoundingBox[], label: string) => void;
}) {
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [input, setInput] = useState("");
  const [hinglish, setHinglish] = useState(true);
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  async function handleSend(textOverride?: string) {
    const q = (textOverride ?? input).trim();
    if (!q || loading) return;
    setError(null);
    setInput("");
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setLoading(true);
    try {
      const res = await askQuestion(documentId, {
        question: q,
        languageCode: selectedLang,
        mode: hinglish ? "hinglish" : "standard",
        clauseId: focusedClauseId ?? undefined,
      });
      setMessages((prev) => [...prev, { role: "assistant", text: res.answer, response: res }]);
      if (res.citedPage && res.matchedBboxNorm.length > 0) {
        onCiteHighlight(
          res.citedPage,
          res.matchedBboxNorm,
          res.citedClause ? `§${res.citedClause}` : `p.${res.citedPage}`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to get answer.");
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
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        setTranscribing(true);
        try {
          const stt = await transcribeAudio(
            blob,
            hinglish ? undefined : selectedLang,
            hinglish ? "codemix" : "transcribe"
          );
          if (stt.transcript) setInput(stt.transcript);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Voice transcription failed.");
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError("Microphone access denied or unavailable.");
    }
  }

  async function handleSpeak(idx: number, text: string, langCode: string) {
    setError(null);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (speakingIdx === idx) {
      setSpeakingIdx(null);
      return;
    }
    setSpeakingIdx(idx);
    try {
      const res = await speakText({
        text,
        languageCode: hinglish ? "hi-IN" : langCode,
      });
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audioRef.current = audio;
      audio.onended = () => {
        if (audioRef.current === audio) audioRef.current = null;
        setSpeakingIdx(null);
      };
      audio.onerror = () => {
        if (audioRef.current === audio) audioRef.current = null;
        setSpeakingIdx(null);
      };
      await audio.play();
    } catch (err) {
      setSpeakingIdx(null);
      setError(err instanceof Error ? err.message : "Audio playback failed.");
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Controls */}
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-[var(--border)] pb-3">
        <select
          value={selectedLang}
          onChange={(e) => onLangChange(e.target.value)}
          className="h-8 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-2 text-[12px] text-[var(--text)] outline-none focus:border-[var(--primary)]"
        >
          {languages.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label} ({l.nativeLabel})
            </option>
          ))}
        </select>
        <button
          onClick={() => setHinglish((v) => !v)}
          className={`h-8 rounded-md border px-2.5 text-[12px] transition ${
            hinglish
              ? "border-[var(--primary)]/50 bg-[var(--primary-soft)] font-medium text-[var(--primary)]"
              : "border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-muted)]"
          }`}
        >
          Hinglish {hinglish ? "on" : "off"}
        </button>
        {focusedClauseId && (
          <button
            onClick={onClearFocus}
            className="h-8 rounded-md border border-[var(--border-strong)] bg-[var(--surface-2)] px-2 font-mono text-[11px] text-[var(--text)]"
          >
            §{focusedClauseId} ×
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-4 overflow-y-auto pr-1">
        {messages.length === 0 && (
          <div className="space-y-2 pt-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-dim)]">
              Suggested questions
            </p>
            <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
              {[
                "Security deposit wapas milne ka koi timeline diya hai kya?",
                "What happens if I terminate early during the lock-in period?",
                "Are there any conflicting notice periods across pages?",
              ].map((q) => (
                <button
                  key={q}
                  onClick={() => void handleSend(q)}
                  className="block w-full py-2.5 text-left text-[13px] text-[var(--text-muted)] transition hover:text-[var(--primary)]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, idx) => (
          <div
            key={idx}
            className={
              m.role === "user"
                ? "ml-8 rounded-md bg-[var(--surface-2)] px-3.5 py-2.5 text-[13px] text-[var(--text)]"
                : "border-l-2 border-[var(--primary)] pl-3.5 text-[13.5px]"
            }
          >
            <div className="mb-1 flex items-center justify-between text-[10.5px] text-[var(--text-dim)]">
              <span className="font-medium uppercase tracking-[0.06em]">
                {m.role === "user" ? "You" : "paperless"}
              </span>
              {m.role === "assistant" && (
                <button
                  onClick={() =>
                    void handleSpeak(idx, m.text, m.response?.languageCode ?? selectedLang)
                  }
                  disabled={speakingIdx === idx}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--primary)] hover:text-[var(--primary-hover)]"
                >
                  {speakingIdx === idx ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Volume2 className="h-3 w-3" strokeWidth={1.7} />
                  )}
                  Listen
                </button>
              )}
            </div>
            <p className="whitespace-pre-wrap leading-[1.6] text-[var(--text)]">{m.text}</p>
            {m.response?.citedPage && (
              <div className="mt-2 flex items-center gap-2.5">
                <button
                  onClick={() =>
                    onCiteHighlight(
                      m.response!.citedPage!,
                      m.response!.matchedBboxNorm,
                      m.response!.citedClause
                        ? `§${m.response!.citedClause}`
                        : `p.${m.response!.citedPage}`
                    )
                  }
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--primary)] hover:underline"
                >
                  <MapPin className="h-3 w-3" strokeWidth={1.7} />
                  Page {m.response.citedPage}
                  {m.response.citedClause ? ` · §${m.response.citedClause}` : ""}
                </button>
                {m.response.groundingVerified && (
                  <span className="text-[10.5px] text-[var(--text-dim)]">
                    Verified passage
                  </span>
                )}
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex items-center gap-2 text-[12px] text-[var(--text-dim)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--primary)]" />
            Checking document passages...
          </div>
        )}
      </div>

      {error && (
        <div className="mt-2 rounded border border-[var(--danger)]/35 bg-[var(--danger-soft)] px-3 py-1.5 text-[12px] text-[var(--danger-text)]">
          {error}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="mt-3 flex items-center gap-2 rounded-md border border-[var(--border-strong)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-subtle)] focus-within:border-[var(--primary)]"
      >
        <button
          type="button"
          onClick={() => void toggleMic()}
          disabled={transcribing}
          title="Speak question (Saaras v4)"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded transition ${
            recording
              ? "bg-[var(--danger-soft)] text-[var(--danger)]"
              : "text-[var(--text-dim)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          }`}
        >
          {transcribing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : recording ? (
            <Square className="h-3 w-3 fill-current" />
          ) : (
            <Mic className="h-4 w-4" strokeWidth={1.7} />
          )}
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            recording
              ? "Listening... press stop to transcribe"
              : transcribing
                ? "Transcribing voice..."
                : hinglish
                  ? "Ask in Hinglish or English..."
                  : "Ask about any clause..."
          }
          className="h-8 flex-1 bg-transparent text-[13px] text-[var(--text)] placeholder:text-[var(--text-dim)] outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          aria-label="Send question"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-[var(--primary)] text-white transition hover:bg-[var(--primary-hover)] disabled:opacity-35"
        >
          <ArrowUp className="h-4 w-4" strokeWidth={2} />
        </button>
      </form>
    </div>
  );
}
