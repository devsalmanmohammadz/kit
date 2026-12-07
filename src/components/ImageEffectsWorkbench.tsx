/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Download, Eye, RotateCcw, Sparkles, Upload } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  applyBoxBlur,
  applyColorBlindness,
  applyColorize,
  applyDuotone,
  applyEmboss,
  applyFilmGrain,
  applyGamma,
  applyHalftone,
  applyHueShift,
  applyPencilSketch,
  applyPixelArt,
  applyPosterize,
  applySharpen,
  applySobelEdges,
  applySolarize,
  applyThreshold,
  applyVignette,
  hexToRgb,
  rgbToHex,
  simulateColorBlindnessRgb,
  type ColorBlindnessType,
} from "@/lib/engines/image-pixels";
import { createSamplePngBytes, detectImageSignature } from "@/lib/engines/image-binary";

export const EFFECTS_SLUGS = new Set([
  "duotone-generator",
  "posterize-image",
  "threshold-image",
  "emboss-image",
  "edge-detection",
  "photo-to-sketch",
  "halftone-generator",
  "pixel-art-maker",
  "colorize-image",
  "vignette-effect",
  "film-grain",
  "blur-image",
  "sharpen-image",
  "gamma-correction",
  "hue-shift",
  "solarize-image",
  "image-color-blindness",
  "color-blindness-simulator",
]);

const CVD_TYPES: Array<{ id: ColorBlindnessType; label: string; note: string }> = [
  { id: "protanopia", label: "Protanopia", note: "Red-blind (L-cone deficiency)" },
  { id: "deuteranopia", label: "Deuteranopia", note: "Green-blind (M-cone deficiency)" },
  { id: "tritanopia", label: "Tritanopia", note: "Blue-yellow blind (S-cone deficiency)" },
  { id: "achromatopsia", label: "Achromatopsia", note: "Complete monochrome vision" },
];

const DUOTONE_PRESETS = [
  { label: "Cyan Midnight", shadow: "#0F172A", highlight: "#38BDF8" },
  { label: "Ember Violet", shadow: "#2E1065", highlight: "#FB923C" },
  { label: "Emerald Noir", shadow: "#052E16", highlight: "#34D399" },
  { label: "Crimson Cream", shadow: "#450A0A", highlight: "#FDE68A" },
];

const DEFAULT_SWATCHES = ["#E11D48", "#16A34A", "#2563EB", "#F59E0B", "#7C3AED"];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function loadFileToImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("The browser could not decode this image file."));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(`Browser could not encode ${mime}.`))),
      mime,
      quality,
    );
  });
}

