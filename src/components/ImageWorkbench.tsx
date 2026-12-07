"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Copy, Download, LoaderCircle, RotateCcw, Upload } from "lucide-react";
import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import type { Tool } from "@/lib/tools";
import { copyToClipboard } from "@/lib/clipboard";
import ImageEffectsWorkbench, { EFFECTS_SLUGS } from "@/components/ImageEffectsWorkbench";
import ImageComposeAndRedactWorkbench, { COMPOSE_REDACT_SLUGS } from "@/components/ImageComposeAndRedactWorkbench";
import ImageTransformAndMockupWorkbench, { TRANSFORM_MOCKUP_SLUGS } from "@/components/ImageTransformAndMockupWorkbench";
import ImageFormatAndIconsWorkbench, { FORMAT_ICONS_SLUGS } from "@/components/ImageFormatAndIconsWorkbench";
import ImageMatteAndTextWorkbench, { MATTE_TEXT_SLUGS } from "@/components/ImageMatteAndTextWorkbench";
import ImageBackgroundGenWorkbench, { BACKGROUND_GEN_SLUGS } from "@/components/ImageBackgroundGenWorkbench";

type Processed = { blob: Blob; name: string; url: string; width?: number; height?: number };

const MULTI_FILE_SLUGS = new Set([
  "batch-resize", "batch-convert", "batch-compress", "batch-images", "images-to-pdf",
]);

const SOCIAL_PRESETS: Record<string, { label: string; w: number; h: number }> = {
  "ig-post": { label: "Instagram Post (1080×1080)", w: 1080, h: 1080 },
  "ig-story": { label: "Instagram Story (1080×1920)", w: 1080, h: 1920 },
  "x-post": { label: "X / Twitter Post (1200×675)", w: 1200, h: 675 },
  "linkedin": { label: "LinkedIn Share (1200×627)", w: 1200, h: 627 },
  "yt-thumb": { label: "YouTube Thumbnail (1280×720)", w: 1280, h: 720 },
};

const STUDIO_GRADIENTS: Record<string, [string, string]> = {
  ocean: ["#1D4ED8", "#0EA5E9"],
  slate: ["#0F172A", "#334155"],
  emerald: ["#047857", "#14B8A6"],
  amber: ["#B45309", "#F59E0B"],
  rose: ["#BE123C", "#FB7185"],
};

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function hasExifMarker(bytes: Uint8Array): boolean {
  if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return false;
  for (let i = 2; i < Math.min(bytes.length - 4, 65536); i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xe1) return true;
  }
  return false;
}

export default function ImageWorkbench({ tool }: { tool: Tool }) {
  if (EFFECTS_SLUGS.has(tool.slug)) return <ImageEffectsWorkbench tool={tool} />;
  if (COMPOSE_REDACT_SLUGS.has(tool.slug)) return <ImageComposeAndRedactWorkbench tool={tool} />;
  if (TRANSFORM_MOCKUP_SLUGS.has(tool.slug)) return <ImageTransformAndMockupWorkbench tool={tool} />;
  if (FORMAT_ICONS_SLUGS.has(tool.slug)) return <ImageFormatAndIconsWorkbench tool={tool} />;
  if (MATTE_TEXT_SLUGS.has(tool.slug)) return <ImageMatteAndTextWorkbench tool={tool} />;
  if (BACKGROUND_GEN_SLUGS.has(tool.slug)) return <ImageBackgroundGenWorkbench tool={tool} />;
  return <CoreImageWorkbench tool={tool} />;
}

