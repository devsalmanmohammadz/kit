"use client";

import { useRef, useState } from "react";
import { AlertCircle, ArrowDown, ArrowUp, Copy, Download, LoaderCircle, RotateCcw, RotateCw, Trash2, Upload } from "lucide-react";
import JSZip from "jszip";
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { Tool } from "@/lib/tools";
import PdfInspectWorkbench from "@/components/PdfInspectWorkbench";
import PdfRenderWorkbench from "@/components/PdfRenderWorkbench";
import PdfTransformWorkbench from "@/components/PdfTransformWorkbench";
import PdfCanvasEditorWorkbench from "@/components/PdfCanvasEditorWorkbench";
import PdfCreateAndSecurityWorkbench from "@/components/PdfCreateAndSecurityWorkbench";

const INSPECT_SLUGS = new Set([
  "pdf-structure",
  "pdf-version",
  "pdf-fonts",
  "pdf-attachments",
  "pdf-color-space",
  "pdf-images",
]);

const RENDER_SLUGS = new Set([
  "pdf-viewer",
  "pdf-presentation",
  "pdf-to-png",
  "pdf-to-jpg",
  "pdf-to-webp",
  "pdf-to-images",
  "pdf-screenshot",
  "pdf-to-text",
  "pdf-to-html",
  "pdf-word-counter",
  "pdf-compare",
]);

const TRANSFORM_SLUGS = new Set([
  "pdf-delete-blank",
  "pdf-extract-odd-even",
  "pdf-add-date",
  "pdf-bates",
  "pdf-flatten",
  "pdf-n-up",
  "pdf-booklet",
  "pdf-crop",
  "pdf-resize",
  "pdf-margins",
  "pdf-interleave",
  "pdf-compress",
]);

const CANVAS_EDITOR_SLUGS = new Set([
  "pdf-redact",
  "pdf-annotate",
  "pdf-sign",
  "pdf-editor",
  "pdf-studio",
]);

const CREATE_AND_SECURITY_SLUGS = new Set([
  "text-to-pdf",
  "markdown-to-pdf",
  "html-to-pdf",
  "docx-to-pdf",
  "pptx-to-pdf",
  "latex-editor",
  "pdf-protect",
  "pdf-unlock",
  "pdf-change-password",
  "pdf-restrict",
]);

type OrganizerPage = { id: string; sourceIndex: number; rotation: number };

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function paperLabel(w: number, h: number): string {
  const min = Math.min(w, h);
  const max = Math.max(w, h);
  const orient = w >= h ? "Landscape" : "Portrait";
  if (Math.abs(min - 595) < 8 && Math.abs(max - 842) < 8) return `A4 (${orient})`;
  if (Math.abs(min - 612) < 8 && Math.abs(max - 792) < 8) return `US Letter (${orient})`;
  if (Math.abs(min - 612) < 8 && Math.abs(max - 1008) < 8) return `US Legal (${orient})`;
  return orient;
}

export default function PdfWorkbench({ tool }: { tool: Tool }) {
  if (INSPECT_SLUGS.has(tool.slug)) return <PdfInspectWorkbench tool={tool} />;
  if (RENDER_SLUGS.has(tool.slug)) return <PdfRenderWorkbench tool={tool} />;
  if (TRANSFORM_SLUGS.has(tool.slug)) return <PdfTransformWorkbench tool={tool} />;
  if (CANVAS_EDITOR_SLUGS.has(tool.slug)) return <PdfCanvasEditorWorkbench tool={tool} />;
  if (CREATE_AND_SECURITY_SLUGS.has(tool.slug)) return <PdfCreateAndSecurityWorkbench tool={tool} />;
  return <CorePdfWorkbench tool={tool} />;
}

