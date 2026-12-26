"use client";

import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  FileCode2,
  Minus,
  Plus,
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
  const [zoom, setZoom] = useState(1.1);
  const [pdfDoc, setPdfDoc] = useState<unknown>(null);
  const [totalPages, setTotalPages] = useState(parsed?.pageCount ?? 1);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"document" | "blocks">("document");

  const isPdf = mimeType === "application/pdf";

  useEffect(() => {
    if (!isPdf || !fileBlobUrl) return;
    let cancelled = false;
    let loadedDoc: { destroy?: () => Promise<void> } | null = null;
    (async () => {
      try {
        setRenderError(null);
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
        const loadingTask = pdfjs.getDocument(fileBlobUrl);
        const doc = await loadingTask.promise;
        if (cancelled) {
          void doc.destroy?.();
          return;
        }
        loadedDoc = doc;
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
      void loadedDoc?.destroy?.();
    };
  }, [isPdf, fileBlobUrl]);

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

  const overlayPalette = (f: GroundedFinding, isActive: boolean) => {
    if (isActive) {
      return {
        border: "border-[var(--primary)]",
        bg: "bg-[var(--primary)]/12",
        chip: "bg-[var(--primary)] text-white",
      };
    }
    if (f.severity === "high" || f.verificationStatus === "contradiction_confirmed") {
      return {
        border: "border-[var(--danger)]/65",
        bg: "bg-[var(--danger)]/8 hover:bg-[var(--danger)]/14",
        chip: "bg-[var(--danger)] text-white",
      };
    }
    if (f.severity === "medium") {
      return {
        border: "border-[var(--warning)]/70",
        bg: "bg-[var(--warning)]/10 hover:bg-[var(--warning)]/16",
        chip: "bg-[var(--warning)] text-white",
      };
    }
    return {
      border: "border-[var(--primary)]/50",
      bg: "bg-[var(--primary)]/6 hover:bg-[var(--primary)]/12",
      chip: "bg-[var(--primary)] text-white",
    };
  };

  return (
    <div className="flex h-full flex-col bg-[var(--surface-paper)]">
      {/* Minimal Toolbar */}
      <div className="flex h-11 flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3">
        <div className="flex items-center gap-1">
          <button
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35"
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={1.7} />
          </button>
          <span className="min-w-[82px] text-center font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
            {currentPage} / {effectiveTotalPages}
          </span>
          <button
            onClick={() => onPageChange(Math.min(effectiveTotalPages, currentPage + 1))}
            disabled={currentPage >= effectiveTotalPages}
            className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-35"
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" strokeWidth={1.7} />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-md border border-[var(--border)] bg-[var(--bg)] p-0.5">
            <button
              onClick={() => setViewMode("document")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition ${
                viewMode === "document"
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-subtle)]"
                  : "text-[var(--text-dim)] hover:text-[var(--text)]"
              }`}
            >
              <Eye className="h-3 w-3" strokeWidth={1.7} />
              Document
            </button>
            <button
              onClick={() => setViewMode("blocks")}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium transition ${
                viewMode === "blocks"
                  ? "bg-[var(--surface)] text-[var(--text)] shadow-[var(--shadow-subtle)]"
                  : "text-[var(--text-dim)] hover:text-[var(--text)]"
              }`}
            >
              <FileCode2 className="h-3 w-3" strokeWidth={1.7} />
              OCR Blocks
            </button>
          </div>

          {viewMode === "document" && (
            <>
              <span className="mx-0.5 h-4 w-px bg-[var(--border)]" />
              <button
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                aria-label="Zoom out"
              >
                <Minus className="h-3.5 w-3.5" strokeWidth={1.7} />
              </button>
              <span className="w-10 text-center font-mono text-[11px] tabular-nums text-[var(--text-dim)]">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
                className="flex h-7 w-7 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
                aria-label="Zoom in"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={1.7} />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Document Viewport */}
      <div className="flex-1 overflow-auto p-5 sm:p-7">
        {viewMode === "blocks" ? (
          <div className="mx-auto max-w-2xl divide-y divide-[var(--border)] rounded-md border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-subtle)]">
            <div className="flex items-center justify-between bg-[var(--surface-2)]/60 px-4 py-2.5 text-[11px] text-[var(--text-muted)]">
              <span>Sarvam Vision extracted blocks · Page {currentPage}</span>
              <span className="font-mono tabular-nums">{currentParsedPage?.blocks.length ?? 0}</span>
            </div>
            {(currentParsedPage?.blocks ?? []).map((blk) => {
              const linked = findings.find(
                (f) => f.id === activeFindingId && f.matchedBlockIds.includes(blk.blockId)
              );
              return (
                <div
                  key={blk.blockId}
                  className={`px-4 py-3 text-[13px] transition-colors ${
                    linked ? "bg-[var(--primary-soft)]" : ""
                  }`}
                >
                  <div className="mb-1 flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-[var(--text-dim)]">
                    <span className="text-[var(--primary)]">{blk.blockId}</span>
                    <span>{blk.type}</span>
                    {blk.bboxNorm && (
                      <span>
                        [{blk.bboxNorm.x1.toFixed(2)}, {blk.bboxNorm.y1.toFixed(2)},{" "}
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
              <div className="rounded-md border border-[var(--danger)]/35 bg-[var(--danger-soft)] p-4 text-[13px] text-[var(--danger-text)]">
                {renderError}
              </div>
            ) : !fileBlobUrl ? (
              <div className="mt-20 text-[13px] text-[var(--text-dim)]">Loading document...</div>
            ) : (
              <div className="relative inline-block overflow-hidden rounded-sm border border-[var(--border-strong)] bg-white shadow-[var(--shadow-sheet)]">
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

                {pageFindings.map((finding) => {
                  const isActive = finding.id === activeFindingId;
                  const p = overlayPalette(finding, isActive);
                  return finding.matchedBboxNorm.map((box, idx) => (
                    <div
                      key={`${finding.id}-${idx}`}
                      ref={isActive && idx === 0 ? activeOverlayRef : undefined}
                      onClick={() => onSelectFinding(finding)}
                      title={`${finding.id}: ${finding.title}`}
                      className={`absolute cursor-pointer rounded-[2px] border transition-colors ${p.border} ${p.bg} ${
                        isActive ? "z-20 border-[1.5px] radar-active" : "z-10"
                      }`}
                      style={{
                        left: `${Math.max(0, box.x1 * 100 - 0.35)}%`,
                        top: `${Math.max(0, box.y1 * 100 - 0.25)}%`,
                        width: `${Math.min(100, (box.x2 - box.x1) * 100 + 0.7)}%`,
                        height: `${Math.min(100, (box.y2 - box.y1) * 100 + 0.5)}%`,
                      }}
                    >
                      {idx === 0 && (
                        <span
                          className={`absolute -top-4 left-0 whitespace-nowrap rounded-[2px] px-1 py-[1px] font-mono text-[9.5px] font-medium leading-none shadow-sm ${p.chip}`}
                        >
                          {finding.clauseId ? `§${finding.clauseId}` : finding.id}
                        </span>
                      )}
                    </div>
                  ));
                })}

                {extraHighlight &&
                  extraHighlight.pageNumber === currentPage &&
                  extraHighlight.boxes.map((box, idx) => (
                    <div
                      key={`ask-${idx}`}
                      className="pointer-events-none absolute z-30 rounded-[2px] border-[1.5px] border-[var(--primary)] bg-[var(--primary)]/14"
                      style={{
                        left: `${Math.max(0, box.x1 * 100 - 0.35)}%`,
                        top: `${Math.max(0, box.y1 * 100 - 0.25)}%`,
                        width: `${Math.min(100, (box.x2 - box.x1) * 100 + 0.7)}%`,
                        height: `${Math.min(100, (box.y2 - box.y1) * 100 + 0.5)}%`,
                      }}
                    >
                      {idx === 0 && extraHighlight.label && (
                        <span className="absolute -top-4 right-0 whitespace-nowrap rounded-[2px] bg-[var(--primary)] px-1 py-[1px] font-mono text-[9.5px] font-medium leading-none text-white">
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

      {/* Bottom Page Annotation Strip */}
      <div className="flex h-9 items-center justify-between border-t border-[var(--border)] bg-[var(--surface)] px-3 text-[11px] text-[var(--text-dim)]">
        <div className="flex items-center gap-1 overflow-x-auto">
          <span className="mr-1 text-[10.5px]">Annotations:</span>
          {Array.from({ length: effectiveTotalPages }, (_, i) => i + 1).map((p) => {
            const count = findings.filter((f) => f.pageNumber === p).length;
            const hasHigh = findings.some((f) => f.pageNumber === p && f.severity === "high");
            return (
              <button
                key={p}
                onClick={() => onPageChange(p)}
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10.5px] tabular-nums transition ${
                  currentPage === p
                    ? "bg-[var(--primary-soft)] font-medium text-[var(--primary)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
                }`}
              >
                p.{p}
                {count > 0 && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      hasHigh ? "bg-[var(--danger)]" : "bg-[var(--warning)]"
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
        <span className="hidden font-mono text-[10.5px] tabular-nums sm:inline">
          {pageFindings.length} on page {currentPage}
        </span>
      </div>
    </div>
  );
}
