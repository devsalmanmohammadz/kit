"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  LoaderCircle,
  Maximize2,
  RotateCcw,
  Sparkles,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { Tool } from "@/lib/tools";
import { createSamplePdf } from "@/lib/engines/pdf-sample";
import {
  computeCanvasPixelDiff,
  convertPdfTextToHtml,
  countPdfWords,
  destroyPdfJsDocument,
  extractPdfTextPages,
  loadPdfJsDocument,
  renderPdfPageToBlob,
  renderPdfPageToCanvas,
  type CanvasDiffResult,
  type ExtractedTextPage,
  type PdfWordStats,
} from "@/lib/engines/pdf-render";

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function PdfRenderWorkbench({ tool }: { tool: Tool }) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const fileBInputRef = useRef<HTMLInputElement>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement>(null);
  const compareCanvasARef = useRef<HTMLCanvasElement>(null);
  const compareCanvasBRef = useRef<HTMLCanvasElement>(null);
  const compareDiffCanvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);

  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfDocB, setPdfDocB] = useState<PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState("");
  const [fileNameB, setFileNameB] = useState("");
  const [numPages, setNumPages] = useState(0);
  const [numPagesB, setNumPagesB] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [scale, setScale] = useState(1.35);
  const [canvasDims, setCanvasDims] = useState<{ w: number; h: number } | null>(null);

  const [exportFormat, setExportFormat] = useState<"png" | "jpeg" | "webp">(
    tool.slug === "pdf-to-jpg" ? "jpeg" : tool.slug === "pdf-to-webp" ? "webp" : "png",
  );
  const [exportScale, setExportScale] = useState(2);
  const [quality, setQuality] = useState(0.92);
  const [diffThreshold, setDiffThreshold] = useState(24);
  const [diffResult, setDiffResult] = useState<CanvasDiffResult | null>(null);

  const [textPages, setTextPages] = useState<ExtractedTextPage[]>([]);
  const [wordStats, setWordStats] = useState<PdfWordStats | null>(null);
  const [htmlOutput, setHtmlOutput] = useState("");

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const isCompare = tool.slug === "pdf-compare";
  const isTextMode = ["pdf-to-text", "pdf-to-html", "pdf-word-counter"].includes(tool.slug);
  const isImageExport = ["pdf-to-png", "pdf-to-jpg", "pdf-to-webp", "pdf-to-images", "pdf-screenshot"].includes(
    tool.slug,
  );
  const isPresentation = tool.slug === "pdf-presentation";

  useEffect(() => {
    return () => {
      destroyPdfJsDocument(pdfDoc);
    };
  }, [pdfDoc]);

  useEffect(() => {
    return () => {
      destroyPdfJsDocument(pdfDocB);
    };
  }, [pdfDocB]);

  const loadPrimaryBytes = async (bytes: Uint8Array, name: string) => {
    setLoading(true);
    setError("");
    try {
      const doc = await loadPdfJsDocument(bytes);
      setPdfDoc(doc);
      setFileName(name);
      setNumPages(doc.numPages);
      setPageNum(1);

      if (isTextMode) {
        const extracted = await extractPdfTextPages(doc);
        setTextPages(extracted);
        setWordStats(countPdfWords(extracted));
        if (tool.slug === "pdf-to-html") {
          setHtmlOutput(convertPdfTextToHtml(extracted, name.replace(/\.pdf$/i, "")));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load PDF document.");
    } finally {
      setLoading(false);
    }
  };

  const loadSecondaryBytes = async (bytes: Uint8Array, name: string) => {
    setLoading(true);
    setError("");
    try {
      const doc = await loadPdfJsDocument(bytes);
      setPdfDocB(doc);
      setFileNameB(name);
      setNumPagesB(doc.numPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load second PDF document.");
    } finally {
      setLoading(false);
    }
  };

  const loadSample = async () => {
    setLoading(true);
    setError("");
    try {
      const primary = await createSamplePdf("primary");
      await loadPrimaryBytes(primary, "sample-report-v1.pdf");
      if (isCompare) {
        const revised = await createSamplePdf("revised");
        await loadSecondaryBytes(revised, "sample-report-v2.pdf");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate sample PDF.");
      setLoading(false);
    }
  };

  // Render active page to canvas for Viewer / Presentation / Image Export
  useEffect(() => {
    if (!pdfDoc || isCompare || isTextMode || !mainCanvasRef.current) return;
    let cancelled = false;
    renderPdfPageToCanvas(pdfDoc, pageNum, mainCanvasRef.current, scale)
      .then((metrics) => {
        if (!cancelled) setCanvasDims({ w: metrics.width, h: metrics.height });
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Render failed.");
      });
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, pageNum, scale, isCompare, isTextMode]);

  // Render A, B, and Pixel Diff canvases for pdf-compare
  useEffect(() => {
    if (!isCompare || !pdfDoc || !pdfDocB) return;
    if (!compareCanvasARef.current || !compareCanvasBRef.current || !compareDiffCanvasRef.current) return;
    let cancelled = false;

    const runCompare = async () => {
      try {
        const pA = Math.min(pageNum, pdfDoc.numPages);
        const pB = Math.min(pageNum, pdfDocB.numPages);
        await renderPdfPageToCanvas(pdfDoc, pA, compareCanvasARef.current!, 1.15);
        await renderPdfPageToCanvas(pdfDocB, pB, compareCanvasBRef.current!, 1.15);
        if (cancelled) return;
        const result = computeCanvasPixelDiff(
          compareCanvasARef.current!,
          compareCanvasBRef.current!,
          compareDiffCanvasRef.current!,
          diffThreshold,
        );
        if (!cancelled) setDiffResult(result);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "PDF comparison failed.");
      }
    };

    runCompare();
    return () => {
      cancelled = true;
    };
  }, [isCompare, pdfDoc, pdfDocB, pageNum, diffThreshold]);

  // Keyboard navigation in presentation/viewer mode
  const maxPageCount = isCompare ? Math.max(numPages, numPagesB) : numPages;
  const goPrev = useCallback(() => setPageNum((p) => Math.max(1, p - 1)), []);
  const goNext = useCallback(() => setPageNum((p) => Math.min(Math.max(1, maxPageCount), p + 1)), [maxPageCount]);

  useEffect(() => {
    if (!pdfDoc || isTextMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pdfDoc, isTextMode, goPrev, goNext]);

  const enterFullscreen = () => {
    stageRef.current?.requestFullscreen?.().catch(() => {});
  };

  const exportCurrentPageImage = async () => {
    if (!pdfDoc) return;
    setExporting(true);
    setError("");
    try {
      const { blob } = await renderPdfPageToBlob(pdfDoc, pageNum, exportFormat, exportScale, quality);
      const ext = exportFormat === "jpeg" ? "jpg" : exportFormat;
      const base = (fileName || "document").replace(/\.pdf$/i, "");
      downloadBlob(blob, `${base}-page-${pageNum}.${ext}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export image.");
    } finally {
      setExporting(false);
    }
  };

  const exportAllPagesZip = async () => {
    if (!pdfDoc) return;
    setExporting(true);
    setError("");
    try {
      const zip = new JSZip();
      const ext = exportFormat === "jpeg" ? "jpg" : exportFormat;
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        const { blob } = await renderPdfPageToBlob(pdfDoc, p, exportFormat, exportScale, quality);
        zip.file(`page-${String(p).padStart(3, "0")}.${ext}`, blob);
      }
      const zipBlob = await zip.generateAsync({ type: "blob" });
      const base = (fileName || "document").replace(/\.pdf$/i, "");
      downloadBlob(zipBlob, `${base}-pages-${ext}.zip`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export ZIP archive.");
    } finally {
      setExporting(false);
    }
  };

  const fullText = textPages.map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`).join("\n\n");

  const copyOutput = async (content: string) => {
    await navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const reset = () => {
    setPdfDoc(null);
    setPdfDocB(null);
    setFileName("");
    setFileNameB("");
    setNumPages(0);
    setNumPagesB(0);
    setPageNum(1);
    setCanvasDims(null);
    setDiffResult(null);
    setTextPages([]);
    setWordStats(null);
    setHtmlOutput("");
    setError("");
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {isCompare
              ? fileName && fileNameB
                ? `${fileName} vs ${fileNameB}`
                : "Upload two PDFs to visually compare"
              : fileName || "Select a PDF document"}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadSample}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Sparkles size={13} /> {isCompare ? "Load Sample A & B" : "Load Sample PDF"}
            </button>
            {(pdfDoc || pdfDocB) && (
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
              >
                <RotateCcw size={13} /> Reset
              </button>
            )}
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) await loadPrimaryBytes(new Uint8Array(await f.arrayBuffer()), f.name);
          }}
          className="hidden"
        />
        <input
          ref={fileBInputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) await loadSecondaryBytes(new Uint8Array(await f.arrayBuffer()), f.name);
          }}
          className="hidden"
        />

        <div className={`grid gap-3 ${isCompare ? "sm:grid-cols-2" : "grid-cols-1"}`}>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) await loadPrimaryBytes(new Uint8Array(await f.arrayBuffer()), f.name);
            }}
            className="flex h-24 w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 text-zinc-600 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
          >
            {loading ? <LoaderCircle size={20} className="animate-spin" /> : <Upload size={19} />}
            <span className="mt-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
              {isCompare
                ? fileName
                  ? `Original PDF: ${fileName}`
                  : "Upload Original PDF (A)"
                : fileName || "Drop PDF or click to browse"}
            </span>
          </button>

          {isCompare && (
            <button
              type="button"
              onClick={() => fileBInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={async (e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) await loadSecondaryBytes(new Uint8Array(await f.arrayBuffer()), f.name);
              }}
              className="flex h-24 w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 text-zinc-600 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
            >
              <Upload size={19} />
              <span className="mt-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                {fileNameB ? `Revised PDF: ${fileNameB}` : "Upload Revised PDF (B)"}
              </span>
            </button>
          )}
        </div>

        {error && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
          </p>
        )}
      </div>

      {/* Viewer, Presentation & Image Export Stage */}
      {pdfDoc && !isCompare && !isTextMode && (
        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goPrev}
                disabled={pageNum <= 1}
                aria-label="Previous page"
                className="rounded-lg border border-zinc-200 bg-white p-1.5 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <ChevronLeft size={16} />
              </button>
              <span className="px-2 font-mono text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                Page {pageNum} / {numPages}
              </span>
              <button
                type="button"
                onClick={goNext}
                disabled={pageNum >= numPages}
                aria-label="Next page"
                className="rounded-lg border border-zinc-200 bg-white p-1.5 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.2).toFixed(2))))}
                aria-label="Zoom out"
                className="rounded-lg border border-zinc-200 bg-white p-1.5 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <ZoomOut size={15} />
              </button>
              <span className="font-mono text-xs text-zinc-600 dark:text-zinc-300">
                {Math.round(scale * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(3, Number((s + 0.2).toFixed(2))))}
                aria-label="Zoom in"
                className="rounded-lg border border-zinc-200 bg-white p-1.5 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <ZoomIn size={15} />
              </button>
              {canvasDims && (
                <span className="hidden font-mono text-[11px] text-zinc-500 sm:inline">
                  {canvasDims.w}×{canvasDims.h}px
                </span>
              )}
              {(isPresentation || tool.slug === "pdf-viewer") && (
                <button
                  type="button"
                  onClick={enterFullscreen}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Maximize2 size={13} /> {isPresentation ? "Present Fullscreen" : "Fullscreen"}
                </button>
              )}
            </div>
          </div>

          {isImageExport && (
            <div className="grid gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950 sm:grid-cols-3">
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Image Format
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as "png" | "jpeg" | "webp")}
                  className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <option value="png">PNG (Lossless)</option>
                  <option value="jpeg">JPG (Compact)</option>
                  <option value="webp">WebP (Modern)</option>
                </select>
              </label>

              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Render Resolution ({Math.round(exportScale * 72)} DPI)
                <select
                  value={exportScale}
                  onChange={(e) => setExportScale(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <option value={1.5}>108 DPI (Fast)</option>
                  <option value={2}>144 DPI (Crisp)</option>
                  <option value={3}>216 DPI (High-Res)</option>
                </select>
              </label>

              {exportFormat !== "png" ? (
                <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Quality ({Math.round(quality * 100)}%)
                  <input
                    type="range"
                    min={0.5}
                    max={1}
                    step={0.02}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="mt-2.5 w-full"
                  />
                </label>
              ) : (
                <div className="flex items-end">
                  <span className="text-xs text-zinc-500">Lossless 24-bit RGBA PNG output</span>
                </div>
              )}

              <div className="flex flex-wrap gap-2 sm:col-span-3">
                <button
                  type="button"
                  onClick={exportCurrentPageImage}
                  disabled={exporting}
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-4 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  {exporting ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />}
                  Download Page {pageNum} as {exportFormat === "jpeg" ? "JPG" : exportFormat.toUpperCase()}
                </button>
                {numPages > 1 && tool.slug !== "pdf-screenshot" && (
                  <button
                    type="button"
                    onClick={exportAllPagesZip}
                    disabled={exporting}
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-semibold hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                  >
                    <Download size={14} /> Export All {numPages} Pages (ZIP)
                  </button>
                )}
              </div>
            </div>
          )}

          <div
            ref={stageRef}
            className={`flex justify-center overflow-auto rounded-xl border border-zinc-200 p-4 dark:border-zinc-800 ${
              isPresentation ? "bg-zinc-950" : "bg-zinc-100 dark:bg-zinc-950"
            }`}
          >
            <canvas
              ref={mainCanvasRef}
              className="max-w-full rounded shadow-md"
            />
          </div>
        </div>
      )}

      {/* Visual Pixel-Diff PDF Compare Stage */}
      {isCompare && pdfDoc && pdfDocB && (
        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={goPrev}
                disabled={pageNum <= 1}
                aria-label="Previous page"
                className="rounded-lg border border-zinc-200 bg-white p-1.5 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <ChevronLeft size={15} />
              </button>
              <span className="font-mono text-xs font-semibold">
                Page {pageNum} / {Math.max(numPages, numPagesB)}
              </span>
              <button
                type="button"
                onClick={goNext}
                disabled={pageNum >= Math.max(numPages, numPagesB)}
                aria-label="Next page"
                className="rounded-lg border border-zinc-200 bg-white p-1.5 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <ChevronRight size={15} />
              </button>
            </div>

            {diffResult && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="rounded-md bg-emerald-100 px-2.5 py-1 font-mono font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Similarity: {diffResult.similarityPercent}%
                </span>
                <span className="rounded-md bg-rose-100 px-2.5 py-1 font-mono font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                  Changed Pixels: {diffResult.diffPixels.toLocaleString()} ({diffResult.diffPercent}%)
                </span>
              </div>
            )}

            <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
              Sensitivity
              <input
                type="range"
                min={8}
                max={80}
                value={diffThreshold}
                onChange={(e) => setDiffThreshold(Number(e.target.value))}
                className="w-24"
              />
            </label>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-zinc-500">Original (A)</div>
              <div className="overflow-auto rounded-xl border border-zinc-200 bg-zinc-100 p-2 dark:border-zinc-800 dark:bg-zinc-950">
                <canvas ref={compareCanvasARef} className="h-auto w-full rounded" />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-zinc-500">Revised (B)</div>
              <div className="overflow-auto rounded-xl border border-zinc-200 bg-zinc-100 p-2 dark:border-zinc-800 dark:bg-zinc-950">
                <canvas ref={compareCanvasBRef} className="h-auto w-full rounded" />
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">Pixel Differences Highlighted</div>
              <div className="overflow-auto rounded-xl border border-rose-200 bg-zinc-100 p-2 dark:border-rose-900/50 dark:bg-zinc-950">
                <canvas ref={compareDiffCanvasRef} className="h-auto w-full rounded" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Text Extraction / Word Counter / HTML Export Stage */}
      {pdfDoc && isTextMode && wordStats && (
        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              ["Words", wordStats.totalWords.toLocaleString()],
              ["Characters", wordStats.totalChars.toLocaleString()],
              ["Chars (no spaces)", wordStats.totalCharsNoSpaces.toLocaleString()],
              ["Pages", String(wordStats.totalPages)],
              ["Est. Reading", `${wordStats.readingTimeMinutes} min`],
            ].map(([label, val]) => (
              <div
                key={label}
                className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{label}</div>
                <div className="mt-1 font-mono text-lg font-bold text-zinc-900 dark:text-zinc-100">{val}</div>
              </div>
            ))}
          </div>

          {tool.slug === "pdf-word-counter" && (
            <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Page</th>
                    <th className="px-3 py-2 font-semibold">Words</th>
                    <th className="px-3 py-2 font-semibold">Characters</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                  {wordStats.perPage.map((p) => (
                    <tr key={p.pageNumber}>
                      <td className="px-3 py-2 font-mono font-semibold">Page {p.pageNumber}</td>
                      <td className="px-3 py-2 font-mono">{p.wordCount.toLocaleString()}</td>
                      <td className="px-3 py-2 font-mono">{p.charCount.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tool.slug === "pdf-to-html" ? (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-500">Generated Semantic HTML</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => copyOutput(htmlOutput)}
                      className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                    >
                      {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy HTML"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadBlob(
                          new Blob([htmlOutput], { type: "text/html;charset=utf-8" }),
                          `${(fileName || "document").replace(/\.pdf$/i, "")}.html`,
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-zinc-950 px-2.5 py-1 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
                    >
                      <Download size={13} /> Download .html
                    </button>
                  </div>
                </div>
                <textarea
                  readOnly
                  value={htmlOutput}
                  className="h-80 w-full rounded-xl border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950"
                />
              </div>
              <div className="space-y-2">
                <span className="text-xs font-semibold text-zinc-500">Sandboxed Live HTML Preview</span>
                <iframe
                  title="Converted HTML Preview"
                  sandbox=""
                  srcDoc={htmlOutput}
                  className="h-80 w-full rounded-xl border border-zinc-200 bg-white dark:border-zinc-800"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-500">Extracted Plain Text</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => copyOutput(fullText)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy Text"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadBlob(
                        new Blob([fullText], { type: "text/plain;charset=utf-8" }),
                        `${(fileName || "document").replace(/\.pdf$/i, "")}.txt`,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
                  >
                    <Download size={13} /> Download .txt
                  </button>
                </div>
              </div>
              <textarea
                readOnly
                value={fullText}
                className="h-72 w-full rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 font-mono text-xs leading-relaxed dark:border-zinc-800 dark:bg-zinc-950"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