function CorePdfWorkbench({ tool }: { tool: Tool }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [pages, setPages] = useState("");
  const [angle, setAngle] = useState(90);
  const [watermark, setWatermark] = useState("CONFIDENTIAL");
  const [headerText, setHeaderText] = useState("ALLKIT Document");
  const [footerText, setFooterText] = useState("Confidential");
  const [orgPages, setOrgPages] = useState<OrganizerPage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [output, setOutput] = useState<Blob | null>(null);
  const [outputName, setOutputName] = useState("allkit.pdf");
  const [zipOutput, setZipOutput] = useState<Blob | null>(null);
  const [inspection, setInspection] = useState("");

  const selectFiles = async (selected: FileList | null) => {
    const valid = Array.from(selected || []).filter((file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
    if (!valid.length) {
      setError("Choose one or more valid PDF files.");
      return;
    }
    setFiles(valid);
    setOutput(null);
    setZipOutput(null);
    setInspection("");
    setError("");

    if (tool.slug === "pdf-organizer") {
      try {
        const doc = await PDFDocument.load(await valid[0].arrayBuffer());
        setOrgPages(
          Array.from({ length: doc.getPageCount() }, (_, idx) => ({
            id: `p-${idx}-${Date.now()}`,
            sourceIndex: idx,
            rotation: 0,
          })),
        );
      } catch {
        setError("Could not load PDF pages for organization.");
      }
    }
  };

  const parsePages = (count: number) => {
    if (!pages.trim()) return Array.from({ length: count }, (_, index) => index);
    const selected = new Set<number>();
    pages.split(",").forEach((part) => {
      const value = part.trim();
      if (value.includes("-")) {
        const [from, to] = value.split("-").map(Number);
        if (Number.isInteger(from) && Number.isInteger(to)) {
          for (let page = Math.min(from, to); page <= Math.max(from, to); page++) {
            if (page >= 1 && page <= count) selected.add(page - 1);
          }
        }
      } else {
        const page = Number(value);
        if (Number.isInteger(page) && page >= 1 && page <= count) selected.add(page - 1);
      }
    });
    return [...selected].sort((a, b) => a - b);
  };

  const processPdf = async () => {
    if (!files.length) {
      setError("Upload a PDF first.");
      return;
    }
    setLoading(true);
    setError("");
    setOutput(null);
    setZipOutput(null);
    setInspection("");
    try {
      if (tool.slug === "pdf-merge") {
        if (files.length < 2) throw new Error("Select at least two PDF files to merge.");
        const merged = await PDFDocument.create();
        for (const file of files) {
          const source = await PDFDocument.load(await file.arrayBuffer());
          const copied = await merged.copyPages(source, source.getPageIndices());
          copied.forEach((page) => merged.addPage(page));
        }
        setOutput(new Blob([new Uint8Array(await merged.save())], { type: "application/pdf" }));
        setOutputName("merged.pdf");
      } else {
        const source = await PDFDocument.load(await files[0].arrayBuffer());
        const count = source.getPageCount();

        if (["pdf-inspector", "pdf-page-counter", "pdf-page-dimensions", "pdf-size-analyzer"].includes(tool.slug)) {
          const dimensions = source.getPages().map((page, index) => {
            const size = page.getSize();
            return `Page ${index + 1}: ${size.width.toFixed(1)} × ${size.height.toFixed(1)} pt — ${paperLabel(size.width, size.height)}`;
          });
          setInspection([
            `File: ${files[0].name}`,
            `File Size: ${(files[0].size / 1024).toFixed(1)} KB (${files[0].size.toLocaleString()} bytes)`,
            `Average per page: ${(files[0].size / Math.max(1, count) / 1024).toFixed(1)} KB`,
            `Page Count: ${count}`,
            `Title: ${source.getTitle() || "(none)"}`,
            `Author: ${source.getAuthor() || "(none)"}`,
            `Creator: ${source.getCreator() || "(none)"}`,
            `Producer: ${source.getProducer() || "(none)"}`,
            `Form Fields: ${source.getForm().getFields().length}`,
            "",
            ...dimensions,
          ].join("\n"));
        } else if (tool.slug === "pdf-remove-metadata") {
          source.setTitle("");
          source.setAuthor("");
          source.setSubject("");
          source.setKeywords([]);
          source.setCreator("");
          source.setProducer("");
          setOutput(new Blob([new Uint8Array(await source.save())], { type: "application/pdf" }));
          setOutputName("cleaned-metadata.pdf");
        } else if (tool.slug === "pdf-organizer") {
          if (!orgPages.length) throw new Error("Keep at least one page to export.");
          const result = await PDFDocument.create();
          const copied = await result.copyPages(source, orgPages.map((p) => p.sourceIndex));
          copied.forEach((page, i) => {
            if (orgPages[i].rotation) {
              page.setRotation(degrees((page.getRotation().angle + orgPages[i].rotation) % 360));
            }
            result.addPage(page);
          });
          setOutput(new Blob([new Uint8Array(await result.save())], { type: "application/pdf" }));
          setOutputName("organized.pdf");
        } else if (tool.slug === "pdf-split") {
          const zip = new JSZip();
          for (let index = 0; index < count; index++) {
            const single = await PDFDocument.create();
            const [page] = await single.copyPages(source, [index]);
            single.addPage(page);
            zip.file(`page-${index + 1}.pdf`, await single.save());
          }
          setZipOutput(await zip.generateAsync({ type: "blob" }));
          setOutputName("split-pages.zip");
        } else {
          const selected = parsePages(count);
          if (!selected.length) throw new Error("No valid page numbers were supplied.");
          if (tool.slug === "pdf-extract" || tool.slug === "pdf-delete-pages") {
            const result = await PDFDocument.create();
            const keep = tool.slug === "pdf-extract"
              ? selected
              : Array.from({ length: count }, (_, index) => index).filter((index) => !selected.includes(index));
            if (!keep.length) throw new Error("The result would contain no pages.");
            const copied = await result.copyPages(source, keep);
            copied.forEach((page) => result.addPage(page));
            setOutput(new Blob([new Uint8Array(await result.save())], { type: "application/pdf" }));
            setOutputName(tool.slug === "pdf-extract" ? "extracted-pages.pdf" : "remaining-pages.pdf");
          } else if (tool.slug === "pdf-reorder") {
            const result = await PDFDocument.create();
            const order = pages.trim()
              ? pages.split(",").map((value) => Number(value.trim()) - 1).filter((index) => Number.isInteger(index) && index >= 0 && index < count)
              : Array.from({ length: count }, (_, index) => index);
            if (!order.length) throw new Error("Enter page numbers in the desired order, for example: 3,1,2.");
            const copied = await result.copyPages(source, order);
            copied.forEach((page) => result.addPage(page));
            setOutput(new Blob([new Uint8Array(await result.save())], { type: "application/pdf" }));
            setOutputName("reordered.pdf");
          } else if (tool.slug === "pdf-reverse") {
            const result = await PDFDocument.create();
            const copied = await result.copyPages(source, Array.from({ length: count }, (_, index) => count - index - 1));
            copied.forEach((page) => result.addPage(page));
            setOutput(new Blob([new Uint8Array(await result.save())], { type: "application/pdf" }));
            setOutputName("reversed.pdf");
          } else if (tool.slug === "pdf-duplicate") {
            const result = await PDFDocument.create();
            const indices = Array.from({ length: count }, (_, index) => index);
            const expanded = indices.flatMap((index) => (selected.includes(index) ? [index, index] : [index]));
            const copied = await result.copyPages(source, expanded);
            copied.forEach((page) => result.addPage(page));
            setOutput(new Blob([new Uint8Array(await result.save())], { type: "application/pdf" }));
            setOutputName("duplicated.pdf");
          } else if (tool.slug === "pdf-rotate") {
            source.getPages().forEach((page, index) => {
              if (!pages.trim() || selected.includes(index)) page.setRotation(degrees((page.getRotation().angle + angle) % 360));
            });
            setOutput(new Blob([new Uint8Array(await source.save())], { type: "application/pdf" }));
            setOutputName("rotated.pdf");
          } else if (tool.slug === "pdf-watermark" || tool.slug === "pdf-page-numbers" || tool.slug === "pdf-header-footer") {
            const font = await source.embedFont(StandardFonts.HelveticaBold);
            source.getPages().forEach((page, index) => {
              if (pages.trim() && !selected.includes(index)) return;
              const size = page.getSize();
              if (tool.slug === "pdf-watermark") {
                page.drawText(watermark || "CONFIDENTIAL", { x: size.width / 2 - 90, y: size.height / 2, size: 34, font, color: rgb(0.5, 0.5, 0.5), opacity: 0.35, rotate: degrees(-35) });
              } else if (tool.slug === "pdf-page-numbers") {
                page.drawText(`${index + 1} / ${count}`, { x: size.width - 68, y: 24, size: 11, font, color: rgb(0.25, 0.25, 0.25) });
              } else {
                if (headerText.trim()) page.drawText(headerText.trim(), { x: 36, y: size.height - 28, size: 10, font, color: rgb(0.35, 0.35, 0.35) });
                if (footerText.trim()) page.drawText(footerText.trim(), { x: 36, y: 20, size: 10, font, color: rgb(0.35, 0.35, 0.35) });
              }
            });
            setOutput(new Blob([new Uint8Array(await source.save())], { type: "application/pdf" }));
            setOutputName(tool.slug === "pdf-watermark" ? "watermarked.pdf" : tool.slug === "pdf-page-numbers" ? "numbered.pdf" : "header-footer.pdf");
          }
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to process the PDF.");
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setFiles([]);
    setPages("");
    setOrgPages([]);
    setOutput(null);
    setZipOutput(null);
    setInspection("");
    setError("");
  };

  const needsPageInput = ["pdf-extract", "pdf-delete-pages", "pdf-rotate", "pdf-duplicate", "pdf-watermark", "pdf-page-numbers", "pdf-reorder", "pdf-header-footer"].includes(tool.slug);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="grid md:grid-cols-2">
        <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 md:border-b-0 md:border-r sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">PDF file{tool.slug === "pdf-merge" ? "s" : ""}</span>
            <button type="button" onClick={reset} className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white">
              <RotateCcw size={13} /> Reset
            </button>
          </div>
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" multiple={tool.slug === "pdf-merge"} onChange={(e) => selectFiles(e.target.files)} className="hidden" />
          <div
            onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
            onDragOver={(e) => e.preventDefault()}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); selectFiles(e.dataTransfer.files); }}
          >
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className={`flex h-36 w-full flex-col items-center justify-center rounded-xl border border-dashed transition ${
                dragging
                  ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300"
                  : "border-zinc-300 bg-zinc-50 text-zinc-600 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
              }`}
            >
              <Upload size={22} />
              <span className="mt-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                {files.length ? `${files.length} PDF${files.length > 1 ? "s" : ""} selected` : "Drop PDF file(s) or click to browse"}
              </span>
              <span className="mt-1 text-xs text-zinc-500">Processed locally with pdf-lib</span>
            </button>
          </div>
          {files.length > 0 && (
            <div className="mt-3 space-y-2">
              {files.map((file, index) => (
                <div key={`${file.name}-${index}`} className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800">
                  <span className="truncate font-medium"><strong>{index + 1}.</strong> {file.name}</span>
                  <span className="ml-2 shrink-0 font-mono text-zinc-500">{(file.size / 1024).toFixed(1)} KB</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          {tool.slug === "pdf-organizer" && orgPages.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">Page order ({orgPages.length} pages)</p>
              <div className="max-h-60 space-y-1.5 overflow-y-auto">
                {orgPages.map((p, idx) => (
                  <div key={p.id} className="flex items-center justify-between rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950">
                    <span className="font-mono font-semibold">Page {p.sourceIndex + 1} {p.rotation ? `(${p.rotation}°)` : ""}</span>
                    <div className="flex items-center gap-1">
                      <button type="button" aria-label={`Move page ${idx + 1} up`} disabled={idx === 0} onClick={() => setOrgPages((prev) => { const next = [...prev]; [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]; return next; })} className="rounded p-1 hover:bg-zinc-200 disabled:opacity-30 dark:hover:bg-zinc-800"><ArrowUp size={13} /></button>
                      <button type="button" aria-label={`Move page ${idx + 1} down`} disabled={idx === orgPages.length - 1} onClick={() => setOrgPages((prev) => { const next = [...prev]; [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]]; return next; })} className="rounded p-1 hover:bg-zinc-200 disabled:opacity-30 dark:hover:bg-zinc-800"><ArrowDown size={13} /></button>
                      <button type="button" aria-label={`Rotate page ${idx + 1}`} onClick={() => setOrgPages((prev) => prev.map((item, i) => i === idx ? { ...item, rotation: (item.rotation + 90) % 360 } : item))} className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"><RotateCw size={13} /></button>
                      <button type="button" aria-label={`Duplicate page ${idx + 1}`} onClick={() => setOrgPages((prev) => [...prev.slice(0, idx + 1), { ...p, id: `p-dup-${Date.now()}-${idx}` }, ...prev.slice(idx + 1)])} className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"><Copy size={13} /></button>
                      <button type="button" aria-label={`Delete page ${idx + 1}`} onClick={() => setOrgPages((prev) => prev.filter((_, i) => i !== idx))} className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"><Trash2 size={13} /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {needsPageInput && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              {tool.slug === "pdf-reorder" ? "Page order (e.g. 3,1,2)" : "Page numbers (e.g. 1,3-5; blank = all)"}
              <input value={pages} onChange={(e) => setPages(e.target.value)} placeholder={tool.slug === "pdf-reorder" ? "3,1,2" : "1,3-5"} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
          )}
          {tool.slug === "pdf-rotate" && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Rotation
              <select value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                <option value={90}>90° clockwise</option>
                <option value={180}>180°</option>
                <option value={270}>270° clockwise</option>
              </select>
            </label>
          )}
          {tool.slug === "pdf-watermark" && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Watermark text
              <input value={watermark} onChange={(e) => setWatermark(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
          )}
          {tool.slug === "pdf-header-footer" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Header text<input value={headerText} onChange={(e) => setHeaderText(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" /></label>
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Footer text<input value={footerText} onChange={(e) => setFooterText(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" /></label>
            </div>
          )}

          {error && (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}

          {inspection && (
            <pre className="max-h-64 overflow-auto rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 font-mono text-xs whitespace-pre-wrap dark:border-zinc-800 dark:bg-zinc-950">
              {inspection}
            </pre>
          )}

          <button
            type="button"
            onClick={processPdf}
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {loading && <LoaderCircle className="animate-spin" size={16} />}
            {loading ? "Processing..." : "Process PDF"}
          </button>

          {(output || zipOutput) && (
            <button
              type="button"
              onClick={() => {
                if (output) downloadBlob(output, outputName);
                if (zipOutput) downloadBlob(zipOutput, outputName);
              }}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 text-sm font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              <Download size={15} /> Download {outputName}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
