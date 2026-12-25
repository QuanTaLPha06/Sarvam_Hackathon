"use client";

import { useRef, useState } from "react";
import {
  Loader2,
  MapPin,
  Mic,
  Send,
  Square,
  Volume2,
} from "lucide-react";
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
          res.citedClause ? `Citation §${res.citedClause}` : `Cited p.${res.citedPage}`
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
          if (stt.transcript) {
            setInput(stt.transcript);
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : "Saaras voice transcription failed.");
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError("Microphone permission denied or unavailable.");
    }
  }

  async function handleSpeak(idx: number, text: string, langCode: string) {
    setError(null);
    setSpeakingIdx(idx);
    try {
      const res = await speakText({
        text,
        languageCode: hinglish ? "hi-IN" : langCode,
      });
      const audio = new Audio(`data:${res.mimeType};base64,${res.audioBase64}`);
      audio.onended = () => setSpeakingIdx(null);
      audio.onerror = () => setSpeakingIdx(null);
      await audio.play();
    } catch (err) {
      setSpeakingIdx(null);
      setError(err instanceof Error ? err.message : "Bulbul voice playback failed.");
    }
  }

  return (
    <div className="flex h-full flex-col">
      {/* Language & mode bar */}
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2.5">
        <select
          value={selectedLang}
          onChange={(e) => onLangChange(e.target.value)}
          className="rounded border border-[var(--border-strong)] bg-[var(--bg)] px-2 py-1 text-xs text-[var(--text)] outline-none focus:border-[var(--amber)]"
        >
          {languages.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label} ({l.nativeLabel})
            </option>
          ))}
        </select>
        <button
          onClick={() => setHinglish((v) => !v)}
          className={`rounded border px-2 py-1 text-xs transition ${
            hinglish
              ? "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]"
              : "border-[var(--border)] text-[var(--text-muted)]"
          }`}
        >
          Hinglish Mode: {hinglish ? "ON" : "OFF"}
        </button>
        {focusedClauseId && (
          <button
            onClick={onClearFocus}
            className="rounded border border-[var(--teal)]/50 bg-[var(--teal-soft)] px-2 py-1 font-mono text-[11px] text-[var(--teal)]"
          >
            Focus §{focusedClauseId} ×
          </button>
        )}
      </div>

      {/* Starter prompts */}
      {messages.length === 0 && (
        <div className="mb-3 space-y-1.5">
          <div className="text-[11px] text-[var(--text-dim)]">Quick questions:</div>
          {[
            "Security deposit wapas milne ka koi timeline diya hai kya?",
            "What happens if I exit early during the lock-in period?",
            "Are there any contradictions between pages?",
          ].map((q) => (
            <button
              key={q}
              onClick={() => void handleSend(q)}
              className="block w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left text-xs text-[var(--text-muted)] transition hover:border-[var(--amber)]/50 hover:text-[var(--text)]"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Conversation feed */}
      <div className="flex-1 space-y-3 overflow-y-auto pr-1">
        {messages.map((m, idx) => (
          <div
            key={idx}
            className={`rounded-lg border p-3 text-sm ${
              m.role === "user"
                ? "ml-6 border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)]"
                : "mr-2 border-[var(--border)] bg-[#0f1217] text-[var(--text)]"
            }`}
          >
            <div className="mb-1 flex items-center justify-between text-[10px] font-mono uppercase tracking-wider text-[var(--text-dim)]">
              <span>{m.role === "user" ? "You" : "PAPERLESS · Sarvam 105B"}</span>
              {m.role === "assistant" && (
                <button
                  onClick={() => void handleSpeak(idx, m.text, m.response?.languageCode ?? selectedLang)}
                  disabled={speakingIdx === idx}
                  className="flex items-center gap-1 rounded border border-[var(--border)] px-1.5 py-0.5 text-[10px] text-[var(--teal)] hover:border-[var(--teal)]"
                >
                  {speakingIdx === idx ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Volume2 className="h-3 w-3" />
                  )}
                  Listen (Bulbul)
                </button>
              )}
            </div>
            <p className="whitespace-pre-wrap leading-relaxed text-[var(--text)]">{m.text}</p>
            {m.response?.citedPage && (
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2">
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
                  className="inline-flex items-center gap-1 rounded border border-[var(--teal)]/40 bg-[var(--teal-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--teal)] hover:border-[var(--teal)]"
                >
                  <MapPin className="h-3 w-3" />
                  Jump to Page {m.response.citedPage}
                  {m.response.citedClause ? ` · §${m.response.citedClause}` : ""}
                </button>
                {m.response.groundingVerified && (
                  <span className="font-mono text-[10px] text-[var(--text-dim)]">
                    bbox verified
                  </span>
                )}
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--text-muted)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--amber)]" />
            Checking exact clauses with Sarvam 105B...
          </div>
        )}
      </div>

      {error && (
        <div className="mt-2 rounded border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-1.5 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {/* Input box with Saaras v4 voice button */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleSend();
        }}
        className="mt-3 flex items-center gap-2"
      >
        <button
          type="button"
          onClick={() => void toggleMic()}
          disabled={transcribing}
          title="Speak question via Saaras v4"
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md border transition ${
            recording
              ? "border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]"
              : "border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-muted)] hover:border-[var(--amber)] hover:text-[var(--amber)]"
          }`}
        >
          {transcribing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : recording ? (
            <Square className="h-3.5 w-3.5 fill-current" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            recording
              ? "Listening... click stop to transcribe (Saaras v4)"
              : transcribing
                ? "Transcribing with Saaras v4..."
                : hinglish
                  ? "Ask in Hinglish or English..."
                  : "Ask about any clause..."
          }
          className="h-10 flex-1 rounded-md border border-[var(--border-strong)] bg-[var(--surface-2)] px-3 text-sm text-[var(--text)] placeholder:text-[var(--text-dim)] outline-none focus:border-[var(--amber)]"
        />
        <button
          type="submit"
          disabled={!input.trim() || loading}
          className="flex h-10 items-center gap-1.5 rounded-md bg-[var(--amber)] px-3.5 text-sm font-medium text-black transition hover:brightness-110 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
          Ask
        </button>
      </form>
    </div>
  );
}
