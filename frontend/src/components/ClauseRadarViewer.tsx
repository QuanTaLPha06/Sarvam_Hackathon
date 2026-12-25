"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  FileCode2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { BoundingBox, GroundedFinding, ParsedDocument } from "@/lib/types";

interface ExtraHighlight {
  pageNumber: number;
  boxes: BoundingBox[];
  label?: string;
}

interface ClauseRadarViewerProps {
  fileBlobUrl: string | null;
  mimeType: string;
  parsed?: ParsedDocument | null;
  findings: GroundedFinding[];
  activeFindingId: string | null;
  extraHighlight?: ExtraHighlight | null;
  currentPage: number;
  onPageChange: (page: number) => void;
  onSelectFinding: (finding: GroundedFinding) => void;
}

export function ClauseRadarViewer({
  fileBlobUrl,
  mimeType,
  parsed,
  findings,
  activeFindingId,
  extraHighlight,
  currentPage,
  onPageChange,
  onSelectFinding,
}: ClauseRadarViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeOverlayRef = useRef<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(1.15);
  const [pdfDoc, setPdfDoc] = useState<unknown>(null);
  const [totalPages, setTotalPages] = useState(parsed?.pageCount ?? 1);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"document" | "blocks">("document");

  const isPdf = mimeType === "application/pdf";

  // Load PDF document via pdfjs-dist
  useEffect(() => {
    if (!isPdf || !fileBlobUrl) return;
    let cancelled = false;
    (async () => {
      try {
        setRenderError(null);
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loadingTask = pdfjs.getDocument(fileBlobUrl);
        const doc = await loadingTask.promise;
        if (cancelled) return;
        setPdfDoc(doc);
        setTotalPages(doc.numPages);
      } catch (err) {
        if (!cancelled) {
          setRenderError(err instanceof Error ? err.message : "Unable to render PDF.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isPdf, fileBlobUrl]);

  // Render active page to canvas
  useEffect(() => {
    if (!isPdf || !pdfDoc || viewMode !== "document") return;
    let cancelled = false;
    let renderTask: { cancel?: () => void; promise: Promise<void> } | null = null;
    (async () => {
      try {
        const doc = pdfDoc as {
          getPage: (n: number) => Promise<{
            getViewport: (opts: { scale: number }) => { width: number; height: number };
            render: (opts: {
              canvasContext: CanvasRenderingContext2D;
              viewport: { width: number; height: number };
            }) => { cancel?: () => void; promise: Promise<void> };
          }>;
        };
        const safePage = Math.max(1, Math.min(currentPage, totalPages));
        const page = await doc.getPage(safePage);
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: zoom * dpr });
        const cssViewport = page.getViewport({ scale: zoom });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(cssViewport.width)}px`;
        canvas.style.height = `${Math.floor(cssViewport.height)}px`;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        renderTask = page.render({ canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch (err) {
        if (!cancelled && (err as { name?: string })?.name !== "RenderingCancelledException") {
          setRenderError(err instanceof Error ? err.message : "Failed to render page.");
        }
      }
    })();
    return () => {
      cancelled = true;
      renderTask?.cancel?.();
    };
  }, [isPdf, pdfDoc, currentPage, totalPages, zoom, viewMode]);

  // Scroll active highlight into view when selected
  useEffect(() => {
    if (activeFindingId && activeOverlayRef.current) {
      activeOverlayRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [activeFindingId, currentPage]);

  const pageFindings = findings.filter((f) => f.pageNumber === currentPage);
  const currentParsedPage = parsed?.pages.find((p) => p.pageNumber === currentPage);
  const effectiveTotalPages = isPdf ? totalPages : parsed?.pageCount ?? 1;

  const colorForFinding = (f: GroundedFinding, isActive: boolean) => {
    if (isActive) {
      return {
        border: "border-[var(--amber)]",
        bg: "bg-[var(--amber)]/22",
        badge: "bg-[var(--amber)] text-black",
      };
    }
    if (f.severity === "high" || f.verificationStatus === "contradiction_confirmed") {
      return {
        border: "border-[var(--danger)]/75",
        bg: "bg-[var(--danger)]/10 hover:bg-[var(--danger)]/20",
        badge: "bg-[var(--danger)] text-white",
      };
    }
    if (f.severity === "medium") {
      return {
        border: "border-[var(--amber)]/60",
        bg: "bg-[var(--amber)]/8 hover:bg-[var(--amber)]/18",
        badge: "bg-[var(--amber)]/90 text-black",
      };
    }
    return {
      border: "border-[var(--teal)]/60",
      bg: "bg-[var(--teal)]/8 hover:bg-[var(--teal)]/18",
      badge: "bg-[var(--teal)] text-black",
    };
  };

  return (
    <div className="flex h-full flex-col bg-[#0a0c10]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            className="rounded border border-[var(--border)] p-1 text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)] disabled:opacity-35"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[88px] text-center font-mono text-xs tabular-nums text-[var(--text-muted)]">
            Page {currentPage} / {effectiveTotalPages}
          </span>
          <button
            onClick={() => onPageChange(Math.min(effectiveTotalPages, currentPage + 1))}
            disabled={currentPage >= effectiveTotalPages}
            className="rounded border border-[var(--border)] p-1 text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text)] disabled:opacity-35"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setViewMode("document")}
            className={`flex items-center gap-1 rounded border px-2 py-1 text-xs transition ${
              viewMode === "document"
                ? "border-[var(--amber)]/60 bg-[var(--amber-soft)] text-[var(--amber)]"
                : "border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Radar
          </button>
          <button
            onClick={() => setViewMode("blocks")}
            className={`flex items-center gap-1 rounded border px-2 py-1 text-xs transition ${
              viewMode === "blocks"
                ? "border-[var(--teal)]/60 bg-[var(--teal-soft)] text-[var(--teal)]"
                : "border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            Blocks
          </button>

          {viewMode === "document" && (
            <>
              <div className="mx-1 h-4 w-px bg-[var(--border)]" />
              <button
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                className="rounded border border-[var(--border)] p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-11 text-center font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                className="rounded border border-[var(--border)] p-1 text-[var(--text-muted)] hover:text-[var(--text)]"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Viewport */}
      <div className="flex-1 overflow-auto p-4 sm:p-6">
        {viewMode === "blocks" ? (
          <div className="mx-auto max-w-3xl space-y-2">
            <div className="mb-3 flex items-center justify-between text-xs text-[var(--text-muted)]">
              <span>
                Sarvam Vision Parsed Blocks — Page {currentPage}
              </span>
              <span className="font-mono">{currentParsedPage?.blocks.length ?? 0} blocks</span>
            </div>
            {(currentParsedPage?.blocks ?? []).map((blk) => {
              const linked = findings.find(
                (f) => f.id === activeFindingId && f.matchedBlockIds.includes(blk.blockId)
              );
              return (
                <div
                  key={blk.blockId}
                  className={`rounded-md border p-3 text-sm transition ${
                    linked
                      ? "border-[var(--amber)] bg-[var(--amber-soft)]"
                      : "border-[var(--border)] bg-[var(--surface)]"
                  }`}
                >
                  <div className="mb-1 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--text-dim)]">
                    <span className="text-[var(--teal)]">{blk.blockId}</span>
                    <span className="rounded bg-[var(--surface-2)] px-1.5 py-0.5">{blk.type}</span>
                    {blk.bboxNorm && (
                      <span>
                        bbox [{blk.bboxNorm.x1.toFixed(2)}, {blk.bboxNorm.y1.toFixed(2)},{" "}
                        {blk.bboxNorm.x2.toFixed(2)}, {blk.bboxNorm.y2.toFixed(2)}]
                      </span>
                    )}
                  </div>
                  <p className="leading-relaxed text-[var(--text)]">{blk.text}</p>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex min-h-full items-start justify-center">
            {renderError ? (
              <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-4 text-sm text-[var(--text)]">
                {renderError}
              </div>
            ) : !fileBlobUrl ? (
              <div className="mt-16 text-sm text-[var(--text-dim)]">Loading document...</div>
            ) : (
              <div className="relative inline-block overflow-hidden rounded border border-[var(--border-strong)] bg-white shadow-2xl">
                {isPdf ? (
                  <canvas ref={canvasRef} className="block" />
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={fileBlobUrl}
                    alt={`Document page ${currentPage}`}
                    style={{ width: `${Math.floor(720 * zoom)}px` }}
                    className="block max-w-none"
                  />
                )}

                {/* Clause Radar Bounding Box Overlays (from Sarvam Vision bboxNorm) */}
                {pageFindings.map((finding) => {
                  const isActive = finding.id === activeFindingId;
                  const palette = colorForFinding(finding, isActive);
                  return finding.matchedBboxNorm.map((box, idx) => (
                    <div
                      key={`${finding.id}-${idx}`}
                      ref={isActive && idx === 0 ? activeOverlayRef : undefined}
                      onClick={() => onSelectFinding(finding)}
                      title={`${finding.id}: ${finding.title}`}
                      className={`absolute cursor-pointer rounded-[2px] border-2 transition-all ${palette.border} ${palette.bg} ${
                        isActive ? "z-20 radar-pulse" : "z-10"
                      }`}
                      style={{
                        left: `${Math.max(0, box.x1 * 100 - 0.3)}%`,
                        top: `${Math.max(0, box.y1 * 100 - 0.25)}%`,
                        width: `${Math.min(100, (box.x2 - box.x1) * 100 + 0.6)}%`,
                        height: `${Math.min(100, (box.y2 - box.y1) * 100 + 0.5)}%`,
                      }}
                    >
                      {idx === 0 && (
                        <span
                          className={`absolute -top-5 left-0 whitespace-nowrap rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-semibold shadow ${palette.badge}`}
                        >
                          {finding.clauseId ? `§${finding.clauseId}` : finding.id}
                        </span>
                      )}
                    </div>
                  ));
                })}

                {/* Assistant Citation Highlight */}
                {extraHighlight &&
                  extraHighlight.pageNumber === currentPage &&
                  extraHighlight.boxes.map((box, idx) => (
                    <div
                      key={`ask-${idx}`}
                      className="pointer-events-none absolute z-30 rounded-[2px] border-2 border-[var(--teal)] bg-[var(--teal)]/20"
                      style={{
                        left: `${Math.max(0, box.x1 * 100 - 0.3)}%`,
                        top: `${Math.max(0, box.y1 * 100 - 0.25)}%`,
                        width: `${Math.min(100, (box.x2 - box.x1) * 100 + 0.6)}%`,
                        height: `${Math.min(100, (box.y2 - box.y1) * 100 + 0.5)}%`,
                      }}
                    >
                      {idx === 0 && extraHighlight.label && (
                        <span className="absolute -top-5 right-0 whitespace-nowrap rounded-sm bg-[var(--teal)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-black shadow">
                          {extraHighlight.label}
                        </span>
                      )}
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom quick-jump strip showing risk density per page */}
      <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[11px] text-[var(--text-dim)]">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <span>Radar density:</span>
          {Array.from({ length: effectiveTotalPages }, (_, i) => i + 1).map((p) => {
            const count = findings.filter((f) => f.pageNumber === p).length;
            const hasHigh = findings.some((f) => f.pageNumber === p && f.severity === "high");
            return (
              <button
                key={p}
                onClick={() => onPageChange(p)}
                className={`rounded border px-2 py-0.5 font-mono tabular-nums transition ${
                  currentPage === p
                    ? "border-[var(--amber)] bg-[var(--amber-soft)] text-[var(--amber)]"
                    : hasHigh
                      ? "border-[var(--danger)]/50 text-[var(--danger)] hover:bg-[var(--danger-soft)]"
                      : count > 0
                        ? "border-[var(--amber)]/40 text-[var(--amber)]"
                        : "border-[var(--border)] text-[var(--text-dim)] hover:text-[var(--text)]"
                }`}
              >
                p.{p} {count > 0 ? `(${count})` : ""}
              </button>
            );
          })}
        </div>
        <span className="hidden font-mono text-[var(--teal)] sm:inline">
          {pageFindings.length} overlay(s) on p.{currentPage}
        </span>
      </div>
    </div>
  );
}
