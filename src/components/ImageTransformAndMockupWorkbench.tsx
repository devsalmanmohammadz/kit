/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  FlipHorizontal,
  FlipVertical,
  RotateCw,
  Sparkles,
  Upload,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type { Tool } from "@/lib/tools";
import { createSamplePngBytes, detectImageSignature } from "@/lib/engines/image-binary";

export const TRANSFORM_MOCKUP_SLUGS = new Set([
  "image-viewer",
  "image-transform",
  "image-flip",
  "batch-rotate",
  "batch-crop",
  "image-border",
  "rounded-corners",
  "circle-crop",
  "browser-mockup",
  "macos-window-frame",
  "windows-window-frame",
  "phone-mockup",
  "laptop-mockup",
]);

const ASPECT_PRESETS: Array<{ id: string; label: string; ratio: number | null }> = [
  { id: "free", label: "Original", ratio: null },
  { id: "1:1", label: "1:1 Square", ratio: 1 },
  { id: "4:5", label: "4:5 Portrait", ratio: 4 / 5 },
  { id: "4:3", label: "4:3 Standard", ratio: 4 / 3 },
  { id: "16:9", label: "16:9 Wide", ratio: 16 / 9 },
  { id: "9:16", label: "9:16 Story", ratio: 9 / 16 },
  { id: "3:2", label: "3:2 Photo", ratio: 3 / 2 },
];

const BACKDROPS: Record<string, [string, string]> = {
  ocean: ["#0F172A", "#0284C7"],
  aurora: ["#1E1B4B", "#0D9488"],
  amber: ["#7C2D12", "#F59E0B"],
  slate: ["#18181B", "#52525B"],
  light: ["#E4E4E7", "#F4F4F5"],
};

interface LoadedFile {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
  bytes: number;
  image: HTMLImageElement;
}

