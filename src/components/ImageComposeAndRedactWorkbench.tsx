/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import JSZip from "jszip";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Download,
  Grid2X2,
  RotateCcw,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  applyRegionRedactions,
  computeRgbaDiff,
  type RedactRect,
} from "@/lib/engines/image-pixels";
import { createSamplePngBytes, detectImageSignature } from "@/lib/engines/image-binary";

export const COMPOSE_REDACT_SLUGS = new Set([
  "image-redact",
  "image-pixelate",
  "image-split",
  "image-combine",
  "contact-sheet",
  "image-compare",
  "screenshot-stitch-vertical",
  "screenshot-stitch-horizontal",
]);

interface LoadedImg {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
  image: HTMLImageElement;
}

function loadBlobAsImage(blob: Blob, name: string): Promise<LoadedImg> {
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

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export default function ImageComposeAndRedactWorkbench({ tool }: { tool: Tool }) {
  const slug = tool.slug;
  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  // Redact / Pixelate state
  const [singleImg, setSingleImg] = useState<LoadedImg | null>(null);
  const [basePixels, setBasePixels] = useState<Uint8ClampedArray | null>(null);
  const [redactMode, setRedactMode] = useState<"blur" | "pixelate" | "solid">(
    slug === "image-pixelate" ? "pixelate" : "blur",
  );
  const [redactStrength, setRedactStrength] = useState(14);
  const [redactColor, setRedactColor] = useState("#09090B");
  const [rects, setRects] = useState<RedactRect[]>([]);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  // Split state
  const [splitRows, setSplitRows] = useState(2);
  const [splitCols, setSplitCols] = useState(2);
  const [splitTiles, setSplitTiles] = useState<Array<{ name: string; url: string; blob: Blob }>>([]);

  // Multi-image combine / stitch / contact sheet state
  const [items, setItems] = useState<LoadedImg[]>([]);
  const [direction, setDirection] = useState<"vertical" | "horizontal">(
    slug === "screenshot-stitch-horizontal" ? "horizontal" : "vertical",
  );
  const [gap, setGap] = useState(slug === "contact-sheet" ? 16 : 0);
  const [bgHex, setBgHex] = useState("#FFFFFF");
  const [sheetCols, setSheetCols] = useState(3);
  const [showCaptions, setShowCaptions] = useState(true);
  const [matchSize, setMatchSize] = useState(true);

  // Compare state
  const [compareA, setCompareA] = useState<LoadedImg | null>(null);
  const [compareB, setCompareB] = useState<LoadedImg | null>(null);
  const [compareView, setCompareView] = useState<"slider" | "diff">("slider");
  const [sliderPct, setSliderPct] = useState(50);
  const [diffThreshold, setDiffThreshold] = useState(20);
  const [diffResult, setDiffResult] = useState<{
    url: string;
    similarityPercent: number;
    diffPercent: number;
    diffPixels: number;
    totalPixels: number;
  } | null>(null);

  // Exported single output URL + verification badge
  const [outputUrl, setOutputUrl] = useState("");
  const [outputMeta, setOutputMeta] = useState<{
    format: string;
    bytes: number;
    width: number;
    height: number;
    name: string;
  } | null>(null);

  // Clean up object URLs on unmount
  useEffect(() => {
    return () => {
      if (outputUrl) URL.revokeObjectURL(outputUrl);
    };
  }, [outputUrl]);

  useEffect(() => {
    return () => {
      if (diffResult?.url) URL.revokeObjectURL(diffResult.url);
    };
  }, [diffResult]);

  useEffect(() => {
    return () => {
      splitTiles.forEach((t) => URL.revokeObjectURL(t.url));
    };
  }, [splitTiles]);

  const isRedact = slug === "image-redact" || slug === "image-pixelate";
  const isSplit = slug === "image-split";
  const isCompare = slug === "image-compare";
  const isMulti =
    slug === "image-combine" ||
    slug === "contact-sheet" ||
    slug === "screenshot-stitch-vertical" ||
    slug === "screenshot-stitch-horizontal";

  const loadSingleFile = useCallback(async (blob: Blob, name: string) => {
    setError("");
    try {
      const loaded = await loadBlobAsImage(blob, name);
      const canvas = document.createElement("canvas");
      canvas.width = loaded.width;
      canvas.height = loaded.height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas 2D unavailable.");
      ctx.drawImage(loaded.image, 0, 0);
      setBasePixels(new Uint8ClampedArray(ctx.getImageData(0, 0, loaded.width, loaded.height).data));
      setSingleImg(loaded);
      setRects([]);
      setSplitTiles([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open image.");
    }
  }, []);

  // Re-render redacted canvas whenever rects or basePixels change
  useEffect(() => {
    if (!isRedact || !singleImg || !basePixels || !canvasRef.current) return;
    let cancelled = false;
    const canvas = canvasRef.current;
    canvas.width = singleImg.width;
    canvas.height = singleImg.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const processed = applyRegionRedactions(basePixels, singleImg.width, singleImg.height, rects);
    ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), singleImg.width, singleImg.height), 0, 0);

    // Draw active drag preview box on top of canvas visually
    if (dragStart && dragCurrent) {
      const x = Math.min(dragStart.x, dragCurrent.x);
      const y = Math.min(dragStart.y, dragCurrent.y);
      const w = Math.abs(dragCurrent.x - dragStart.x);
      const h = Math.abs(dragCurrent.y - dragStart.y);
      ctx.save();
      ctx.strokeStyle = "#EF4444";
      ctx.lineWidth = Math.max(2, Math.round(singleImg.width / 250));
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x, y, w, h);
      ctx.restore();
    }

    // Export clean redacted image (without dashed overlay)
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = singleImg.width;
    exportCanvas.height = singleImg.height;
    const eCtx = exportCanvas.getContext("2d");
    if (eCtx) {
      eCtx.putImageData(new ImageData(new Uint8ClampedArray(processed), singleImg.width, singleImg.height), 0, 0);
      void canvasToBlob(exportCanvas, "image/png", 1).then(async (blob) => {
        const sig = detectImageSignature(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
        if (cancelled) return;
        setOutputUrl(URL.createObjectURL(blob));
        setOutputMeta({
          format: sig.toUpperCase(),
          bytes: blob.size,
          width: singleImg.width,
          height: singleImg.height,
          name: `${singleImg.name.replace(/\.[^.]+$/, "")}-${slug}.png`,
        });
      });
    }

    return () => {
      cancelled = true;
    };
  }, [isRedact, singleImg, basePixels, rects, dragStart, dragCurrent, slug]);

  // Re-render multi-image stitch or contact sheet
  useEffect(() => {
    if (!isMulti || items.length === 0) return;
    let cancelled = false;

    const renderMulti = async () => {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      if (slug === "contact-sheet") {
        const cols = Math.max(1, Math.min(8, sheetCols));
        const rows = Math.ceil(items.length / cols);
        const cellW = 360;
        const cellH = 260;
        const capH = showCaptions ? 28 : 0;
        canvas.width = cols * cellW + (cols + 1) * gap;
        canvas.height = rows * (cellH + capH) + (rows + 1) * gap;
        ctx.fillStyle = bgHex;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        items.forEach((item, i) => {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = gap + col * (cellW + gap);
          const y = gap + row * (cellH + capH + gap);
          const scale = Math.min(cellW / item.width, cellH / item.height);
          const dw = item.width * scale;
          const dh = item.height * scale;
          const dx = x + (cellW - dw) / 2;
          const dy = y + (cellH - dh) / 2;
          ctx.fillStyle = "rgba(0,0,0,0.04)";
          ctx.fillRect(x, y, cellW, cellH);
          ctx.drawImage(item.image, dx, dy, dw, dh);
          if (showCaptions) {
            ctx.fillStyle = "#3F3F46";
            ctx.font = "12px system-ui, -apple-system, sans-serif";
            ctx.textAlign = "center";
            ctx.fillText(item.name.slice(0, 32), x + cellW / 2, y + cellH + 18);
          }
        });
      } else {
        const dir =
          slug === "screenshot-stitch-horizontal"
            ? "horizontal"
            : slug === "screenshot-stitch-vertical"
              ? "vertical"
              : direction;

        if (dir === "vertical") {
          const targetW = matchSize ? Math.max(...items.map((i) => i.width)) : Math.max(...items.map((i) => i.width));
          const dims = items.map((i) => {
            const w = matchSize ? targetW : i.width;
            const h = matchSize ? Math.round((i.height * targetW) / i.width) : i.height;
            return { w, h };
          });
          canvas.width = targetW;
          canvas.height = dims.reduce((acc, d) => acc + d.h, 0) + gap * Math.max(0, items.length - 1);
          ctx.fillStyle = bgHex;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          let y = 0;
          items.forEach((item, i) => {
            const x = Math.round((canvas.width - dims[i].w) / 2);
            ctx.drawImage(item.image, x, y, dims[i].w, dims[i].h);
            y += dims[i].h + gap;
          });
        } else {
          const targetH = Math.max(...items.map((i) => i.height));
          const dims = items.map((i) => {
            const h = matchSize ? targetH : i.height;
            const w = matchSize ? Math.round((i.width * targetH) / i.height) : i.width;
            return { w, h };
          });
          canvas.width = dims.reduce((acc, d) => acc + d.w, 0) + gap * Math.max(0, items.length - 1);
          canvas.height = targetH;
          ctx.fillStyle = bgHex;
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          let x = 0;
          items.forEach((item, i) => {
            const y = Math.round((canvas.height - dims[i].h) / 2);
            ctx.drawImage(item.image, x, y, dims[i].w, dims[i].h);
            x += dims[i].w + gap;
          });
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
        name: `${slug}-output.png`,
      });
    };

    void renderMulti();
    return () => {
      cancelled = true;
    };
  }, [isMulti, items, slug, direction, gap, bgHex, sheetCols, showCaptions, matchSize]);

  // Compute pixel diff whenever compareA & compareB are loaded
  useEffect(() => {
    if (!isCompare || !compareA || !compareB) return;
    let cancelled = false;

    const runDiff = async () => {
      const w = Math.max(compareA.width, compareB.width);
      const h = Math.max(compareA.height, compareB.height);
      const cA = document.createElement("canvas");
      const cB = document.createElement("canvas");
      cA.width = w;
      cA.height = h;
      cB.width = w;
      cB.height = h;
      const ctxA = cA.getContext("2d", { willReadFrequently: true });
      const ctxB = cB.getContext("2d", { willReadFrequently: true });
      if (!ctxA || !ctxB) return;
      ctxA.drawImage(compareA.image, 0, 0, w, h);
      ctxB.drawImage(compareB.image, 0, 0, w, h);

      const metrics = computeRgbaDiff(
        ctxA.getImageData(0, 0, w, h).data,
        ctxB.getImageData(0, 0, w, h).data,
        diffThreshold,
      );

      const diffCanvas = document.createElement("canvas");
      diffCanvas.width = w;
      diffCanvas.height = h;
      const dCtx = diffCanvas.getContext("2d");
      if (!dCtx) return;
      dCtx.putImageData(new ImageData(new Uint8ClampedArray(metrics.diffRgba), w, h), 0, 0);
      const blob = await canvasToBlob(diffCanvas, "image/png", 1);
      if (cancelled) return;

      setDiffResult({
        url: URL.createObjectURL(blob),
        similarityPercent: metrics.similarityPercent,
        diffPercent: metrics.diffPercent,
        diffPixels: metrics.diffPixels,
        totalPixels: metrics.totalPixels,
      });
    };

    void runDiff();
    return () => {
      cancelled = true;
    };
  }, [isCompare, compareA, compareB, diffThreshold]);

  // Split image into grid tiles
  const runSplit = async () => {
    if (!singleImg) return;
    const tiles: Array<{ name: string; url: string; blob: Blob }> = [];
    const tileW = Math.floor(singleImg.width / splitCols);
    const tileH = Math.floor(singleImg.height / splitRows);
    const base = singleImg.name.replace(/\.[^.]+$/, "");

    for (let r = 0; r < splitRows; r++) {
      for (let c = 0; c < splitCols; c++) {
        const canvas = document.createElement("canvas");
        canvas.width = tileW;
        canvas.height = tileH;
        const ctx = canvas.getContext("2d");
        if (!ctx) continue;
        ctx.drawImage(singleImg.image, c * tileW, r * tileH, tileW, tileH, 0, 0, tileW, tileH);
        const blob = await canvasToBlob(canvas, "image/png", 1);
        tiles.push({
          name: `${base}-r${r + 1}-c${c + 1}.png`,
          url: URL.createObjectURL(blob),
          blob,
        });
      }
    }
    setSplitTiles(tiles);
  };

  const downloadSplitZip = async () => {
    if (splitTiles.length === 0) return;
    const zip = new JSZip();
    splitTiles.forEach((t) => zip.file(t.name, t.blob));
    const zipBlob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(singleImg?.name || "image").replace(/\.[^.]+$/, "")}-tiles.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Pointer coordinates on redaction canvas
  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * canvas.width),
      y: Math.round(((e.clientY - rect.top) / rect.height) * canvas.height),
    };
  };

  const handleLoadSample = async () => {
    setError("");
    if (isCompare) {
      const a = new Blob([createSamplePngBytes("photo", 560, 360) as unknown as BlobPart], { type: "image/png" });
      const b = new Blob([createSamplePngBytes("photo-revised", 560, 360) as unknown as BlobPart], {
        type: "image/png",
      });
      setCompareA(await loadBlobAsImage(a, "before-design.png"));
      setCompareB(await loadBlobAsImage(b, "after-design.png"));
    } else if (isMulti) {
      const b1 = new Blob([createSamplePngBytes("photo", 480, 300) as unknown as BlobPart], { type: "image/png" });
      const b2 = new Blob([createSamplePngBytes("photo-revised", 480, 300) as unknown as BlobPart], {
        type: "image/png",
      });
      const b3 = new Blob([createSamplePngBytes("white-logo", 480, 300) as unknown as BlobPart], { type: "image/png" });
      setItems([
        await loadBlobAsImage(b1, "screen-01.png"),
        await loadBlobAsImage(b2, "screen-02.png"),
        await loadBlobAsImage(b3, "screen-03.png"),
      ]);
    } else {
      const sample = new Blob([createSamplePngBytes("photo", 640, 420) as unknown as BlobPart], { type: "image/png" });
      await loadSingleFile(sample, "sample-photo.png");
    }
  };

  const handleMultiFiles = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    setError("");
    const loaded: LoadedImg[] = [];
    for (const file of Array.from(fileList)) {
      if (!file.type.startsWith("image/")) continue;
      loaded.push(await loadBlobAsImage(file, file.name));
    }
    if (!loaded.length) {
      setError("Please select valid image files.");
      return;
    }
    setItems((prev) => [...prev, ...loaded]);
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    setItems((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  // --- RENDER COMPARE TOOL ---
  if (isCompare) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-2">
          {(
            [
              ["Image A (Original)", compareA, setCompareA],
              ["Image B (Modified)", compareB, setCompareB],
            ] as const
          ).map(([label, img, setter]) => (
            <label
              key={label}
              className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 p-6 text-center hover:border-zinc-500 dark:border-zinc-700 dark:bg-zinc-900/40"
            >
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setter(await loadBlobAsImage(f, f.name));
                }}
              />
              {img ? (
                <div className="space-y-2">
                  <img src={img.url} alt={label} className="mx-auto max-h-36 rounded-lg border border-zinc-200 dark:border-zinc-800" />
                  <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                    {img.name} ({img.width}×{img.height})
                  </p>
                </div>
              ) : (
                <>
                  <Upload className="mb-2 h-6 w-6 text-zinc-400" />
                  <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">{label}</span>
                  <span className="mt-0.5 text-xs text-zinc-500">Click to select image</span>
                </>
              )}
            </label>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Sparkles className="h-4 w-4" />
            <span>Load Sample A &amp; B</span>
          </button>

          {compareA && compareB && (
            <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-950">
              {(
                [
                  ["slider", "Split Slider"],
                  ["diff", "Pixel Diff Heatmap"],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCompareView(mode)}
                  className={`rounded-md px-3 py-1 text-xs font-medium ${
                    compareView === mode
                      ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                      : "text-zinc-600 dark:text-zinc-400"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {compareA && compareB && diffResult && (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
                <div className="text-xs text-zinc-500">Visual Similarity</div>
                <div className="mt-1 text-xl font-semibold text-zinc-950 dark:text-zinc-50">
                  {diffResult.similarityPercent}%
                </div>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
                <div className="text-xs text-zinc-500">Changed Area</div>
                <div className="mt-1 text-xl font-semibold text-rose-600 dark:text-rose-400">
                  {diffResult.diffPercent}%
                </div>
              </div>
              <div className="rounded-lg border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
                <div className="text-xs text-zinc-500">Differing Pixels</div>
                <div className="mt-1 text-xl font-semibold text-zinc-950 dark:text-zinc-50">
                  {diffResult.diffPixels.toLocaleString()}
                </div>
              </div>
            </div>

            {compareView === "slider" ? (
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-100 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                <label className="flex items-center gap-3 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Image A</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={sliderPct}
                    onChange={(e) => setSliderPct(Number(e.target.value))}
                    className="flex-1 accent-zinc-900 dark:accent-zinc-100"
                  />
                  <span>Image B</span>
                </label>
                <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
                  <img src={compareB.url} alt="Image B" className="block max-h-[500px] w-auto" />
                  <img
                    src={compareA.url}
                    alt="Image A"
                    style={{ clipPath: `inset(0 ${100 - sliderPct}% 0 0)` }}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  />
                  <div
                    style={{ left: `${sliderPct}%` }}
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-100 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Tolerance</span>
                    <input
                      type="range"
                      min={2}
                      max={100}
                      value={diffThreshold}
                      onChange={(e) => setDiffThreshold(Number(e.target.value))}
                      className="w-36 accent-zinc-900 dark:accent-zinc-100"
                    />
                    <span>{diffThreshold}</span>
                  </label>
                  <a
                    href={diffResult.url}
                    download="image-diff-heatmap.png"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span>Download Diff PNG</span>
                  </a>
                </div>
                <img
                  src={diffResult.url}
                  alt="Pixel diff heatmap"
                  className="mx-auto max-h-[500px] rounded-lg border border-zinc-200 dark:border-zinc-800"
                />
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // --- RENDER MULTI-IMAGE STITCH / COMBINE / CONTACT SHEET ---
  if (isMulti) {
    return (
      <div className="space-y-6">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleMultiFiles(e.dataTransfer.files);
          }}
          className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            dragging
              ? "border-zinc-950 bg-zinc-100 dark:border-white dark:bg-zinc-900"
              : "border-zinc-300 bg-zinc-50/70 dark:border-zinc-700 dark:bg-zinc-900/40"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => void handleMultiFiles(e.target.files)}
            className="hidden"
          />
          <Upload className="mb-2 h-6 w-6 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Drop multiple images to {slug === "contact-sheet" ? "build a contact sheet" : "stitch together"}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>Add Images</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>Load 3 Sample Screens</span>
            </button>
          </div>
        </div>

        {items.length > 0 && (
          <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
            <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Sequence ({items.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setItems([]);
                    setOutputUrl("");
                    setOutputMeta(null);
                  }}
                  className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Clear All
                </button>
              </div>

              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center gap-2 rounded-lg border border-zinc-200 p-1.5 dark:border-zinc-800"
                  >
                    <img src={item.url} alt={item.name} className="h-9 w-9 shrink-0 rounded object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">{item.name}</p>
                      <p className="text-[11px] text-zinc-500">
                        {item.width}×{item.height}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, -1)}
                      disabled={idx === 0}
                      className="rounded p-1 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
                      aria-label="Move up"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, 1)}
                      disabled={idx === items.length - 1}
                      className="rounded p-1 text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800"
                      aria-label="Move down"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                      className="rounded p-1 text-zinc-500 hover:text-red-600"
                      aria-label="Remove"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {slug === "image-combine" && (
                <div className="grid grid-cols-2 gap-2">
                  {(["vertical", "horizontal"] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDirection(d)}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium capitalize ${
                        direction === d
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              )}

              {slug === "contact-sheet" ? (
                <>
                  <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <div className="flex justify-between">
                      <span>Columns</span>
                      <span>{sheetCols}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={6}
                      value={sheetCols}
                      onChange={(e) => setSheetCols(Number(e.target.value))}
                      className="w-full accent-zinc-900 dark:accent-zinc-100"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={showCaptions}
                      onChange={(e) => setShowCaptions(e.target.checked)}
                    />
                    <span>Show filename captions</span>
                  </label>
                </>
              ) : (
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={matchSize}
                    onChange={(e) => setMatchSize(e.target.checked)}
                  />
                  <span>Scale images to uniform edge width/height</span>
                </label>
              )}

              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Gap ({gap}px)</span>
                  <input
                    type="range"
                    min={0}
                    max={48}
                    value={gap}
                    onChange={(e) => setGap(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Backdrop</span>
                  <input
                    type="color"
                    value={bgHex}
                    onChange={(e) => setBgHex(e.target.value)}
                    className="h-8 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                  />
                </label>
              </div>

              {outputMeta && (
                <div className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  Verified <strong>{outputMeta.format}</strong> · {outputMeta.width}×{outputMeta.height} ·{" "}
                  {formatBytes(outputMeta.bytes)}
                </div>
              )}

              {outputUrl && outputMeta && (
                <a
                  href={outputUrl}
                  download={outputMeta.name}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span className="truncate">Download {outputMeta.name}</span>
                </a>
              )}
            </div>

            <div className="overflow-auto rounded-xl border border-zinc-200 bg-zinc-100 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
              {outputUrl && (
                <img
                  src={outputUrl}
                  alt="Combined output preview"
                  className="mx-auto max-h-[640px] w-auto rounded-lg border border-zinc-200 shadow-sm dark:border-zinc-800"
                />
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- RENDER SINGLE-IMAGE REDACT / PIXELATE / SPLIT ---
  return (
    <div className="space-y-6">
      {!singleImg ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void loadSingleFile(f, f.name);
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
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadSingleFile(f, f.name);
            }}
            className="hidden"
          />
          <Upload className="mb-3 h-7 w-7 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {isSplit
              ? "Drop an image to slice into equal grid tiles"
              : "Drop an image, then drag rectangles over sensitive areas to redact"}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>Choose Image</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>Load Sample Photo</span>
            </button>
          </div>
        </div>
      ) : isRedact ? (
        <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <span className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                {singleImg.name}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSingleImg(null);
                  setBasePixels(null);
                  setRects([]);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Redaction Style</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(["blur", "pixelate", "solid"] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setRedactMode(m)}
                    className={`rounded-md border px-2 py-1.5 text-xs font-medium capitalize ${
                      redactMode === m
                        ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                        : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {redactMode === "solid" ? (
              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <span>Fill Color</span>
                <input
                  type="color"
                  value={redactColor}
                  onChange={(e) => setRedactColor(e.target.value)}
                  className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                />
              </label>
            ) : (
              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span>{redactMode === "pixelate" ? "Block Size" : "Blur Strength"}</span>
                  <span>{redactStrength} px</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={36}
                  value={redactStrength}
                  onChange={(e) => setRedactStrength(Number(e.target.value))}
                  className="w-full accent-zinc-900 dark:accent-zinc-100"
                />
              </label>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                disabled={rects.length === 0}
                onClick={() => setRects((prev) => prev.slice(0, -1))}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo ({rects.length})
              </button>
              <button
                type="button"
                disabled={rects.length === 0}
                onClick={() => setRects([])}
                className="inline-flex items-center justify-center rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
              >
                Clear
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                setRects((prev) => [
                  ...prev,
                  {
                    x: Math.round(singleImg.width * 0.04),
                    y: Math.round(singleImg.height * 0.06),
                    width: Math.round(singleImg.width * 0.34),
                    height: Math.round(singleImg.height * 0.22),
                    mode: redactMode,
                    strength: redactStrength,
                    colorHex: redactColor,
                  },
                ])
              }
              className="w-full rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
            >
              Add Redaction Box (Quick)
            </button>

            {outputMeta && (
              <div className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                Destructively baked <strong>{outputMeta.format}</strong> · {formatBytes(outputMeta.bytes)}
              </div>
            )}

            {outputUrl && outputMeta && (
              <a
                href={outputUrl}
                download={outputMeta.name}
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className="truncate">Download Redacted PNG</span>
              </a>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Click and drag directly on the image to permanently redact any region.
            </p>
            <div className="overflow-auto rounded-xl border border-zinc-200 bg-zinc-100 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
              <canvas
                ref={canvasRef}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const pt = getCanvasCoords(e);
                  setDragStart(pt);
                  setDragCurrent(pt);
                }}
                onPointerMove={(e) => {
                  if (!dragStart) return;
                  setDragCurrent(getCanvasCoords(e));
                }}
                onPointerUp={(e) => {
                  if (!dragStart) return;
                  const end = getCanvasCoords(e);
                  const w = Math.abs(end.x - dragStart.x);
                  const h = Math.abs(end.y - dragStart.y);
                  if (w > 4 && h > 4) {
                    setRects((prev) => [
                      ...prev,
                      {
                        x: Math.min(dragStart.x, end.x),
                        y: Math.min(dragStart.y, end.y),
                        width: w,
                        height: h,
                        mode: redactMode,
                        strength: redactStrength,
                        colorHex: redactColor,
                      },
                    ]);
                  }
                  setDragStart(null);
                  setDragCurrent(null);
                }}
                className="mx-auto max-h-[540px] max-w-full cursor-crosshair touch-none rounded-lg border border-zinc-300 shadow-sm dark:border-zinc-700"
              />
            </div>
          </div>
        </div>
      ) : (
        /* IMAGE SPLIT GRID */
        <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <span className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                {singleImg.name}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSingleImg(null);
                  setSplitTiles([]);
                }}
                className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
              >
                Reset
              </button>
            </div>

            <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <div className="flex justify-between">
                <span>Rows</span>
                <span>{splitRows}</span>
              </div>
              <input
                type="range"
                min={1}
                max={6}
                value={splitRows}
                onChange={(e) => setSplitRows(Number(e.target.value))}
                className="w-full accent-zinc-900 dark:accent-zinc-100"
              />
            </label>

            <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <div className="flex justify-between">
                <span>Columns</span>
                <span>{splitCols}</span>
              </div>
              <input
                type="range"
                min={1}
                max={6}
                value={splitCols}
                onChange={(e) => setSplitCols(Number(e.target.value))}
                className="w-full accent-zinc-900 dark:accent-zinc-100"
              />
            </label>

            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Output: {splitRows * splitCols} tiles ({Math.floor(singleImg.width / splitCols)}×
              {Math.floor(singleImg.height / splitRows)} px each)
            </p>

            <button
              type="button"
              onClick={runSplit}
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Grid2X2 className="h-4 w-4 shrink-0" />
              <span>Slice Into {splitRows * splitCols} Tiles</span>
            </button>

            {splitTiles.length > 0 && (
              <button
                type="button"
                onClick={downloadSplitZip}
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className="truncate">Download All ({splitTiles.length} PNGs ZIP)</span>
              </button>
            )}
          </div>

          <div className="space-y-4">
            <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900">
              <img src={singleImg.url} alt="Split preview" className="block max-h-[420px] w-auto" />
              <div
                className="pointer-events-none absolute inset-0 grid"
                style={{
                  gridTemplateColumns: `repeat(${splitCols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${splitRows}, minmax(0, 1fr))`,
                }}
              >
                {Array.from({ length: splitRows * splitCols }).map((_, i) => (
                  <div key={i} className="border border-dashed border-white/80 shadow-[inset_0_0_0_1px_rgba(0,0,0,0.4)]" />
                ))}
              </div>
            </div>

            {splitTiles.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-3 md:grid-cols-4">
                {splitTiles.map((t) => (
                  <div
                    key={t.name}
                    className="space-y-1.5 rounded-lg border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <img src={t.url} alt={t.name} className="w-full rounded border border-zinc-200 dark:border-zinc-800" />
                    <a
                      href={t.url}
                      download={t.name}
                      className="flex items-center justify-between text-[11px] font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
                    >
                      <span className="truncate">{t.name}</span>
                      <Download className="h-3 w-3 shrink-0" />
                    </a>
                  </div>
                ))}
              </div>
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
