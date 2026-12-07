"use client";

import { useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";
import type { Tool } from "@/lib/tools";
import { createSamplePdf } from "@/lib/engines/pdf-sample";
import {
  addBatesNumbersToPdf,
  addMarginsToPdf,
  compressPdfStructural,
  createBookletPdf,
  createNUpPdf,
  cropPdfPages,
  extractOddEvenPages,
  flattenPdfForm,
  inspectPdfFormFields,
  interleaveTwoPdfs,
  removePagesByRange,
  resizePdfPages,
  stampDateOnPdf,
  type PageOrientation,
  type PaperFormat,
  type PdfFormFieldSummary,
  type StampPosition,
} from "@/lib/engines/pdf-transform";
import {
  compressPdfViaRaster,
  destroyPdfJsDocument,
  detectAutoCropMargins,
  detectBlankPagesInPdf,
  loadPdfJsDocument,
  type BlankPageAnalysis,
} from "@/lib/engines/pdf-render";

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PdfTransformWorkbench({ tool }: { tool: Tool }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const fileBRef = useRef<HTMLInputElement>(null);

  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState("");
  const [bytesB, setBytesB] = useState<Uint8Array | null>(null);
  const [fileNameB, setFileNameB] = useState("");

  // Tool-specific controls
  const [rangeSpec, setRangeSpec] = useState("");
  const [blankThreshold, setBlankThreshold] = useState(0.25);
  const [blankAnalysis, setBlankAnalysis] = useState<BlankPageAnalysis | null>(null);
  const [oddEvenMode, setOddEvenMode] = useState<"odd" | "even">("odd");

  const [dateText, setDateText] = useState(() => new Date().toISOString().slice(0, 10));
  const [datePrefix, setDatePrefix] = useState("Date:");
  const [stampPosition, setStampPosition] = useState<StampPosition>("top-right");
  const [stampFontSize, setStampFontSize] = useState(11);

  const [batesPrefix, setBatesPrefix] = useState("DOC-");
  const [batesSuffix, setBatesSuffix] = useState("");
  const [batesStart, setBatesStart] = useState(1);
  const [batesDigits, setBatesDigits] = useState(6);

  const [formFields, setFormFields] = useState<PdfFormFieldSummary[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string>>({});

  const [nUpCount, setNUpCount] = useState<2 | 4 | 6 | 9 | 16>(4);
  const [paper, setPaper] = useState<PaperFormat>("A4");
  const [orientation, setOrientation] = useState<PageOrientation | "auto">("auto");
  const [drawBorders, setDrawBorders] = useState(true);
  const [fitMode, setFitMode] = useState<"contain" | "stretch">("contain");

  const [marginTop, setMarginTop] = useState(36);
  const [marginRight, setMarginRight] = useState(36);
  const [marginBottom, setMarginBottom] = useState(36);
  const [marginLeft, setMarginLeft] = useState(36);

  const [reverseBack, setReverseBack] = useState(false);

  const [compressMode, setCompressMode] = useState<"structural" | "raster">("structural");
  const [rasterQuality, setRasterQuality] = useState(0.68);
  const [rasterScale, setRasterScale] = useState(1.15);
  const [stripMetadata, setStripMetadata] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputName, setOutputName] = useState("processed.pdf");

  const isInterleave = tool.slug === "pdf-interleave";

  const onLoadPrimary = async (data: Uint8Array, name: string) => {
    setBytes(data);
    setFileName(name);
    setOutputBlob(null);
    setSummary("");
    setError("");
    setBlankAnalysis(null);
    setFormFields([]);
    setFormValues({});

    if (tool.slug === "pdf-flatten") {
      try {
        const fields = await inspectPdfFormFields(data);
        setFormFields(fields);
        const initial: Record<string, string> = {};
        fields.forEach((f) => {
          initial[f.name] = f.value;
        });
        setFormValues(initial);
      } catch {
        setFormFields([]);
      }
    }
  };

  const loadSample = async () => {
    setLoading(true);
    setError("");
    try {
      const sample = await createSamplePdf("primary");
      await onLoadPrimary(sample, "sample-report.pdf");
      if (isInterleave) {
        const sampleB = await createSamplePdf("revised");
        setBytesB(sampleB);
        setFileNameB("sample-back-pages.pdf");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate sample PDF.");
    } finally {
      setLoading(false);
    }
  };

  const scanBlankPages = async () => {
    if (!bytes) return;
    setLoading(true);
    setError("");
    try {
      const doc = await loadPdfJsDocument(bytes);
      try {
        const analysis = await detectBlankPagesInPdf(doc, blankThreshold);
        setBlankAnalysis(analysis);
        if (analysis.blankPages.length > 0) {
          setRangeSpec(analysis.blankPages.join(","));
          setSummary(
            `Detected ${analysis.blankPages.length} blank page(s): ${analysis.blankPages.join(", ")}.`,
          );
        } else {
          setSummary("No blank pages detected below the current ink threshold. You can still enter page numbers to remove.");
        }
      } finally {
        destroyPdfJsDocument(doc);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to scan pages.");
    } finally {
      setLoading(false);
    }
  };

  const runAutoCropDetect = async () => {
    if (!bytes) return;
    setLoading(true);
    setError("");
    try {
      const doc = await loadPdfJsDocument(bytes);
      try {
        const detected = await detectAutoCropMargins(doc, 12);
        setMarginTop(detected.top);
        setMarginRight(detected.right);
        setMarginBottom(detected.bottom);
        setMarginLeft(detected.left);
        setSummary(
          `Detected outer whitespace margins: Top ${detected.top}pt, Right ${detected.right}pt, Bottom ${detected.bottom}pt, Left ${detected.left}pt.`,
        );
      } finally {
        destroyPdfJsDocument(doc);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auto-crop analysis failed.");
    } finally {
      setLoading(false);
    }
  };

  const runTransform = async () => {
    if (!bytes) {
      setError("Upload a PDF file (or load the sample PDF) first.");
      return;
    }
    setLoading(true);
    setError("");
    setOutputBlob(null);
    setSummary("");

    const base = (fileName || "document").replace(/\.pdf$/i, "");

    try {
      if (tool.slug === "pdf-delete-blank") {
        const extraIndices = blankAnalysis ? blankAnalysis.blankPages.map((p) => p - 1) : [];
        const res = await removePagesByRange(bytes, rangeSpec, rangeSpec.trim() ? [] : extraIndices);
        setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
        setOutputName(`${base}-cleaned.pdf`);
        setSummary(`Removed ${res.removedCount} page(s). Output contains ${res.remainingCount} page(s).`);
      } else if (tool.slug === "pdf-extract-odd-even") {
        const res = await extractOddEvenPages(bytes, oddEvenMode);
        setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
        setOutputName(`${base}-${oddEvenMode}-pages.pdf`);
        setSummary(`Extracted ${res.pageCount} ${oddEvenMode} page(s) from ${res.sourceCount} total pages.`);
      } else if (tool.slug === "pdf-add-date") {
        const out = await stampDateOnPdf(bytes, {
          dateText,
          prefix: datePrefix,
          position: stampPosition,
          fontSize: stampFontSize,
          pageRange: rangeSpec,
        });
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName(`${base}-dated.pdf`);
        setSummary(`Stamped "${datePrefix ? `${datePrefix} ` : ""}${dateText}" locally on selected pages.`);
      } else if (tool.slug === "pdf-bates") {
        const res = await addBatesNumbersToPdf(bytes, {
          prefix: batesPrefix,
          suffix: batesSuffix,
          startNumber: batesStart,
          digits: batesDigits,
          position: stampPosition,
          fontSize: stampFontSize,
          pageRange: rangeSpec,
        });
        setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
        setOutputName(`${base}-bates.pdf`);
        setSummary(
          `Stamped ${res.stampedPages} page(s) sequentially from ${res.firstCode} through ${res.lastCode}.`,
        );
      } else if (tool.slug === "pdf-flatten") {
        const res = await flattenPdfForm(bytes, formValues);
        setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
        setOutputName(`${base}-flattened.pdf`);
        setSummary(
          res.flattenedFieldCount > 0
            ? `Flattened ${res.flattenedFieldCount} interactive form field(s) into static page graphics.`
            : "Document saved with form layer flattened (0 editable AcroForm fields detected).",
        );
      } else if (tool.slug === "pdf-n-up") {
        const res = await createNUpPdf(bytes, {
          pagesPerSheet: nUpCount,
          paper,
          orientation: orientation === "auto" ? undefined : orientation,
          drawBorders,
        });
        setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
        setOutputName(`${base}-${nUpCount}up.pdf`);
        setSummary(`Imposed ${res.sourcePages} page(s) onto ${res.sheetCount} ${paper} sheet(s) (${nUpCount}-up).`);
      } else if (tool.slug === "pdf-booklet") {
        const res = await createBookletPdf(bytes, { paper });
        setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
        setOutputName(`${base}-booklet.pdf`);
        setSummary(
          `Created saddle-stitch booklet: ${res.sourcePages} pages padded to ${res.paddedPages} across ${res.sheetCount} double-sided ${paper} sheets.`,
        );
      } else if (tool.slug === "pdf-crop") {
        const out = await cropPdfPages(bytes, {
          top: marginTop,
          right: marginRight,
          bottom: marginBottom,
          left: marginLeft,
        });
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName(`${base}-cropped.pdf`);
        setSummary(`Cropped all pages by T:${marginTop} R:${marginRight} B:${marginBottom} L:${marginLeft} pt.`);
      } else if (tool.slug === "pdf-resize") {
        const out = await resizePdfPages(bytes, { paper, orientation, fitMode });
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName(`${base}-${paper.toLowerCase()}.pdf`);
        setSummary(`Resized all pages to ${paper} (${orientation}, ${fitMode}).`);
      } else if (tool.slug === "pdf-margins") {
        const out = await addMarginsToPdf(bytes, {
          top: marginTop,
          right: marginRight,
          bottom: marginBottom,
          left: marginLeft,
        });
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName(`${base}-margins.pdf`);
        setSummary(`Expanded canvas margins by T:${marginTop} R:${marginRight} B:${marginBottom} L:${marginLeft} pt.`);
      } else if (tool.slug === "pdf-interleave") {
        if (!bytesB) throw new Error("Upload a second PDF (Back Pages) to interleave.");
        const res = await interleaveTwoPdfs(bytes, bytesB, reverseBack);
        setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
        setOutputName(`${base}-interleaved.pdf`);
        setSummary(
          `Interleaved ${res.frontCount} front page(s) and ${res.backCount} back page(s) into ${res.totalPages} total pages.`,
        );
      } else if (tool.slug === "pdf-compress") {
        if (compressMode === "structural") {
          const res = await compressPdfStructural(bytes, stripMetadata);
          setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
          setOutputName(`${base}-compressed.pdf`);
          setSummary(
            `Structural object-stream optimization: ${formatBytes(res.originalSize)} -> ${formatBytes(res.compressedSize)} (${res.savedPercent >= 0 ? `${res.savedPercent}% smaller` : "already compact — try Raster Compression for scanned PDFs"}).`,
          );
        } else {
          const res = await compressPdfViaRaster(bytes, { scale: rasterScale, quality: rasterQuality });
          setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
          setOutputName(`${base}-compressed.pdf`);
          const pct = Math.round(((res.originalBytes - res.outputBytes) / Math.max(1, res.originalBytes)) * 1000) / 10;
          setSummary(
            `Raster JPEG compression: ${formatBytes(res.originalBytes)} -> ${formatBytes(res.outputBytes)} (${pct >= 0 ? `${pct}% reduction` : `${Math.abs(pct)}% larger due to vector source`}).`,
          );
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "PDF transformation failed.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setBytes(null);
    setFileName("");
    setBytesB(null);
    setFileNameB("");
    setBlankAnalysis(null);
    setFormFields([]);
    setFormValues({});
    setOutputBlob(null);
    setSummary("");
    setError("");
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="grid md:grid-cols-2">
        {/* Left Upload Column */}
        <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 md:border-b-0 md:border-r sm:p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {isInterleave ? "Front & Back PDFs" : "Source PDF"}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadSample}
                disabled={loading}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
              >
                <Sparkles size={12} /> Load Sample
              </button>
              {bytes && (
                <button
                  type="button"
                  onClick={reset}
                  className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400"
                >
                  <RotateCcw size={12} /> Reset
                </button>
              )}
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) await onLoadPrimary(new Uint8Array(await f.arrayBuffer()), f.name);
            }}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) await onLoadPrimary(new Uint8Array(await f.arrayBuffer()), f.name);
            }}
            className="flex h-32 w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 text-zinc-600 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
          >
            <Upload size={20} />
            <span className="mt-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {fileName || (isInterleave ? "Select Front Pages PDF" : "Drop PDF or click to browse")}
            </span>
            {bytes && <span className="mt-0.5 font-mono text-xs text-zinc-500">{formatBytes(bytes.length)}</span>}
          </button>

          {isInterleave && (
            <div className="mt-3">
              <input
                ref={fileBRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setBytesB(new Uint8Array(await f.arrayBuffer()));
                    setFileNameB(f.name);
                  }
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileBRef.current?.click()}
                className="flex h-24 w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 text-zinc-600 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
              >
                <Upload size={18} />
                <span className="mt-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  {fileNameB || "Select Back Pages PDF"}
                </span>
                {bytesB && (
                  <span className="mt-0.5 font-mono text-[11px] text-zinc-500">{formatBytes(bytesB.length)}</span>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Right Controls Column */}
        <div className="space-y-4 p-5 sm:p-6">
          {tool.slug === "pdf-delete-blank" && (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Blank ink threshold ({blankThreshold}%)
                  <input
                    type="range"
                    min={0.05}
                    max={2}
                    step={0.05}
                    value={blankThreshold}
                    onChange={(e) => setBlankThreshold(Number(e.target.value))}
                    className="mt-2 w-full"
                  />
                </label>
                <button
                  type="button"
                  onClick={scanBlankPages}
                  disabled={!bytes || loading}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs font-semibold hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <Wand2 size={13} /> Auto-Scan Blank Pages
                </button>
              </div>
              <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Pages to delete (e.g. 2, 4-5)
                <input
                  value={rangeSpec}
                  onChange={(e) => setRangeSpec(e.target.value)}
                  placeholder="Auto-filled after scan, or enter manually"
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              {blankAnalysis && (
                <div className="flex flex-wrap gap-1.5">
                  {blankAnalysis.pageStats.map((s) => (
                    <span
                      key={s.pageNumber}
                      className={`rounded-md px-2 py-0.5 font-mono text-[11px] ${
                        s.isBlank
                          ? "bg-amber-100 font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                          : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      P{s.pageNumber}: {s.inkPercent}% ink
                    </span>
                  ))}
                </div>
              )}
            </>
          )}

          {tool.slug === "pdf-extract-odd-even" && (
            <div className="grid grid-cols-2 gap-2.5">
              {(["odd", "even"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setOddEvenMode(m)}
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                    oddEvenMode === m
                      ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                      : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                  }`}
                >
                  {m === "odd" ? "Odd Pages (1, 3, 5...)" : "Even Pages (2, 4, 6...)"}
                </button>
              ))}
            </div>
          )}

          {tool.slug === "pdf-add-date" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Date Value
                <input
                  value={dateText}
                  onChange={(e) => setDateText(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Prefix Label
                <input
                  value={datePrefix}
                  onChange={(e) => setDatePrefix(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Position
                <select
                  value={stampPosition}
                  onChange={(e) => setStampPosition(e.target.value as StampPosition)}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="top-left">Top Left</option>
                  <option value="top-center">Top Center</option>
                  <option value="top-right">Top Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="bottom-center">Bottom Center</option>
                  <option value="bottom-right">Bottom Right</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Page Range (blank = all)
                <input
                  value={rangeSpec}
                  onChange={(e) => setRangeSpec(e.target.value)}
                  placeholder="1-3"
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            </div>
          )}

          {tool.slug === "pdf-bates" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Prefix
                <input
                  value={batesPrefix}
                  onChange={(e) => setBatesPrefix(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Suffix (optional)
                <input
                  value={batesSuffix}
                  onChange={(e) => setBatesSuffix(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Start Number
                <input
                  type="number"
                  min={0}
                  value={batesStart}
                  onChange={(e) => setBatesStart(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Zero-Pad Digits
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={batesDigits}
                  onChange={(e) => setBatesDigits(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Position
                <select
                  value={stampPosition}
                  onChange={(e) => setStampPosition(e.target.value as StampPosition)}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="bottom-right">Bottom Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="bottom-center">Bottom Center</option>
                  <option value="top-right">Top Right</option>
                  <option value="top-left">Top Left</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Font Size (pt)
                <input
                  type="number"
                  min={7}
                  max={22}
                  value={stampFontSize}
                  onChange={(e) => setStampFontSize(Number(e.target.value))}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            </div>
          )}

          {tool.slug === "pdf-flatten" && (
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Detected Form Fields ({formFields.length})
              </div>
              {formFields.length === 0 ? (
                <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
                  {bytes
                    ? "No editable AcroForm fields detected in this PDF. Clicking Flatten still locks the form layer."
                    : "Load a fillable PDF (or Load Sample) to preview and edit form values before flattening."}
                </p>
              ) : (
                <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                  {formFields.map((field) => (
                    <div
                      key={field.name}
                      className="rounded-lg border border-zinc-200 bg-zinc-50 p-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-mono font-semibold">{field.name}</span>
                        <span className="uppercase text-zinc-400">{field.type}</span>
                      </div>
                      {field.type === "checkbox" ? (
                        <label className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={formValues[field.name] === "true"}
                            onChange={(e) =>
                              setFormValues((prev) => ({ ...prev, [field.name]: e.target.checked ? "true" : "false" }))
                            }
                          />
                          Checked
                        </label>
                      ) : (
                        <input
                          value={formValues[field.name] ?? ""}
                          onChange={(e) => setFormValues((prev) => ({ ...prev, [field.name]: e.target.value }))}
                          className="h-8 w-full rounded border border-zinc-200 bg-white px-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {(tool.slug === "pdf-n-up" || tool.slug === "pdf-booklet" || tool.slug === "pdf-resize") && (
            <div className="grid gap-3 sm:grid-cols-2">
              {tool.slug === "pdf-n-up" && (
                <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Pages Per Sheet
                  <select
                    value={nUpCount}
                    onChange={(e) => setNUpCount(Number(e.target.value) as 2 | 4 | 6 | 9 | 16)}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    <option value={2}>2-up</option>
                    <option value={4}>4-up (2×2)</option>
                    <option value={6}>6-up (3×2)</option>
                    <option value={9}>9-up (3×3)</option>
                    <option value={16}>16-up (4×4)</option>
                  </select>
                </label>
              )}
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Target Paper Size
                <select
                  value={paper}
                  onChange={(e) => setPaper(e.target.value as PaperFormat)}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="A4">A4 (210 × 297 mm)</option>
                  <option value="Letter">US Letter (8.5 × 11 in)</option>
                  <option value="Legal">US Legal (8.5 × 14 in)</option>
                  <option value="A3">A3 (297 × 420 mm)</option>
                  <option value="A5">A5 (148 × 210 mm)</option>
                </select>
              </label>
              {tool.slug !== "pdf-booklet" && (
                <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Orientation
                  <select
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value as PageOrientation | "auto")}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    <option value="auto">Auto</option>
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </label>
              )}
              {tool.slug === "pdf-resize" && (
                <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Scaling Mode
                  <select
                    value={fitMode}
                    onChange={(e) => setFitMode(e.target.value as "contain" | "stretch")}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    <option value="contain">Preserve Aspect Ratio (Contain)</option>
                    <option value="stretch">Stretch to Fill</option>
                  </select>
                </label>
              )}
              {tool.slug === "pdf-n-up" && (
                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-600 dark:text-zinc-300 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={drawBorders}
                    onChange={(e) => setDrawBorders(e.target.checked)}
                  />
                  Draw subtle cell borders around imposed pages
                </label>
              )}
            </div>
          )}

          {(tool.slug === "pdf-crop" || tool.slug === "pdf-margins") && (
            <div className="space-y-3">
              {tool.slug === "pdf-crop" && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={runAutoCropDetect}
                    disabled={!bytes || loading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    <Wand2 size={13} /> Auto-Detect Whitespace Margins
                  </button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                {[
                  ["Top (pt)", marginTop, setMarginTop],
                  ["Right (pt)", marginRight, setMarginRight],
                  ["Bottom (pt)", marginBottom, setMarginBottom],
                  ["Left (pt)", marginLeft, setMarginLeft],
                ].map(([label, val, setter]) => (
                  <label key={label as string} className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    {label as string}
                    <input
                      type="number"
                      min={0}
                      max={300}
                      value={val as number}
                      onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))}
                      className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {tool.slug === "pdf-interleave" && (
            <label className="flex items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs font-semibold text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={reverseBack}
                onChange={(e) => setReverseBack(e.target.checked)}
              />
              Reverse back-side page order (for duplex single-sided sheet feeders)
            </label>
          )}

          {tool.slug === "pdf-compress" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCompressMode("structural")}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                    compressMode === "structural"
                      ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                      : "border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950"
                  }`}
                >
                  Lossless Structural
                </button>
                <button
                  type="button"
                  onClick={() => setCompressMode("raster")}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                    compressMode === "raster"
                      ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                      : "border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950"
                  }`}
                >
                  Rasterize & JPEG Compress
                </button>
              </div>
              {compressMode === "structural" ? (
                <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={stripMetadata}
                    onChange={(e) => setStripMetadata(e.target.checked)}
                  />
                  Strip unused metadata dictionaries & enable PDF object streams
                </label>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-zinc-500">
                    JPEG Quality ({Math.round(rasterQuality * 100)}%)
                    <input
                      type="range"
                      min={0.35}
                      max={0.92}
                      step={0.03}
                      value={rasterQuality}
                      onChange={(e) => setRasterQuality(Number(e.target.value))}
                      className="mt-2 w-full"
                    />
                  </label>
                  <label className="text-xs font-semibold text-zinc-500">
                    Render Scale ({Math.round(rasterScale * 72)} DPI)
                    <input
                      type="range"
                      min={0.75}
                      max={1.75}
                      step={0.1}
                      value={rasterScale}
                      onChange={(e) => setRasterScale(Number(e.target.value))}
                      className="mt-2 w-full"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}

          {summary && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              {summary}
            </p>
          )}

          <button
            type="button"
            onClick={runTransform}
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {loading && <LoaderCircle size={16} className="animate-spin" />}
            {loading ? "Processing PDF..." : `Run ${tool.name}`}
          </button>

          {outputBlob && (
            <button
              type="button"
              onClick={() => downloadBlob(outputBlob, outputName)}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              <Download size={15} className="shrink-0" />
              <span className="truncate">
                Download {outputName} ({formatBytes(outputBlob.size)})
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