export default function ImageEffectsWorkbench({ tool }: { tool: Tool }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [sourceName, setSourceName] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceSize, setSourceSize] = useState({ width: 0, height: 0 });
  const [sourcePixels, setSourcePixels] = useState<Uint8ClampedArray | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  // Compare & export state
  const [compareMode, setCompareMode] = useState<"split" | "side-by-side" | "result">("split");
  const [splitPos, setSplitPos] = useState(50);
  const [exportFormat, setExportFormat] = useState<"image/png" | "image/jpeg" | "image/webp">("image/png");
  const [exportQuality, setExportQuality] = useState(90);

  // Per-tool filter parameters
  const [shadowHex, setShadowHex] = useState("#0F172A");
  const [highlightHex, setHighlightHex] = useState("#38BDF8");
  const [intensity, setIntensity] = useState(100);
  const [levels, setLevels] = useState(5);
  const [threshold, setThreshold] = useState(128);
  const [invertFlag, setInvertFlag] = useState(false);
  const [strength, setStrength] = useState(1.2);
  const [grayscaleFlag, setGrayscaleFlag] = useState(false);
  const [blurRadius, setBlurRadius] = useState(5);
  const [sketchDarkness, setSketchDarkness] = useState(1.2);
  const [cellSize, setCellSize] = useState(8);
  const [halftoneMode, setHalftoneMode] = useState<"mono" | "color">("mono");
  const [bgHex, setBgHex] = useState("#FFFFFF");
  const [inkHex, setInkHex] = useState("#111827");
  const [blockSize, setBlockSize] = useState(10);
  const [colorSteps, setColorSteps] = useState(8);
  const [tintHex, setTintHex] = useState("#0EA5E9");
  const [vignetteRadius, setVignetteRadius] = useState(72);
  const [grainAmount, setGrainAmount] = useState(32);
  const [grainMono, setGrainMono] = useState(true);
  const [grainSeed, setGrainSeed] = useState(42);
  const [gammaVal, setGammaVal] = useState(1.4);
  const [hueDeg, setHueDeg] = useState(120);
  const [cvdType, setCvdType] = useState<ColorBlindnessType>("deuteranopia");
  const [swatches, setSwatches] = useState<string[]>(DEFAULT_SWATCHES);

  // Rendered output preview + verified download info
  const [outputUrl, setOutputUrl] = useState("");
  const [verifiedInfo, setVerifiedInfo] = useState<{
    format: string;
    mime: string;
    bytes: number;
    width: number;
    height: number;
  } | null>(null);
  const [cvdGridUrls, setCvdGridUrls] = useState<Record<ColorBlindnessType, string> | null>(null);

  const isCvdTool = tool.slug === "image-color-blindness" || tool.slug === "color-blindness-simulator";

  // Revoke object URLs on unmount/change
  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (outputUrl) URL.revokeObjectURL(outputUrl);
    };
  }, [outputUrl]);

  useEffect(() => {
    return () => {
      if (cvdGridUrls) {
        Object.values(cvdGridUrls).forEach((u) => URL.revokeObjectURL(u));
      }
    };
  }, [cvdGridUrls]);

  const loadBlob = useCallback(async (blob: Blob, name: string) => {
    setError("");
    try {
      const img = await loadFileToImage(blob);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas 2D context is unavailable.");
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);

      const previewBlob = await canvasToBlob(canvas, "image/png", 1);
      setSourceUrl(URL.createObjectURL(previewBlob));
      setSourceName(name);
      setSourceSize({ width: w, height: h });
      setSourcePixels(new Uint8ClampedArray(imgData.data));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load image.");
    }
  }, []);

  const handleLoadSample = useCallback(async () => {
    const pngBytes = createSamplePngBytes("photo", 640, 420);
    const blob = new Blob([pngBytes as unknown as BlobPart], { type: "image/png" });
    await loadBlob(blob, "sample-landscape.png");
  }, [loadBlob]);

  const handleFileChange = (list: FileList | null) => {
    const file = list?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(file.name)) {
      setError("Please select a valid image file (PNG, JPG, WebP, GIF, BMP, or SVG).");
      return;
    }
    void loadBlob(file, file.name);
  };

  // Compute filtered RGBA pixels purely via our DSP engine
  const processedPixels = useMemo(() => {
    if (!sourcePixels || sourceSize.width === 0 || sourceSize.height === 0) return null;
    const { width, height } = sourceSize;
    switch (tool.slug) {
      case "duotone-generator":
        return applyDuotone(sourcePixels, shadowHex, highlightHex, intensity / 100);
      case "posterize-image":
        return applyPosterize(sourcePixels, levels);
      case "threshold-image":
        return applyThreshold(sourcePixels, threshold, invertFlag);
      case "emboss-image":
        return applyEmboss(sourcePixels, width, height, strength, grayscaleFlag);
      case "edge-detection":
        return applySobelEdges(sourcePixels, width, height, threshold, invertFlag);
      case "photo-to-sketch":
        return applyPencilSketch(sourcePixels, width, height, blurRadius, sketchDarkness);
      case "halftone-generator":
        return applyHalftone(sourcePixels, width, height, cellSize, halftoneMode, bgHex, inkHex);
      case "pixel-art-maker":
        return applyPixelArt(sourcePixels, width, height, blockSize, colorSteps);
      case "colorize-image":
        return applyColorize(sourcePixels, tintHex, intensity / 100);
      case "vignette-effect":
        return applyVignette(sourcePixels, width, height, intensity / 100, vignetteRadius / 100);
      case "film-grain":
        return applyFilmGrain(sourcePixels, grainAmount, grainMono, grainSeed);
      case "blur-image":
        return applyBoxBlur(applyBoxBlur(sourcePixels, width, height, blurRadius), width, height, blurRadius);
      case "sharpen-image":
        return applySharpen(sourcePixels, width, height, strength);
      case "gamma-correction":
        return applyGamma(sourcePixels, gammaVal);
      case "hue-shift":
        return applyHueShift(sourcePixels, hueDeg);
      case "solarize-image":
        return applySolarize(sourcePixels, threshold);
      case "image-color-blindness":
      case "color-blindness-simulator":
        return applyColorBlindness(sourcePixels, cvdType);
      default:
        return sourcePixels;
    }
  }, [
    sourcePixels,
    sourceSize,
    tool.slug,
    shadowHex,
    highlightHex,
    intensity,
    levels,
    threshold,
    invertFlag,
    strength,
    grayscaleFlag,
    blurRadius,
    sketchDarkness,
    cellSize,
    halftoneMode,
    bgHex,
    inkHex,
    blockSize,
    colorSteps,
    tintHex,
    vignetteRadius,
    grainAmount,
    grainMono,
    grainSeed,
    gammaVal,
    hueDeg,
    cvdType,
  ]);

  // Encode processed RGBA to verified Blob for preview + download
  useEffect(() => {
    if (!processedPixels || sourceSize.width === 0 || sourceSize.height === 0) return;
    let cancelled = false;

    const encode = async () => {
      const canvas = document.createElement("canvas");
      canvas.width = sourceSize.width;
      canvas.height = sourceSize.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      if (exportFormat === "image/jpeg") {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      const imgData = new ImageData(new Uint8ClampedArray(processedPixels), sourceSize.width, sourceSize.height);
      ctx.putImageData(imgData, 0, 0);

      const blob = await canvasToBlob(canvas, exportFormat, exportQuality / 100);
      const header = new Uint8Array(await blob.slice(0, 32).arrayBuffer());
      const sig = detectImageSignature(header);
      if (cancelled) return;

      setOutputUrl(URL.createObjectURL(blob));
      setVerifiedInfo({
        format: sig.toUpperCase(),
        mime: blob.type || exportFormat,
        bytes: blob.size,
        width: sourceSize.width,
        height: sourceSize.height,
      });

      // For CVD tools, also render all 4 types in a contact grid
      if (isCvdTool && sourcePixels) {
        const urls = {} as Record<ColorBlindnessType, string>;
        for (const item of CVD_TYPES) {
          const simPixels = applyColorBlindness(sourcePixels, item.id);
          const simCanvas = document.createElement("canvas");
          simCanvas.width = sourceSize.width;
          simCanvas.height = sourceSize.height;
          const simCtx = simCanvas.getContext("2d");
          if (simCtx) {
            simCtx.putImageData(new ImageData(new Uint8ClampedArray(simPixels), sourceSize.width, sourceSize.height), 0, 0);
            const simBlob = await canvasToBlob(simCanvas, "image/png", 1);
            urls[item.id] = URL.createObjectURL(simBlob);
          }
        }
        if (!cancelled) {
          setCvdGridUrls(urls);
        } else {
          Object.values(urls).forEach((u) => URL.revokeObjectURL(u));
        }
      }
    };

    void encode();
    return () => {
      cancelled = true;
    };
  }, [processedPixels, sourceSize, exportFormat, exportQuality, isCvdTool, sourcePixels]);

  const downloadFilename = useMemo(() => {
    const ext = exportFormat === "image/jpeg" ? "jpg" : exportFormat === "image/webp" ? "webp" : "png";
    const base = (sourceName || "image").replace(/\.[^.]+$/, "");
    return `${base}-${tool.slug}.${ext}`;
  }, [sourceName, tool.slug, exportFormat]);

  const resetAll = () => {
    setSourceName("");
    setSourceUrl("");
    setSourceSize({ width: 0, height: 0 });
    setSourcePixels(null);
    setOutputUrl("");
    setVerifiedInfo(null);
    setCvdGridUrls(null);
    setError("");
  };

  return (
    <div className="space-y-6">
      {/* Upload / Sample drop zone */}
      {!sourcePixels ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFileChange(e.dataTransfer.files);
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
            onChange={(e) => handleFileChange(e.target.files)}
            className="hidden"
          />
          <Upload className="mb-3 h-7 w-7 text-zinc-500 dark:text-zinc-400" />
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Drop an image here or choose a local file
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            100% browser-local pixel processing — PNG, JPEG, WebP, GIF, BMP, SVG. Nothing is uploaded.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>Choose Image</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>Load Sample Photo</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
          {/* Controls Panel */}
          <div className="space-y-5 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between gap-2 border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                  {sourceName}
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {sourceSize.width} × {sourceSize.height} px
                </p>
              </div>
              <button
                type="button"
                onClick={resetAll}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>

            {/* Tool-specific controls */}
            {tool.slug === "duotone-generator" && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Shadow</span>
                    <input
                      type="color"
                      value={shadowHex}
                      onChange={(e) => setShadowHex(e.target.value)}
                      className="h-10 w-full cursor-pointer rounded border border-zinc-300 bg-transparent p-1 dark:border-zinc-700"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Highlight</span>
                    <input
                      type="color"
                      value={highlightHex}
                      onChange={(e) => setHighlightHex(e.target.value)}
                      className="h-10 w-full cursor-pointer rounded border border-zinc-300 bg-transparent p-1 dark:border-zinc-700"
                    />
                  </label>
                </div>
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Presets</span>
                  <div className="grid grid-cols-2 gap-2">
                    {DUOTONE_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setShadowHex(p.shadow);
                          setHighlightHex(p.highlight);
                        }}
                        className="flex items-center gap-2 rounded-md border border-zinc-200 px-2.5 py-1.5 text-left text-xs text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      >
                        <span
                          className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/15"
                          style={{ background: `linear-gradient(135deg, ${p.shadow} 50%, ${p.highlight} 50%)` }}
                        />
                        <span className="truncate">{p.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Intensity</span>
                    <span>{intensity}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={intensity}
                    onChange={(e) => setIntensity(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              </div>
            )}

            {tool.slug === "posterize-image" && (
              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span>Color Levels per Channel</span>
                  <span>{levels}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={24}
                  value={levels}
                  onChange={(e) => setLevels(Number(e.target.value))}
                  className="w-full accent-zinc-900 dark:accent-zinc-100"
                />
              </label>
            )}

            {(tool.slug === "threshold-image" || tool.slug === "edge-detection" || tool.slug === "solarize-image") && (
              <div className="space-y-4">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>{tool.slug === "edge-detection" ? "Edge Sensitivity" : "Threshold"}</span>
                    <span>{threshold}</span>
                  </div>
                  <input
                    type="range"
                    min={tool.slug === "edge-detection" ? 5 : 10}
                    max={tool.slug === "edge-detection" ? 180 : 245}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                {tool.slug !== "solarize-image" && (
                  <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={invertFlag}
                      onChange={(e) => setInvertFlag(e.target.checked)}
                      className="rounded border-zinc-300"
                    />
                    <span>Invert black and white output</span>
                  </label>
                )}
              </div>
            )}

            {(tool.slug === "emboss-image" || tool.slug === "sharpen-image") && (
              <div className="space-y-4">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Strength</span>
                    <span>{strength.toFixed(1)}×</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={3}
                    step={0.1}
                    value={strength}
                    onChange={(e) => setStrength(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                {tool.slug === "emboss-image" && (
                  <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={grayscaleFlag}
                      onChange={(e) => setGrayscaleFlag(e.target.checked)}
                    />
                    <span>Grayscale stone relief</span>
                  </label>
                )}
              </div>
            )}

            {(tool.slug === "blur-image" || tool.slug === "photo-to-sketch") && (
              <div className="space-y-4">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>{tool.slug === "photo-to-sketch" ? "Stroke Spread" : "Blur Radius"}</span>
                    <span>{blurRadius} px</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={24}
                    value={blurRadius}
                    onChange={(e) => setBlurRadius(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                {tool.slug === "photo-to-sketch" && (
                  <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <div className="flex justify-between">
                      <span>Pencil Darkness</span>
                      <span>{sketchDarkness.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={2.2}
                      step={0.05}
                      value={sketchDarkness}
                      onChange={(e) => setSketchDarkness(Number(e.target.value))}
                      className="w-full accent-zinc-900 dark:accent-zinc-100"
                    />
                  </label>
                )}
              </div>
            )}

            {tool.slug === "halftone-generator" && (
              <div className="space-y-4">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Dot Pitch</span>
                    <span>{cellSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={24}
                    value={cellSize}
                    onChange={(e) => setCellSize(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["mono", "color"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setHalftoneMode(m)}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium capitalize ${
                        halftoneMode === m
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                      }`}
                    >
                      {m === "mono" ? "Monochrome Ink" : "Color Dots"}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Paper</span>
                    <input
                      type="color"
                      value={bgHex}
                      onChange={(e) => setBgHex(e.target.value)}
                      className="h-9 w-full rounded border border-zinc-300 bg-transparent p-1 dark:border-zinc-700"
                    />
                  </label>
                  {halftoneMode === "mono" && (
                    <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      <span>Ink</span>
                      <input
                        type="color"
                        value={inkHex}
                        onChange={(e) => setInkHex(e.target.value)}
                        className="h-9 w-full rounded border border-zinc-300 bg-transparent p-1 dark:border-zinc-700"
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            {tool.slug === "pixel-art-maker" && (
              <div className="space-y-4">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Pixel Block Size</span>
                    <span>{blockSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={40}
                    value={blockSize}
                    onChange={(e) => setBlockSize(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Palette Quantization</span>
                    <span>{colorSteps} steps/ch</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={24}
                    value={colorSteps}
                    onChange={(e) => setColorSteps(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              </div>
            )}

            {tool.slug === "colorize-image" && (
              <div className="space-y-4">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Tint Color</span>
                  <input
                    type="color"
                    value={tintHex}
                    onChange={(e) => setTintHex(e.target.value)}
                    className="h-10 w-full rounded border border-zinc-300 bg-transparent p-1 dark:border-zinc-700"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Tint Mix</span>
                    <span>{intensity}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={intensity}
                    onChange={(e) => setIntensity(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              </div>
            )}

            {tool.slug === "vignette-effect" && (
              <div className="space-y-4">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Darkening Strength</span>
                    <span>{intensity}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={intensity}
                    onChange={(e) => setIntensity(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Clear Center Radius</span>
                    <span>{vignetteRadius}%</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={92}
                    value={vignetteRadius}
                    onChange={(e) => setVignetteRadius(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              </div>
            )}

            {tool.slug === "film-grain" && (
              <div className="space-y-4">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Grain Amount</span>
                    <span>{grainAmount}</span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={110}
                    value={grainAmount}
                    onChange={(e) => setGrainAmount(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={grainMono}
                    onChange={(e) => setGrainMono(e.target.checked)}
                  />
                  <span>Monochrome silver-halide grain</span>
                </label>
                <button
                  type="button"
                  onClick={() => setGrainSeed((s) => s + 17)}
                  className="w-full rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
                >
                  Reseed Grain Pattern (#{grainSeed})
                </button>
              </div>
            )}

            {tool.slug === "gamma-correction" && (
              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span>Gamma Value</span>
                  <span>{gammaVal.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={3.5}
                  step={0.05}
                  value={gammaVal}
                  onChange={(e) => setGammaVal(Number(e.target.value))}
                  className="w-full accent-zinc-900 dark:accent-zinc-100"
                />
              </label>
            )}

            {tool.slug === "hue-shift" && (
              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span>Hue Rotation</span>
                  <span>{hueDeg}°</span>
                </div>
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={hueDeg}
                  onChange={(e) => setHueDeg(Number(e.target.value))}
                  className="w-full accent-zinc-900 dark:accent-zinc-100"
                />
              </label>
            )}

            {isCvdTool && (
              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Vision Profile (Machado 2009)
                </span>
                <div className="space-y-1.5">
                  {CVD_TYPES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCvdType(item.id)}
                      className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                        cvdType === item.id
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200 text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
                      }`}
                    >
                      <div className="text-xs font-semibold">{item.label}</div>
                      <div className="text-[11px] opacity-75">{item.note}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Export format & Download */}
            <div className="space-y-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["image/png", "PNG"],
                    ["image/jpeg", "JPG"],
                    ["image/webp", "WebP"],
                  ] as const
                ).map(([mime, label]) => (
                  <button
                    key={mime}
                    type="button"
                    onClick={() => setExportFormat(mime)}
                    className={`rounded-md border px-2 py-1.5 text-xs font-medium ${
                      exportFormat === mime
                        ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                        : "border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {exportFormat !== "image/png" && (
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Quality</span>
                    <span>{exportQuality}%</span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={100}
                    value={exportQuality}
                    onChange={(e) => setExportQuality(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              )}

              {verifiedInfo && (
                <div className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  Verified <strong>{verifiedInfo.format}</strong> · {verifiedInfo.width}×{verifiedInfo.height} ·{" "}
                  {formatBytes(verifiedInfo.bytes)}
                </div>
              )}

              {outputUrl && (
                <a
                  href={outputUrl}
                  download={downloadFilename}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    Download {exportFormat === "image/jpeg" ? "JPG" : exportFormat === "image/webp" ? "WebP" : "PNG"}
                  </span>
                </a>
              )}
            </div>
          </div>

          {/* Preview Canvas Area */}
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-950">
                {(
                  [
                    ["split", "Split Before / After"],
                    ["side-by-side", "Side by Side"],
                    ["result", "Processed Only"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCompareMode(mode)}
                    className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                      compareMode === mode
                        ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                        : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-50"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {compareMode === "split" && (
                <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <span>Reveal</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={splitPos}
                    onChange={(e) => setSplitPos(Number(e.target.value))}
                    className="w-28 accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              )}
            </div>

            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
              {compareMode === "side-by-side" ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Original</div>
                    <img src={sourceUrl} alt="Original" className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800" />
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Processed</div>
                    {outputUrl && (
                      <img src={outputUrl} alt="Processed" className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800" />
                    )}
                  </div>
                </div>
              ) : compareMode === "result" ? (
                outputUrl && (
                  <img
                    src={outputUrl}
                    alt="Processed image"
                    className="mx-auto max-h-[540px] w-auto rounded-lg border border-zinc-200 dark:border-zinc-800"
                  />
                )
              ) : (
                <div className="relative mx-auto w-fit max-w-full overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800">
                  {outputUrl && (
                    <img src={outputUrl} alt="Processed" className="block max-h-[540px] w-auto select-none" />
                  )}
                  <img
                    src={sourceUrl}
                    alt="Original"
                    style={{ clipPath: `inset(0 ${100 - splitPos}% 0 0)` }}
                    className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain"
                  />
                  <div
                    style={{ left: `${splitPos}%` }}
                    className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.45)]"
                  />
                </div>
              )}
            </div>

            {/* 4-way Color Blindness Comparison Matrix */}
            {isCvdTool && cvdGridUrls && (
              <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  <Eye className="h-4 w-4" />
                  <span>All Four CVD Simulations</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {CVD_TYPES.map((item) => (
                    <div key={item.id} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">{item.label}</span>
                        <span>{item.note}</span>
                      </div>
                      <img
                        src={cvdGridUrls[item.id]}
                        alt={`${item.label} preview`}
                        className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Standalone UI Palette Tester for color-blindness-simulator even without an image */}
      {tool.slug === "color-blindness-simulator" && (
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                UI Palette Accessibility Matrix
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Inspect how your brand or chart colors appear across color-vision deficiencies.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {swatches.map((hex, i) => (
                <input
                  key={i}
                  type="color"
                  value={hex}
                  aria-label={`Palette color ${i + 1}`}
                  onChange={(e) =>
                    setSwatches((prev) => prev.map((c, idx) => (idx === i ? e.target.value.toUpperCase() : c)))
                  }
                  className="h-8 w-8 cursor-pointer rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                />
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2 pr-3 font-medium">Vision Type</th>
                  {swatches.map((hex, idx) => (
                    <th key={idx} className="px-2 py-2 font-mono font-medium">
                      {hex}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                <tr>
                  <td className="py-2 pr-3 font-medium text-zinc-900 dark:text-zinc-100">Normal Vision</td>
                  {swatches.map((hex, idx) => (
                    <td key={idx} className="px-2 py-2">
                      <div className="h-8 rounded-md border border-black/10" style={{ backgroundColor: hex }} />
                    </td>
                  ))}
                </tr>
                {CVD_TYPES.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-3 font-medium text-zinc-900 dark:text-zinc-100">{t.label}</td>
                    {swatches.map((hex, idx) => {
                      const sim = simulateColorBlindnessRgb(hexToRgb(hex), t.id);
                      const simHex = rgbToHex(sim[0], sim[1], sim[2]);
                      return (
                        <td key={idx} className="px-2 py-2">
                          <div
                            className="flex h-8 items-center justify-center rounded-md border border-black/10 font-mono text-[10px] text-white"
                            style={{ backgroundColor: simHex, textShadow: "0 1px 2px rgba(0,0,0,0.6)" }}
                          >
                            {simHex}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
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
