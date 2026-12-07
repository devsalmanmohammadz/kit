"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Upload, RotateCcw, AlertCircle, LoaderCircle } from "lucide-react";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import type { Tool } from "@/lib/tools";

type Processed = { blob: Blob; name: string; url: string };

const batchSlugs = new Set(["batch-resize", "batch-convert", "batch-compress", "batch-images"]);

export default function ImageWorkbench({ tool }: { tool: Tool }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState("");
  const [processed, setProcessed] = useState<Processed[]>([]);
  const [width, setWidth] = useState(1200);
  const [height, setHeight] = useState(800);
  const [quality, setQuality] = useState(82);
  const [format, setFormat] = useState("image/jpeg");
  const [angle, setAngle] = useState(90);
  const [cropPercent, setCropPercent] = useState(80);
  const [filter, setFilter] = useState("grayscale(0)");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [metadata, setMetadata] = useState<{ name: string; type: string; bytes: number; width: number; height: number } | null>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
      processed.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [preview, processed]);

  const selectFiles = (selected: FileList | null) => {
    if (!selected?.length) return;
    const valid = Array.from(selected).filter((file) => file.type.startsWith("image/"));
    if (!valid.length) {
      setError("Choose one or more valid image files.");
      return;
    }
    if (!batchSlugs.has(tool.slug) && valid.length > 1) {
      setError("This tool processes one image at a time.");
      return;
    }
    setError("");
    setFiles(valid);
    setProcessed([]);
    setPreview(URL.createObjectURL(valid[0]));
  };

  const loadImage = (file: File) => new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not decode ${file.name}.`));
    image.src = URL.createObjectURL(file);
  });

  const canvasBlob = (canvas: HTMLCanvasElement, mime: string, jpegQuality: number) =>
    new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (blob) => blob ? resolve(blob) : reject(new Error("The browser could not encode this image.")),
      mime,
      jpegQuality,
    ));

  const processOne = async (file: File, index = 0) => {
    const image = await loadImage(file);
    setMetadata({ name: file.name, type: file.type || "Unknown", bytes: file.size, width: image.naturalWidth, height: image.naturalHeight });
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available in this browser.");

    let outputWidth = image.naturalWidth;
    let outputHeight = image.naturalHeight;
    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = image.naturalWidth;
    let sourceHeight = image.naturalHeight;

    if (["image-resize", "image-compress", "image-optimizer", "batch-resize", "batch-convert", "batch-compress", "batch-images", "remove-metadata", "photo-editor", "screenshot-studio"].includes(tool.slug) && width > 0 && height > 0) {
      if (tool.slug === "image-resize" || tool.slug === "batch-resize") {
        outputWidth = width;
        outputHeight = height;
      } else if (tool.slug === "batch-images") {
        outputWidth = width;
        outputHeight = height;
      }
    }
    if (tool.slug === "image-crop") {
      const scale = cropPercent / 100;
      sourceWidth = image.naturalWidth * scale;
      sourceHeight = image.naturalHeight * scale;
      sourceX = (image.naturalWidth - sourceWidth) / 2;
      sourceY = (image.naturalHeight - sourceHeight) / 2;
      outputWidth = sourceWidth;
      outputHeight = sourceHeight;
    }

    const normalizedAngle = tool.slug === "image-rotate" ? angle : 0;
    const swap = normalizedAngle % 180 !== 0;
    canvas.width = swap ? outputHeight : outputWidth;
    canvas.height = swap ? outputWidth : outputHeight;
    context.filter = tool.slug === "photo-editor" || tool.slug === "image-effects" || tool.slug === "image-filters" ? filter : "none";
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(normalizedAngle * Math.PI / 180);
    context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, -outputWidth / 2, -outputHeight / 2, outputWidth, outputHeight);

    let mime = format;
    if (tool.slug === "grayscale-image" || tool.slug === "sepia-filter" || tool.slug === "invert-image") mime = "image/png";
    if (tool.slug === "jpg-to-png") mime = "image/png";
    if (tool.slug === "png-to-jpg") mime = "image/jpeg";
    if (tool.slug === "jpg-to-webp" || tool.slug === "png-to-webp") mime = "image/webp";
    if (tool.slug === "webp-to-jpg") mime = "image/jpeg";
    if (tool.slug === "webp-to-png") mime = "image/png";

    const blob = await canvasBlob(canvas, mime, quality / 100);
    const extension = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : mime === "image/jpeg" ? "jpg" : "png";
    const baseName = file.name.replace(/\.[^.]+$/, "") || `image-${index + 1}`;
    return { blob, name: `${baseName}-${tool.slug}.${extension}`, url: URL.createObjectURL(blob) };
  };

  const processImages = async () => {
    if (!files.length) {
      setError("Upload at least one image first.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      if (tool.slug === "images-to-pdf") {
        const pdf = await PDFDocument.create();
        for (const file of files) {
          const bytes = await file.arrayBuffer();
          const image = file.type === "image/png" ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
          const page = pdf.addPage([image.width, image.height]);
          page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
        }
        const bytes = await pdf.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
        setProcessed([{ blob, name: "images.pdf", url: URL.createObjectURL(blob) }]);
      } else if (tool.slug === "image-dimensions") {
        const image = await loadImage(files[0]);
        setMetadata({ name: files[0].name, type: files[0].type || "Unknown", bytes: files[0].size, width: image.naturalWidth, height: image.naturalHeight });
      } else {
        const results = [];
        for (let index = 0; index < files.length; index++) results.push(await processOne(files[index], index));
        setProcessed(results);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to process the image.");
    } finally {
      setLoading(false);
    }
  };

  const downloadAll = async () => {
    if (processed.length === 1) {
      const link = document.createElement("a");
      link.href = processed[0].url;
      link.download = processed[0].name;
      link.click();
      return;
    }
    const zip = new JSZip();
    processed.forEach((item) => zip.file(item.name, item.blob));
    const blob = await zip.generateAsync({ type: "blob" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "allkit-images.zip";
    link.click();
  };

  const reset = () => {
    processed.forEach((item) => URL.revokeObjectURL(item.url));
    if (preview) URL.revokeObjectURL(preview);
    setFiles([]);
    setPreview("");
    setProcessed([]);
    setMetadata(null);
    setError("");
  };

  const batch = batchSlugs.has(tool.slug);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm">
      <div className="grid gap-0 md:grid-cols-2">
        <div className="border-b border-zinc-200 p-5 md:border-b-0 md:border-r sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <label className="text-sm font-semibold">Source {batch ? "images" : "image"}</label>
            <button onClick={reset} className="flex items-center gap-1 text-xs text-zinc-500"><RotateCcw size={13} /> Reset</button>
          </div>
          <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp" multiple={batch || tool.slug === "images-to-pdf"} onChange={(event) => selectFiles(event.target.files)} className="hidden" />
          <button onClick={() => inputRef.current?.click()} className="flex h-36 w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 text-zinc-600 hover:border-zinc-400">
            <Upload size={22} />
            <span className="mt-2 text-sm font-semibold">{files.length ? `${files.length} image${files.length > 1 ? "s" : ""} selected` : "Choose image files"}</span>
          </button>
          {preview && <img src={preview} alt="Original preview" className="mt-4 max-h-64 w-full rounded-lg border border-zinc-200 object-contain" />}
        </div>
        <div className="p-5 sm:p-6">
          <p className="mb-3 text-sm font-semibold">Settings</p>
          {["image-resize", "batch-resize", "batch-images"].includes(tool.slug) && <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-zinc-500">Width<input type="number" min="1" max="10000" value={width} onChange={(event) => setWidth(Number(event.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 px-3" /></label>
            <label className="text-xs font-semibold text-zinc-500">Height<input type="number" min="1" max="10000" value={height} onChange={(event) => setHeight(Number(event.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 px-3" /></label>
          </div>}
          {["image-compress", "image-optimizer", "batch-compress", "batch-convert", "photo-editor", "image-convert", "jpg-to-png", "png-to-jpg", "jpg-to-webp", "png-to-webp", "webp-to-jpg", "webp-to-png"].includes(tool.slug) && <label className="block text-xs font-semibold text-zinc-500">Quality: {quality}%<input type="range" min="10" max="100" value={quality} onChange={(event) => setQuality(Number(event.target.value))} className="mt-2 w-full" /></label>}
          {["image-convert", "batch-convert", "batch-images"].includes(tool.slug) && <label className="mt-3 block text-xs font-semibold text-zinc-500">Format<select value={format} onChange={(event) => setFormat(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 px-3"><option value="image/jpeg">JPEG</option><option value="image/png">PNG</option><option value="image/webp">WebP</option></select></label>}
          {tool.slug === "image-crop" && <label className="block text-xs font-semibold text-zinc-500">Crop size: {cropPercent}%<input type="range" min="10" max="100" value={cropPercent} onChange={(event) => setCropPercent(Number(event.target.value))} className="mt-2 w-full" /></label>}
          {tool.slug === "image-rotate" && <label className="block text-xs font-semibold text-zinc-500">Rotation<select value={angle} onChange={(event) => setAngle(Number(event.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 px-3"><option value="90">90 degrees clockwise</option><option value="180">180 degrees</option><option value="270">270 degrees clockwise</option></select></label>}
          {["photo-editor", "image-filters", "image-effects"].includes(tool.slug) && <label className="block text-xs font-semibold text-zinc-500">Filter<select value={filter} onChange={(event) => setFilter(event.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 px-3"><option value="grayscale(1)">Grayscale</option><option value="sepia(1)">Sepia</option><option value="invert(1)">Invert</option><option value="contrast(1.4)">High contrast</option><option value="grayscale(0)">Original</option></select></label>}
          {metadata && <div className="mt-4 rounded-lg bg-zinc-50 p-3 text-xs text-zinc-600"><p><strong>File:</strong> {metadata.name}</p><p><strong>Dimensions:</strong> {metadata.width} × {metadata.height}</p><p><strong>Size:</strong> {(metadata.bytes / 1024).toFixed(1)} KB</p><p><strong>Type:</strong> {metadata.type}</p></div>}
          {error && <p className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={16} />{error}</p>}
          <button onClick={processImages} disabled={loading} className="mt-5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 text-sm font-semibold text-white disabled:opacity-60">{loading ? <LoaderCircle className="animate-spin" size={16} /> : null}{loading ? "Processing..." : "Process image"}</button>
        </div>
      </div>
      {processed.length > 0 && <div className="border-t border-zinc-200 p-5 sm:p-6">
        <div className="mb-3 flex items-center justify-between"><p className="text-sm font-semibold">{processed.length} result{processed.length > 1 ? "s" : ""}</p><button onClick={downloadAll} className="flex h-9 items-center gap-2 rounded-lg border border-zinc-200 px-3 text-sm font-semibold"><Download size={14} /> Download {processed.length > 1 ? "ZIP" : ""}</button></div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{processed.slice(0, 8).map((item) => <img key={item.url} src={item.url} alt={item.name} className="h-32 w-full rounded-lg border border-zinc-200 object-contain" />)}</div>
      </div>}
    </div>
  );
}