function loadFileToLoaded(blob: Blob, name: string): Promise<LoadedFile> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      resolve({
        id: `${name}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        url,
        width: img.naturalWidth,
        height: img.naturalHeight,
        bytes: blob.size,
        image: img,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not decode ${name}.`));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime = "image/png", q = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Could not encode output image."))),
      mime,
      q,
    );
  });
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImageTransformAndMockupWorkbench({ tool }: { tool: Tool }) {
  const slug = tool.slug;
  const inputRef = useRef<HTMLInputElement>(null);

  const [files, setFiles] = useState<LoadedFile[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  // Viewer state
  const [zoom, setZoom] = useState(1);
  const [viewerAngle, setViewerAngle] = useState(0);

  // Transform / flip / batch rotate & crop state
  const [rotateDeg, setRotateDeg] = useState(slug === "batch-rotate" ? 90 : 0);
  const [flipH, setFlipH] = useState(slug === "image-flip");
  const [flipV, setFlipV] = useState(false);
  const [aspectId, setAspectId] = useState(slug === "batch-crop" ? "1:1" : "free");
  const [cropZoom, setCropZoom] = useState(100);

  // Border / rounded corners / circle crop state
  const [borderWidth, setBorderWidth] = useState(slug === "image-border" ? 28 : 0);
  const [borderColor, setBorderColor] = useState("#FFFFFF");
  const [cornerRadius, setCornerRadius] = useState(slug === "rounded-corners" ? 48 : 14);
  const [circleRingWidth, setCircleRingWidth] = useState(0);

  // Mockup state
  const [mockupTitle, setMockupTitle] = useState(
    slug === "browser-mockup" ? "https://allkit.local/workspace" : "ALLKIT Preview",
  );
  const [backdropKey, setBackdropKey] = useState("ocean");
  const [mockupPad, setMockupPad] = useState(56);
  const [darkChrome, setDarkChrome] = useState(true);

  // Output preview + verified metadata
  const [outputUrl, setOutputUrl] = useState("");
  const [outputMeta, setOutputMeta] = useState<{
    format: string;
    bytes: number;
    width: number;
    height: number;
    hasAlpha: boolean;
  } | null>(null);

  const isViewer = slug === "image-viewer";
  const isBatch = slug === "batch-rotate" || slug === "batch-crop" || slug === "image-transform";
  const isMockup =
    slug === "browser-mockup" ||
    slug === "macos-window-frame" ||
    slug === "windows-window-frame" ||
    slug === "phone-mockup" ||
    slug === "laptop-mockup";

  useEffect(() => {
    return () => {
      if (outputUrl) URL.revokeObjectURL(outputUrl);
    };
  }, [outputUrl]);

  // Keyboard navigation in Image Viewer
  useEffect(() => {
    if (!isViewer || files.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setActiveIdx((i) => (i + 1) % files.length);
      if (e.key === "ArrowLeft") setActiveIdx((i) => (i - 1 + files.length) % files.length);
      if (e.key === "+" || e.key === "=") setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)));
      if (e.key === "-") setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)));
      if (e.key === "0") {
        setZoom(1);
        setViewerAngle(0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isViewer, files.length]);

  const renderSingleToCanvas = useCallback(
    (item: LoadedFile): HTMLCanvasElement => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d")!;

      if (slug === "circle-crop") {
        const side = Math.min(item.width, item.height);
        canvas.width = side;
        canvas.height = side;
        ctx.clearRect(0, 0, side, side);
        ctx.save();
        ctx.beginPath();
        ctx.arc(side / 2, side / 2, side / 2 - circleRingWidth / 2, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        const sx = (item.width - side) / 2;
        const sy = (item.height - side) / 2;
        ctx.drawImage(item.image, sx, sy, side, side, 0, 0, side, side);
        ctx.restore();
        if (circleRingWidth > 0) {
          ctx.strokeStyle = borderColor;
          ctx.lineWidth = circleRingWidth;
          ctx.beginPath();
          ctx.arc(side / 2, side / 2, side / 2 - circleRingWidth / 2, 0, Math.PI * 2);
          ctx.stroke();
        }
        return canvas;
      }

      if (slug === "rounded-corners") {
        canvas.width = item.width;
        canvas.height = item.height;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        drawRoundedRectPath(ctx, 0, 0, canvas.width, canvas.height, cornerRadius);
        ctx.clip();
        ctx.drawImage(item.image, 0, 0);
        ctx.restore();
        return canvas;
      }

      if (slug === "image-border") {
        const bw = Math.max(0, borderWidth);
        canvas.width = item.width + bw * 2;
        canvas.height = item.height + bw * 2;
        ctx.fillStyle = borderColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (cornerRadius > 0) {
          ctx.save();
          drawRoundedRectPath(ctx, bw, bw, item.width, item.height, cornerRadius);
          ctx.clip();
          ctx.drawImage(item.image, bw, bw);
          ctx.restore();
        } else {
          ctx.drawImage(item.image, bw, bw);
        }
        return canvas;
      }

      if (isMockup) {
        const [c1, c2] = BACKDROPS[backdropKey] ?? BACKDROPS.ocean;
        const pad = mockupPad;

        if (slug === "phone-mockup") {
          const bezel = 18;
          const screenW = Math.min(440, item.width);
          const screenH = Math.round((screenW * Math.max(1.5, Math.min(2.2, item.height / item.width))));
          const phoneW = screenW + bezel * 2;
          const phoneH = screenH + bezel * 2;
          canvas.width = phoneW + pad * 2;
          canvas.height = phoneH + pad * 2;
          const bgGrad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
          bgGrad.addColorStop(0, c1);
          bgGrad.addColorStop(1, c2);
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          ctx.save();
          ctx.shadowColor = "rgba(0,0,0,0.42)";
          ctx.shadowBlur = 36;
          ctx.shadowOffsetY = 18;
          ctx.fillStyle = darkChrome ? "#18181B" : "#E4E4E7";
          drawRoundedRectPath(ctx, pad, pad, phoneW, phoneH, 46);
          ctx.fill();
          ctx.restore();

          // Screen clip
          ctx.save();
          drawRoundedRectPath(ctx, pad + bezel, pad + bezel, screenW, screenH, 32);
          ctx.clip();
          const scale = Math.max(screenW / item.width, screenH / item.height);
          const dw = item.width * scale;
          const dh = item.height * scale;
          ctx.drawImage(item.image, pad + bezel + (screenW - dw) / 2, pad + bezel + (screenH - dh) / 2, dw, dh);
          ctx.restore();

          // Top dynamic island pill
          ctx.fillStyle = "#09090B";
          drawRoundedRectPath(ctx, pad + phoneW / 2 - 44, pad + bezel + 10, 88, 22, 11);
          ctx.fill();
          return canvas;
        }

        if (slug === "laptop-mockup") {
          const bezel = 20;
          const screenW = Math.min(820, item.width);
          const screenH = Math.round((screenW * item.height) / item.width);
          const lidW = screenW + bezel * 2;
          const lidH = screenH + bezel * 2 + 10;
          const baseH = 26;
          const baseOverhang = 52;
          canvas.width = lidW + baseOverhang * 2 + pad * 2;
          canvas.height = lidH + baseH + pad * 2;
          const bgGrad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
          bgGrad.addColorStop(0, c1);
          bgGrad.addColorStop(1, c2);
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          const lidX = pad + baseOverhang;
          const lidY = pad;
          ctx.save();
          ctx.shadowColor = "rgba(0,0,0,0.38)";
          ctx.shadowBlur = 32;
          ctx.shadowOffsetY = 16;
          ctx.fillStyle = "#18181B";
          drawRoundedRectPath(ctx, lidX, lidY, lidW, lidH, 18);
          ctx.fill();
          ctx.restore();

          // Webcam dot
          ctx.fillStyle = "#3F3F46";
          ctx.beginPath();
          ctx.arc(lidX + lidW / 2, lidY + 11, 3.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.drawImage(item.image, lidX + bezel, lidY + bezel + 4, screenW, screenH);

          // Metallic base deck
          const deckGrad = ctx.createLinearGradient(pad, 0, pad + lidW + baseOverhang * 2, 0);
          deckGrad.addColorStop(0, "#A1A1AA");
          deckGrad.addColorStop(0.5, "#E4E4E7");
          deckGrad.addColorStop(1, "#A1A1AA");
          ctx.fillStyle = deckGrad;
          drawRoundedRectPath(ctx, pad, lidY + lidH - 2, lidW + baseOverhang * 2, baseH, 10);
          ctx.fill();
          ctx.fillStyle = "#71717A";
          drawRoundedRectPath(ctx, canvas.width / 2 - 44, lidY + lidH - 2, 88, 7, 3);
          ctx.fill();
          return canvas;
        }

        // Window / Browser mockups (macOS, Windows, Browser)
        const barH = slug === "browser-mockup" ? 48 : 38;
        const winW = item.width;
        const winH = item.height + barH;
        canvas.width = winW + pad * 2;
        canvas.height = winH + pad * 2;

        const bgGrad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        bgGrad.addColorStop(0, c1);
        bgGrad.addColorStop(1, c2);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.38)";
        ctx.shadowBlur = 34;
        ctx.shadowOffsetY = 18;
        ctx.fillStyle = darkChrome ? "#18181B" : "#F4F4F5";
        drawRoundedRectPath(ctx, pad, pad, winW, winH, 14);
        ctx.fill();
        ctx.restore();

        ctx.save();
        drawRoundedRectPath(ctx, pad, pad, winW, winH, 14);
        ctx.clip();

        // Top chrome bar
        ctx.fillStyle = darkChrome ? "#27272A" : "#E4E4E7";
        ctx.fillRect(pad, pad, winW, barH);

        if (slug === "windows-window-frame") {
          ctx.fillStyle = darkChrome ? "#F4F4F5" : "#18181B";
          ctx.font = "600 13px system-ui, -apple-system, sans-serif";
          ctx.textBaseline = "middle";
          ctx.fillText(mockupTitle, pad + 16, pad + barH / 2);

          // Minimize, Maximize, Close symbols
          const cy = pad + barH / 2;
          ctx.strokeStyle = darkChrome ? "#D4D4D8" : "#27272A";
          ctx.lineWidth = 1.5;
          // Min
          ctx.beginPath();
          ctx.moveTo(pad + winW - 92, cy);
          ctx.lineTo(pad + winW - 80, cy);
          ctx.stroke();
          // Max
          ctx.strokeRect(pad + winW - 60, cy - 5, 10, 10);
          // Close
          ctx.beginPath();
          ctx.moveTo(pad + winW - 28, cy - 5);
          ctx.lineTo(pad + winW - 18, cy + 5);
          ctx.moveTo(pad + winW - 18, cy - 5);
          ctx.lineTo(pad + winW - 28, cy + 5);
          ctx.stroke();
        } else {
          // macOS / Browser traffic lights
          const lights = ["#FF5F56", "#FFBD2E", "#27C93F"];
          lights.forEach((col, i) => {
            ctx.fillStyle = col;
            ctx.beginPath();
            ctx.arc(pad + 20 + i * 20, pad + barH / 2, 6, 0, Math.PI * 2);
            ctx.fill();
          });

          if (slug === "browser-mockup") {
            const urlW = Math.min(460, Math.max(180, winW - 190));
            const urlX = pad + (winW - urlW) / 2;
            ctx.fillStyle = darkChrome ? "#18181B" : "#FFFFFF";
            drawRoundedRectPath(ctx, urlX, pad + 10, urlW, barH - 20, 8);
            ctx.fill();
            ctx.fillStyle = darkChrome ? "#A1A1AA" : "#52525B";
            ctx.font = "12px system-ui, -apple-system, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(mockupTitle, urlX + urlW / 2, pad + barH / 2);
            ctx.textAlign = "left";
          } else {
            ctx.fillStyle = darkChrome ? "#D4D4D8" : "#27272A";
            ctx.font = "600 13px system-ui, -apple-system, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(mockupTitle, pad + winW / 2, pad + barH / 2);
            ctx.textAlign = "left";
          }
        }

        ctx.drawImage(item.image, pad, pad + barH, item.width, item.height);
        ctx.restore();
        return canvas;
      }

      // Transform / Flip / Batch Rotate / Batch Crop
      const preset = ASPECT_PRESETS.find((p) => p.id === aspectId);
      let srcW = item.width;
      let srcH = item.height;
      if (preset?.ratio) {
        if (srcW / srcH > preset.ratio) {
          srcW = Math.round(srcH * preset.ratio);
        } else {
          srcH = Math.round(srcW / preset.ratio);
        }
      }
      const zoomFactor = Math.max(0.2, Math.min(1, cropZoom / 100));
      srcW = Math.max(1, Math.round(srcW * zoomFactor));
      srcH = Math.max(1, Math.round(srcH * zoomFactor));
      const sx = Math.round((item.width - srcW) / 2);
      const sy = Math.round((item.height - srcH) / 2);

      const quarterTurn = rotateDeg === 90 || rotateDeg === 270;
      canvas.width = quarterTurn ? srcH : srcW;
      canvas.height = quarterTurn ? srcW : srcH;

      ctx.save();
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((rotateDeg * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(item.image, sx, sy, srcW, srcH, -srcW / 2, -srcH / 2, srcW, srcH);
      ctx.restore();
      return canvas;
    },
    [
      slug,
      circleRingWidth,
      borderColor,
      cornerRadius,
      borderWidth,
      isMockup,
      backdropKey,
      mockupPad,
      darkChrome,
      mockupTitle,
      aspectId,
      cropZoom,
      rotateDeg,
      flipH,
      flipV,
    ],
  );

  // Live preview render for non-viewer modes
  useEffect(() => {
    if (isViewer || files.length === 0) return;
    const active = files[Math.min(activeIdx, files.length - 1)];
    if (!active) return;
    let cancelled = false;

    const run = async () => {
      const canvas = renderSingleToCanvas(active);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      let hasAlpha = false;
      if (ctx) {
        const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 3; i < d.length; i += 16) {
          if (d[i] < 255) {
            hasAlpha = true;
            break;
          }
        }
      }
      const blob = await canvasToBlob(canvas, "image/png", 1);
      const sig = detectImageSignature(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
      if (cancelled) return;
      setOutputUrl(URL.createObjectURL(blob));
      setOutputMeta({
        format: sig.toUpperCase(),
        bytes: blob.size,
        width: canvas.width,
        height: canvas.height,
        hasAlpha,
      });
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [isViewer, files, activeIdx, renderSingleToCanvas]);

  const handleFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setError("");
    const loaded: LoadedFile[] = [];
    for (const file of Array.from(list)) {
      if (!file.type.startsWith("image/")) continue;
      loaded.push(await loadFileToLoaded(file, file.name));
    }
    if (!loaded.length) {
      setError("Please select valid image files.");
      return;
    }
    if (isBatch || isViewer) {
      setFiles((prev) => [...prev, ...loaded]);
    } else {
      setFiles([loaded[0]]);
      setActiveIdx(0);
    }
  };

  const handleLoadSample = async () => {
    setError("");
    if (isBatch || isViewer) {
      const b1 = new Blob([createSamplePngBytes("photo", 640, 420) as unknown as BlobPart], { type: "image/png" });
      const b2 = new Blob([createSamplePngBytes("photo-revised", 640, 420) as unknown as BlobPart], {
        type: "image/png",
      });
      setFiles([await loadFileToLoaded(b1, "sample-01.png"), await loadFileToLoaded(b2, "sample-02.png")]);
      setActiveIdx(0);
    } else {
      const b = new Blob([createSamplePngBytes("photo", 640, 420) as unknown as BlobPart], { type: "image/png" });
      setFiles([await loadFileToLoaded(b, "sample-screen.png")]);
      setActiveIdx(0);
    }
  };

  const downloadBatchZip = async () => {
    const zip = new JSZip();
    for (const f of files) {
      const canvas = renderSingleToCanvas(f);
      const blob = await canvasToBlob(canvas, "image/png", 1);
      zip.file(`${f.name.replace(/\.[^.]+$/, "")}-${slug}.png`, blob);
    }
    const zipBlob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-batch.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const activeFile = files[Math.min(activeIdx, Math.max(0, files.length - 1))];

  // --- IMAGE VIEWER ---
  if (isViewer) {
    return (
      <div className="space-y-5">
        {files.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 p-10 text-center dark:border-zinc-700 dark:bg-zinc-900/40">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => void handleFiles(e.target.files)}
              className="hidden"
            />
            <Upload className="mb-3 h-7 w-7 text-zinc-500" />
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Open one or more local images to inspect with zoom &amp; keyboard navigation
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Upload className="h-4 w-4 shrink-0" />
                <span>Open Images</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>Load Sample Gallery</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="text-xs text-zinc-700 dark:text-zinc-300">
                <strong>{activeFile.name}</strong> · {activeFile.width}×{activeFile.height} ·{" "}
                {formatBytes(activeFile.bytes)} ({activeIdx + 1}/{files.length})
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))}
                  className="rounded-md border border-zinc-200 p-1.5 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="min-w-12 text-center font-mono text-xs">{Math.round(zoom * 100)}%</span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}
                  className="rounded-md border border-zinc-200 p-1.5 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewerAngle((a) => (a + 90) % 360)}
                  className="rounded-md border border-zinc-200 p-1.5 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                  aria-label="Rotate preview"
                >
                  <RotateCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIdx((i) => (i - 1 + files.length) % files.length)}
                  disabled={files.length <= 1}
                  className="rounded-md border border-zinc-200 p-1.5 text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-300"
                  aria-label="Previous image"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIdx((i) => (i + 1) % files.length)}
                  disabled={files.length <= 1}
                  className="rounded-md border border-zinc-200 p-1.5 text-zinc-700 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-300"
                  aria-label="Next image"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex h-[480px] items-center justify-center overflow-auto rounded-xl border border-zinc-200 bg-zinc-950 p-4 dark:border-zinc-800">
              <img
                src={activeFile.url}
                alt={activeFile.name}
                style={{ transform: `scale(${zoom}) rotate(${viewerAngle}deg)` }}
                className="max-h-full max-w-full object-contain transition-transform duration-150"
              />
            </div>

            {files.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {files.map((f, idx) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`shrink-0 overflow-hidden rounded-lg border-2 ${
                      idx === activeIdx ? "border-zinc-950 dark:border-white" : "border-transparent opacity-65"
                    }`}
                  >
                    <img src={f.url} alt={f.name} className="h-14 w-20 object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // --- TRANSFORM / BORDER / CORNERS / CIRCLE / MOCKUPS ---
  return (
    <div className="space-y-6">
      {files.length === 0 ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
            dragging
              ? "border-zinc-950 bg-zinc-100 dark:border-white dark:bg-zinc-900"
              : "border-zinc-300 bg-zinc-50/70 dark:border-zinc-700 dark:bg-zinc-900/40"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple={isBatch}
            onChange={(e) => void handleFiles(e.target.files)}
            className="hidden"
          />
          <Upload className="mb-3 h-7 w-7 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Drop {isBatch ? "one or more images" : "a screenshot or photo"} here
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>{isBatch ? "Choose Images" : "Choose Image"}</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>Load Sample</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  {activeFile.name}
                </p>
                <p className="text-xs text-zinc-500">
                  {files.length > 1 ? `${files.length} images queued` : `${activeFile.width}×${activeFile.height} px`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFiles([]);
                  setOutputUrl("");
                  setOutputMeta(null);
                }}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Reset
              </button>
            </div>

            {/* Flip / Rotate / Batch Crop Controls */}
            {(slug === "image-flip" ||
              slug === "image-transform" ||
              slug === "batch-rotate" ||
              slug === "batch-crop") && (
              <div className="space-y-4">
                {(slug === "image-transform" || slug === "batch-rotate") && (
                  <div className="space-y-1.5">
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Rotation Angle</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[0, 90, 180, 270].map((deg) => (
                        <button
                          key={deg}
                          type="button"
                          onClick={() => setRotateDeg(deg)}
                          className={`rounded-md border py-1.5 text-xs font-medium ${
                            rotateDeg === deg
                              ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                              : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                          }`}
                        >
                          {deg}°
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {(slug === "image-flip" || slug === "image-transform") && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFlipH((v) => !v)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                        flipH
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      <FlipHorizontal className="h-3.5 w-3.5" />
                      Flip H
                    </button>
                    <button
                      type="button"
                      onClick={() => setFlipV((v) => !v)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium ${
                        flipV
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      <FlipVertical className="h-3.5 w-3.5" />
                      Flip V
                    </button>
                  </div>
                )}

                {(slug === "batch-crop" || slug === "image-transform") && (
                  <>
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Aspect Crop</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {ASPECT_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setAspectId(p.id)}
                            className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                              aspectId === p.id
                                ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                                : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                            }`}
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      <div className="flex justify-between">
                        <span>Center Crop Area</span>
                        <span>{cropZoom}%</span>
                      </div>
                      <input
                        type="range"
                        min={30}
                        max={100}
                        value={cropZoom}
                        onChange={(e) => setCropZoom(Number(e.target.value))}
                        className="w-full accent-zinc-900 dark:accent-zinc-100"
                      />
                    </label>
                  </>
                )}
              </div>
            )}

            {/* Border / Rounded Corners / Circle Crop Controls */}
            {slug === "image-border" && (
              <div className="space-y-4">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Border Width</span>
                    <span>{borderWidth} px</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={140}
                    value={borderWidth}
                    onChange={(e) => setBorderWidth(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Border Color</span>
                  <input
                    type="color"
                    value={borderColor}
                    onChange={(e) => setBorderColor(e.target.value)}
                    className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Inner Corner Radius</span>
                    <span>{cornerRadius} px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={cornerRadius}
                    onChange={(e) => setCornerRadius(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              </div>
            )}

            {slug === "rounded-corners" && (
              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span>Corner Radius (Transparent PNG)</span>
                  <span>{cornerRadius} px</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={240}
                  value={cornerRadius}
                  onChange={(e) => setCornerRadius(Number(e.target.value))}
                  className="w-full accent-zinc-900 dark:accent-zinc-100"
                />
              </label>
            )}

            {slug === "circle-crop" && (
              <div className="space-y-4">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Avatar Ring Width</span>
                    <span>{circleRingWidth} px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={36}
                    value={circleRingWidth}
                    onChange={(e) => setCircleRingWidth(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                {circleRingWidth > 0 && (
                  <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Ring Color</span>
                    <input
                      type="color"
                      value={borderColor}
                      onChange={(e) => setBorderColor(e.target.value)}
                      className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                    />
                  </label>
                )}
              </div>
            )}

            {/* Mockup Controls */}
            {isMockup && (
              <div className="space-y-4">
                {(slug === "browser-mockup" ||
                  slug === "macos-window-frame" ||
                  slug === "windows-window-frame") && (
                  <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>{slug === "browser-mockup" ? "Address Bar URL" : "Window Title"}</span>
                    <input
                      type="text"
                      value={mockupTitle}
                      onChange={(e) => setMockupTitle(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                  </label>
                )}
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Backdrop Gradient</span>
                  <div className="grid grid-cols-5 gap-1.5">
                    {Object.entries(BACKDROPS).map(([k, [c1, c2]]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setBackdropKey(k)}
                        aria-label={`${k} backdrop`}
                        className={`h-8 rounded-md border-2 ${
                          backdropKey === k ? "border-zinc-950 dark:border-white" : "border-transparent"
                        }`}
                        style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
                      />
                    ))}
                  </div>
                </div>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Canvas Padding</span>
                    <span>{mockupPad} px</span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={120}
                    value={mockupPad}
                    onChange={(e) => setMockupPad(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                {slug !== "laptop-mockup" && (
                  <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={darkChrome}
                      onChange={(e) => setDarkChrome(e.target.checked)}
                    />
                    <span>Dark frame chrome</span>
                  </label>
                )}
              </div>
            )}

            {outputMeta && (
              <div className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                Verified <strong>{outputMeta.format}</strong> · {outputMeta.width}×{outputMeta.height} ·{" "}
                {formatBytes(outputMeta.bytes)}
                {outputMeta.hasAlpha ? " · Alpha channel active" : ""}
              </div>
            )}

            {outputUrl && (
              <a
                href={outputUrl}
                download={`${activeFile.name.replace(/\.[^.]+$/, "")}-${slug}.png`}
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className="truncate">Download PNG</span>
              </a>
            )}

            {files.length > 1 && (
              <button
                type="button"
                onClick={downloadBatchZip}
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className="truncate">Download All {files.length} (ZIP)</span>
              </button>
            )}
          </div>

          {/* Preview Stage (checkerboard for alpha visibility) */}
          <div
            className="flex items-center justify-center overflow-auto rounded-xl border border-zinc-200 p-6 dark:border-zinc-800"
            style={{
              backgroundImage:
                "linear-gradient(45deg, rgba(161,161,170,0.18) 25%, transparent 25%), linear-gradient(-45deg, rgba(161,161,170,0.18) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(161,161,170,0.18) 75%), linear-gradient(-45deg, transparent 75%, rgba(161,161,170,0.18) 75%)",
              backgroundSize: "16px 16px",
              backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
            }}
          >
            {outputUrl && (
              <img
                src={outputUrl}
                alt="Transformed output preview"
                className="max-h-[540px] max-w-full rounded-sm object-contain"
              />
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
