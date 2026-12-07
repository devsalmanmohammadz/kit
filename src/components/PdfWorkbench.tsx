"use client";

import { useRef, useState } from "react";
import { AlertCircle, Download, LoaderCircle, RotateCcw, Upload } from "lucide-react";
import JSZip from "jszip";
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import type { Tool } from "@/lib/tools";

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export default function PdfWorkbench({ tool }: { tool: Tool }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [pages, setPages] = useState("");
  const [angle, setAngle] = useState(90);
  const [watermark, setWatermark] = useState("CONFIDENTIAL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [output, setOutput] = useState<Blob | null>(null);
  const [outputName, setOutputName] = useState("allkit.pdf");
  const [zipOutput, setZipOutput] = useState<Blob | null>(null);
  const [inspection, setInspection] = useState("");

  const selectFiles = (selected: FileList | null) => {
    const valid = Array.from(selected || []).filter((file) => file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
    if (!valid.length) {
      setError("Choose a valid PDF file.");
      return;
    }
    setFiles(valid);
    setOutput(null);
    setZipOutput(null);
    setInspection("");
    setError("");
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
      if (tool.slug === "pdf-protect" || tool.slug === "pdf-change-password" || tool.slug === "pdf-restrict" || tool.slug === "pdf-unlock") {
        throw new Error("Password and permission changes require encryption support not available in the browser library. This operation is documented as blocked.");
      }
      if (tool.slug === "pdf-merge") {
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

        if (tool.slug === "pdf-inspector" || tool.slug === "pdf-page-counter" || tool.slug === "pdf-page-dimensions" || tool.slug === "pdf-size-analyzer" || tool.slug === "pdf-structure") {
          const dimensions = source.getPages().map((page, index) => {
            const size = page.getSize();
            return `Page ${index + 1}: ${size.width.toFixed(1)} × ${size.height.toFixed(1)} pt`;
          });
          setInspection([
            `File: ${files[0].name}`,
            `Size: ${(files[0].size / 1024).toFixed(1)} KB`,
            `Pages: ${count}`,
            `PDF form fields: ${source.getForm().getFields().length}`,
            ...dimensions,
          ].join("\n"));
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
            const keep = tool.slug === "pdf-extract" ? selected : Array.from({ length: count }, (_, index) => index).filter((index) => !selected.includes(index));
            if (!keep.length) throw new Error("The result would contain no pages.");
            const copied = await result.copyPages(source, keep);
            copied.forEach((page) => result.addPage(page));
            setOutput(new Blob([new Uint8Array(await result.save())], { type: "application/pdf" }));
            setOutputName(tool.slug === "pdf-extract" ? "extracted-pages.pdf" : "remaining-pages.pdf");
          } else if (tool.slug === "pdf-reorder") {
            const result = await PDFDocument.create();
            const order = pages.trim() ? parsePages(count).length ? pages.split(",").map((value) => Number(value.trim()) - 1).filter((index) => index >= 0 && index < count) : [] : Array.from({ length: count }, (_, index) => index);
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
            const expanded = indices.flatMap((index) => selected.includes(index) ? [index, index] : [index]);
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
          } else if (tool.slug === "pdf-watermark" || tool.slug === "pdf-page-numbers") {
            const font = await source.embedFont(StandardFonts.HelveticaBold);
            source.getPages().forEach((page, index) => {
              if (pages.trim() && !selected.includes(index)) return;
              const size = page.getSize();
              if (tool.slug === "pdf-watermark") {
                page.drawText(watermark || "CONFIDENTIAL", { x: size.width / 2 - 80, y: size.height / 2, size: 34, font, color: rgb(0.5, 0.5, 0.5), opacity: 0.35, rotate: degrees(-35) });
              } else {
                page.drawText(String(index + 1), { x: size.width - 50, y: 25, size: 12, font, color: rgb(0.2, 0.2, 0.2) });
              }
            });
            setOutput(new Blob([new Uint8Array(await source.save())], { type: "application/pdf" }));
            setOutputName(tool.slug === "pdf-watermark" ? "watermarked.pdf" : "numbered.pdf");
          } else {
            setOutput(new Blob([new Uint8Array(await source.save())], { type: "application/pdf" }));
            setOutputName("processed.pdf");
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
    setOutput(null);
    setZipOutput(null);
    setInspection("");
    setError("");
  };

  const download = () => {
    if (output) downloadBlob(output, outputName);
    if (zipOutput) downloadBlob(zipOutput, "split-pages.zip");
  };

  const needsPageInput = ["pdf-extract", "pdf-delete-pages", "pdf-rotate", "pdf-duplicate", "pdf-watermark", "pdf-page-numbers", "pdf-reorder"].includes(tool.slug);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <div className="grid gap-0 md:grid-cols-2">
        <div className="border-b border-zinc-200 p-5 md:border-b-0 md:border-r sm:p-6">
          <div className="mb-3 flex items-center justify-between"><label className="text-sm font-semibold">PDF file{tool.slug === "pdf-merge" ? "s" : ""}</label><button onClick={reset} className="flex items-center gap-1 text-xs text-zinc-500"><RotateCcw size={13} /> Reset</button></div>
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" multiple={tool.slug === "pdf-merge"} onChange={(event) => selectFiles(event.target.files)} className="hidden" />
          <button onClick={() => inputRef.current?.click()} className="flex h-36 w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 text-zinc-600 hover:border-zinc-400"><Upload size={22} /><span className="mt-2 text-sm font-semibold">{files.length ? `${files.length} PDF${files.length > 1 ? "s" : ""} selected` : "Choose PDF files"}</span></button>
          {tool.slug === "pdf-merge" && files.length > 1 && <div className="mt-3 space-y-2">{files.map((file, index) => <div key={`${file.name}-${index}`} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs"><strong>{index + 1}.</strong> {file.name}</div>)}</div>}
        </div>
        <div className="p-5 sm:p-6">
          {needsPageInput && <label className="mb-4 block text-xs font-semibold text-zinc-500">{tool.slug === "pdf-reorder" ? "Page order (e.g. 3,1,2)" : "Page numbers (e.g. 1,3-5; blank = all)"}<input value={pages} onChange={(event) => setPages(event.target.value)} placeholder={tool.slug === "pdf-reorder" ? "3,1,2" : "1,3-5"} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 px-3" /></label>}
          {tool.slug === "pdf-rotate" && <label className="mb-4 block text-xs font-semibold text-zinc-500">Rotation<select value={angle} onChange={(event) => setAngle(Number(event.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 px-3"><option value="90">90° clockwise</option><option value="180">180°</option><option value="270">270° clockwise</option></select></label>}
          {tool.slug === "pdf-watermark" && <label className="mb-4 block text-xs font-semibold text-zinc-500">Watermark text<input value={watermark} onChange={(event) => setWatermark(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 px-3" /></label>}
          {error && <p className="mb-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={16} />{error}</p>}
          {inspection && <pre className="mb-4 max-h-64 overflow-auto rounded-lg bg-zinc-50 p-3 text-xs whitespace-pre-wrap">{inspection}</pre>}
          <button onClick={processPdf} disabled={loading} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 text-sm font-semibold text-white disabled:opacity-60">{loading ? <LoaderCircle className="animate-spin" size={16} /> : null}{loading ? "Processing..." : "Process PDF"}</button>
          {(output || zipOutput) && <button onClick={download} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 text-sm font-semibold"><Download size={15} /> Download</button>}
        </div>
      </div>
    </div>
  );
}