function CoreImageWorkbench({ tool }: { tool: Tool }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState("");
  const [processed, setProcessed] = useState<Processed[]>([]);
  const [width, setWidth] = useState(1200);
  const [height, setHeight] = useState(800);
  const [quality, setQuality] = useState(82);
  const [format, setFormat] = useState("image/jpeg");
  const [angle, setAngle] = useState(90);
  const [cropPercent, setCropPercent] = useState(80);
  const [filter, setFilter] = useState("grayscale(0)");
  const [watermarkText, setWatermarkText] = useState("ALLKIT");
  const [socialPreset, setSocialPreset] = useState("ig-post");
  // Screenshot studio settings
  const [studioBg, setStudioBg] = useState("ocean");
  const [studioPad, setStudioPad] = useState(48);
  const [studioRadius, setStudioRadius] = useState(16);
  const [studioChrome, setStudioChrome] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedHex, setCopiedHex] = useState("");
  const [palette, setPalette] = useState<string[]>([]);
  const [metadata, setMetadata] = useState<{
    name: string;
    type: string;
    bytes: number;
    width: number;
    height: number;
    aspect: string;
    megapixels: string;
    exifPresent: boolean;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  useEffect(() => {
    return () => {
      processed.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [processed]);

  const loadImage = (file: File) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Could not decode ${file.name}.`));
      };
      image.src = url;
    });

  const canvasBlob = (canvas: HTMLCanvasElement, mime: string, q: number) =>
    new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("The browser could not encode this image."))),
        mime,
        q,
      ),
    );

  const selectFiles = async (selected: FileList | null) => {
    if (!selected?.length) return;
    const valid = Array.from(selected).filter((file) => file.type.startsWith("image/"));
    if (!valid.length) {
      setError("Choose one or more valid image files (PNG, JPEG, WebP, GIF, BMP).");
      return;
    }
    if (!MULTI_FILE_SLUGS.has(tool.slug) && valid.length > 1) {
      setError("This tool processes one image at a time.");
      return;
    }
    setError("");
    setFiles(valid);
    setProcessed([]);
    setPalette([]);
    setPreview(URL.createObjectURL(valid[0]));

    try {
      const img = await loadImage(valid[0]);
      const buf = new Uint8Array(await valid[0].slice(0, 65536).arrayBuffer());
      const g = gcd(img.naturalWidth, img.naturalHeight);
      setWidth(img.naturalWidth);
      setHeight(img.naturalHeight);
      setMetadata({
        name: valid[0].name,
        type: valid[0].type || "Unknown",
        bytes: valid[0].size,
        width: img.naturalWidth,
        height: img.naturalHeight,
        aspect: `${img.naturalWidth / g}:${img.naturalHeight / g}`,
        megapixels: `${((img.naturalWidth * img.naturalHeight) / 1e6).toFixed(2)} MP`,
        exifPresent: hasExifMarker(buf),
      });
    } catch {
      // Handled during processing if needed
    }
  };

  const extractDominantColors = async (file: File): Promise<string[]> => {
    const img = await loadImage(file);
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");
    ctx.drawImage(img, 0, 0, 64, 64);
    const data = ctx.getImageData(0, 0, 64, 64).data;
    const buckets = new Map<string, number>();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const r = Math.round(data[i] / 24) * 24;
      const g = Math.round(data[i + 1] / 24) * 24;
      const b = Math.round(data[i + 2] / 24) * 24;
      const hex = `#${[r, g, b].map((v) => Math.min(255, v).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
      buckets.set(hex, (buckets.get(hex) ?? 0) + 1);
    }
    return [...buckets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([hex]) => hex);
  };

  const renderScreenshotStudio = async (file: File): Promise<Processed> => {
    const img = await loadImage(file);
    const topBar = studioChrome ? 36 : 0;
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth + studioPad * 2;
    canvas.height = img.naturalHeight + studioPad * 2 + topBar;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable.");

    const [c1, c2] = STUDIO_GRADIENTS[studioBg] || STUDIO_GRADIENTS.ocean;
    const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const frameX = studioPad;
    const frameY = studioPad;
    const frameW = img.naturalWidth;
    const frameH = img.naturalHeight + topBar;

    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.35)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 18;
    ctx.fillStyle = "#18181b";
    ctx.beginPath();
    ctx.roundRect(frameX, frameY, frameW, frameH, studioRadius);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(frameX, frameY, frameW, frameH, studioRadius);
    ctx.clip();

    if (studioChrome) {
      ctx.fillStyle = "#27272a";
      ctx.fillRect(frameX, frameY, frameW, topBar);
      const dots = ["#ef4444", "#f59e0b", "#22c55e"];
      dots.forEach((color, idx) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(frameX + 20 + idx * 18, frameY + topBar / 2, 5.5, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.drawImage(img, frameX, frameY + topBar, img.naturalWidth, img.naturalHeight);
    ctx.restore();

    const blob = await canvasBlob(canvas, "image/png", 1);
    const baseName = file.name.replace(/\.[^.]+$/, "") || "screenshot";
    return { blob, name: `${baseName}-studio.png`, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height };
  };

  const processOne = async (file: File, index = 0): Promise<Processed> => {
    if (tool.slug === "screenshot-studio") return renderScreenshotStudio(file);

    const image = await loadImage(file);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is not available in this browser.");

    let outputWidth = image.naturalWidth;
    let outputHeight = image.naturalHeight;
    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = image.naturalWidth;
    let sourceHeight = image.naturalHeight;

    if (["image-resize", "batch-resize", "batch-images"].includes(tool.slug) && width > 0 && height > 0) {
      outputWidth = width;
      outputHeight = height;
    } else if (tool.slug === "social-image-resizer") {
      const preset = SOCIAL_PRESETS[socialPreset] || SOCIAL_PRESETS["ig-post"];
      outputWidth = preset.w;
      outputHeight = preset.h;
    } else if (tool.slug === "image-crop") {
      const scale = cropPercent / 100;
      sourceWidth = image.naturalWidth * scale;
      sourceHeight = image.naturalHeight * scale;
      sourceX = (image.naturalWidth - sourceWidth) / 2;
      sourceY = (image.naturalHeight - sourceHeight) / 2;
      outputWidth = Math.round(sourceWidth);
      outputHeight = Math.round(sourceHeight);
    }

    const normalizedAngle = tool.slug === "image-rotate" ? angle : 0;
    const swap = normalizedAngle % 180 !== 0;
    canvas.width = swap ? outputHeight : outputWidth;
    canvas.height = swap ? outputWidth : outputHeight;

    let activeFilter = "none";
    if (tool.slug === "grayscale-image") activeFilter = "grayscale(1)";
    else if (tool.slug === "sepia-filter") activeFilter = "sepia(1)";
    else if (tool.slug === "invert-image") activeFilter = "invert(1)";
    else if (["photo-editor", "image-effects", "image-filters"].includes(tool.slug)) activeFilter = filter;

    context.filter = activeFilter;
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((normalizedAngle * Math.PI) / 180);
    context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, -outputWidth / 2, -outputHeight / 2, outputWidth, outputHeight);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.filter = "none";

    if (tool.slug === "image-watermark" && watermarkText.trim()) {
      const fontSize = Math.max(20, Math.round(canvas.width / 18));
      context.font = `700 ${fontSize}px sans-serif`;
      context.fillStyle = "rgba(255, 255, 255, 0.55)";
      context.strokeStyle = "rgba(0, 0, 0, 0.35)";
      context.lineWidth = Math.max(2, fontSize / 16);
      context.textAlign = "right";
      context.textBaseline = "bottom";
      context.strokeText(watermarkText.trim(), canvas.width - 24, canvas.height - 20);
      context.fillText(watermarkText.trim(), canvas.width - 24, canvas.height - 20);
    }

    let mime = format;
    if (["remove-metadata", "exif-remover"].includes(tool.slug)) {
      mime = file.type === "image/png" || file.type === "image/webp" ? file.type : "image/jpeg";
    }
    if (["grayscale-image", "sepia-filter", "invert-image", "jpg-to-png", "webp-to-png"].includes(tool.slug)) mime = "image/png";
    if (["png-to-jpg", "webp-to-jpg"].includes(tool.slug)) mime = "image/jpeg";
    if (["jpg-to-webp", "png-to-webp"].includes(tool.slug)) mime = "image/webp";

    const blob = await canvasBlob(canvas, mime, quality / 100);
    const extension = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
    const baseName = file.name.replace(/\.[^.]+$/, "") || `image-${index + 1}`;
    return { blob, name: `${baseName}-${tool.slug}.${extension}`, url: URL.createObjectURL(blob), width: canvas.width, height: canvas.height };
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
          let embedded;
          if (file.type === "image/png") {
            embedded = await pdf.embedPng(await file.arrayBuffer());
          } else if (file.type === "image/jpeg") {
            embedded = await pdf.embedJpg(await file.arrayBuffer());
          } else {
            // Canvas PNG fallback for WebP/GIF/BMP
            const img = await loadImage(file);
            const c = document.createElement("canvas");
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            c.getContext("2d")?.drawImage(img, 0, 0);
            const pngBlob = await canvasBlob(c, "image/png", 1);
            embedded = await pdf.embedPng(await pngBlob.arrayBuffer());
          }
          const page = pdf.addPage([embedded.width, embedded.height]);
          page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
        }
        const bytes = await pdf.save();
        const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
        setProcessed([{ blob, name: "allkit-images.pdf", url: URL.createObjectURL(blob) }]);
      } else if (["image-metadata", "image-dimensions", "exif-viewer"].includes(tool.slug)) {
        // Inspection-only: metadata is already extracted accurately without re-encoding
        const img = await loadImage(files[0]);
        const buf = new Uint8Array(await files[0].slice(0, 65536).arrayBuffer());
        const g = gcd(img.naturalWidth, img.naturalHeight);
        setMetadata({
          name: files[0].name,
          type: files[0].type || "Unknown",
          bytes: files[0].size,
          width: img.naturalWidth,
          height: img.naturalHeight,
          aspect: `${img.naturalWidth / g}:${img.naturalHeight / g}`,
          megapixels: `${((img.naturalWidth * img.naturalHeight) / 1e6).toFixed(2)} MP`,
          exifPresent: hasExifMarker(buf),
        });
      } else if (tool.slug === "color-extractor" || tool.slug === "image-palette") {
        setPalette(await extractDominantColors(files[0]));
      } else {
        const results: Processed[] = [];
        for (let i = 0; i < files.length; i++) results.push(await processOne(files[i], i));
        setProcessed(results);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to process the image.");
    } finally {
      setLoading(false);
    }
  };

  const downloadAll = async () => {
    if (!processed.length) return;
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
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "allkit-images.zip";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const reset = () => {
    processed.forEach((item) => URL.revokeObjectURL(item.url));
    if (preview) URL.revokeObjectURL(preview);
    setFiles([]);
    setPreview("");
    setProcessed([]);
    setMetadata(null);
    setPalette([]);
    setError("");
  };

  const isMulti = MULTI_FILE_SLUGS.has(tool.slug);
  const isInspectOnly = ["image-metadata", "image-dimensions", "exif-viewer"].includes(tool.slug);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="grid md:grid-cols-2">
        <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 md:border-b-0 md:border-r sm:p-6">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Source {isMulti ? "images" : "image"}</span>
            <button type="button" onClick={reset} className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white">
              <RotateCcw size={13} /> Reset
            </button>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp"
            multiple={isMulti}
            onChange={(e) => selectFiles(e.target.files)}
            className="hidden"
          />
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
                {files.length ? `${files.length} image${files.length > 1 ? "s" : ""} selected` : "Drop image(s) or click to browse"}
              </span>
              <span className="mt-1 text-xs text-zinc-500">PNG, JPEG, WebP, GIF, BMP</span>
            </button>
          </div>
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={preview} alt="Original preview" className="mt-4 max-h-64 w-full rounded-lg border border-zinc-200 bg-zinc-50 object-contain dark:border-zinc-800 dark:bg-zinc-950" />
          )}
        </div>

        <div className="space-y-4 p-5 sm:p-6">
          <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{isInspectOnly ? "Image inspection" : "Settings"}</p>

          {["image-resize", "batch-resize", "batch-images"].includes(tool.slug) && (
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Width (px)
                <input type="number" min={1} max={10000} value={width} onChange={(e) => setWidth(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Height (px)
                <input type="number" min={1} max={10000} value={height} onChange={(e) => setHeight(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
            </div>
          )}

          {tool.slug === "social-image-resizer" && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Platform preset
              <select value={socialPreset} onChange={(e) => setSocialPreset(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                {Object.entries(SOCIAL_PRESETS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </label>
          )}

          {tool.slug === "screenshot-studio" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {Object.entries(STUDIO_GRADIENTS).map(([name, [c1, c2]]) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => setStudioBg(name)}
                    aria-label={`Select ${name} gradient`}
                    className={`size-8 rounded-lg border-2 ${studioBg === name ? "border-zinc-950 dark:border-white" : "border-transparent"}`}
                    style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
                  />
                ))}
              </div>
              <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">Padding: {studioPad}px<input type="range" min={16} max={120} value={studioPad} onChange={(e) => setStudioPad(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">Corner radius: {studioRadius}px<input type="range" min={0} max={36} value={studioRadius} onChange={(e) => setStudioRadius(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300"><input type="checkbox" checked={studioChrome} onChange={(e) => setStudioChrome(e.target.checked)} /> Include window title bar</label>
            </div>
          )}

          {tool.slug === "image-watermark" && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Watermark text
              <input value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
          )}

          {["image-compress", "image-optimizer", "batch-compress", "batch-convert", "photo-editor", "image-convert", "png-to-jpg", "jpg-to-webp", "png-to-webp", "webp-to-jpg"].includes(tool.slug) && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Quality: {quality}%
              <input type="range" min={10} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="mt-2 w-full" />
            </label>
          )}

          {["image-convert", "batch-convert", "batch-images", "image-compress", "image-optimizer"].includes(tool.slug) && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Output format
              <select value={format} onChange={(e) => setFormat(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                <option value="image/jpeg">JPEG</option>
                <option value="image/png">PNG</option>
                <option value="image/webp">WebP</option>
              </select>
            </label>
          )}

          {tool.slug === "image-crop" && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Center crop area: {cropPercent}%
              <input type="range" min={10} max={100} value={cropPercent} onChange={(e) => setCropPercent(Number(e.target.value))} className="mt-2 w-full" />
            </label>
          )}

          {tool.slug === "image-rotate" && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Rotation
              <select value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                <option value={90}>90° clockwise</option>
                <option value={180}>180°</option>
                <option value={270}>270° clockwise</option>
              </select>
            </label>
          )}

          {["photo-editor", "image-filters", "image-effects"].includes(tool.slug) && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Visual filter
              <select value={filter} onChange={(e) => setFilter(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                <option value="grayscale(0)">Original</option>
                <option value="grayscale(1)">Grayscale</option>
                <option value="sepia(1)">Sepia</option>
                <option value="invert(1)">Invert</option>
                <option value="contrast(1.35)">High contrast</option>
                <option value="saturate(1.5)">Vivid saturation</option>
                <option value="blur(2px)">Soft blur</option>
              </select>
            </label>
          )}

          {metadata && (
            <dl className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
              <div><dt className="text-zinc-500">Dimensions</dt><dd className="font-mono font-semibold tabular-nums">{metadata.width} × {metadata.height}</dd></div>
              <div><dt className="text-zinc-500">Aspect / MP</dt><dd className="font-mono font-semibold tabular-nums">{metadata.aspect} ({metadata.megapixels})</dd></div>
              <div><dt className="text-zinc-500">File size</dt><dd className="font-mono font-semibold tabular-nums">{(metadata.bytes / 1024).toFixed(1)} KB</dd></div>
              <div><dt className="text-zinc-500">MIME / EXIF</dt><dd className="font-mono font-semibold">{metadata.type} {metadata.exifPresent ? "· EXIF detected" : ""}</dd></div>
            </dl>
          )}

          {error && (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}

          {!isInspectOnly && (
            <button
              type="button"
              onClick={processImages}
              disabled={loading}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {loading && <LoaderCircle className="animate-spin" size={16} />}
              {loading ? "Processing..." : tool.slug === "color-extractor" || tool.slug === "image-palette" ? "Extract palette" : tool.slug === "images-to-pdf" ? "Create PDF" : "Process image"}
            </button>
          )}
        </div>
      </div>

      {palette.length > 0 && (
        <div className="border-t border-zinc-200 p-5 dark:border-zinc-800 sm:p-6">
          <p className="mb-3 text-sm font-semibold">Extracted palette</p>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
            {palette.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => { void copyToClipboard(hex); setCopiedHex(hex); window.setTimeout(() => setCopiedHex(""), 1500); }}
                className="overflow-hidden rounded-xl border border-zinc-200 text-left dark:border-zinc-800"
              >
                <div className="h-16 w-full" style={{ backgroundColor: hex }} />
                <div className="flex items-center justify-between px-2.5 py-2 font-mono text-xs">
                  <span>{hex}</span>
                  {copiedHex === hex ? <Check size={12} /> : <Copy size={12} />}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {processed.length > 0 && (
        <div className="border-t border-zinc-200 p-5 dark:border-zinc-800 sm:p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">
              {processed.length} result{processed.length > 1 ? "s" : ""}{" "}
              <span className="font-mono text-xs font-normal text-zinc-500">
                ({(processed.reduce((sum, p) => sum + p.blob.size, 0) / 1024).toFixed(1)} KB)
              </span>
            </p>
            <button
              type="button"
              onClick={downloadAll}
              className="flex h-9 items-center gap-2 rounded-lg border border-zinc-200 px-3.5 text-sm font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              <Download size={14} /> Download {processed.length > 1 ? "ZIP" : processed[0].name.endsWith(".pdf") ? "PDF" : "image"}
            </button>
          </div>
          {!processed[0].name.endsWith(".pdf") && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {processed.slice(0, 8).map((item) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={item.url} src={item.url} alt={item.name} className="h-32 w-full rounded-lg border border-zinc-200 bg-zinc-50 object-contain dark:border-zinc-800 dark:bg-zinc-950" />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
