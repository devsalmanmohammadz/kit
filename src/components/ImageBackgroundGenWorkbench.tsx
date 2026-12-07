/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, Shuffle } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  MESH_PRESETS,
  buildCssPattern,
  generateNoiseRgba,
  renderMeshGradientToCanvas,
  renderPatternToCanvas,
  type MeshColorStop,
  type PatternKind,
} from "@/lib/engines/image-backgrounds";
import { detectImageSignature } from "@/lib/engines/image-binary";

export const BACKGROUND_GEN_SLUGS = new Set([
  "background-generator",
  "mesh-gradient-generator",
  "pattern-generator",
  "noise-texture-generator",
  "css-pattern-generator",
]);

const RESOLUTION_PRESETS = [
  { label: "HD 1280×720", w: 1280, h: 720 },
  { label: "Full HD 1920×1080", w: 1920, h: 1080 },
  { label: "Square 1080×1080", w: 1080, h: 1080 },
  { label: "Portrait 1080×1920", w: 1080, h: 1920 },
  { label: "4K 2560×1440", w: 2560, h: 1440 },
];

const PATTERNS: PatternKind[] = ["dots", "grid", "stripes", "diagonal", "checker", "waves", "hex", "triangles"];
const CSS_PATTERNS = ["dots", "grid", "stripes", "diagonal", "checker", "polka"] as const;

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, q = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(`Browser could not encode ${mime}.`))),
      mime,
      q,
    );
  });
}

export default function ImageBackgroundGenWorkbench({ tool }: { tool: Tool }) {
  const slug = tool.slug;

  // Shared resolution & export format
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(720);
  const [exportMime, setExportMime] = useState<"image/png" | "image/jpeg" | "image/webp">("image/png");
  const [copied, setCopied] = useState(false);

  // Background / Mesh gradient state
  const [bgStyle, setBgStyle] = useState<"mesh" | "linear" | "radial">("mesh");
  const [linearAngle, setLinearAngle] = useState(135);
  const [meshBase, setMeshBase] = useState(MESH_PRESETS.aurora.baseHex);
  const [meshStops, setMeshStops] = useState<MeshColorStop[]>(MESH_PRESETS.aurora.stops);

  // Pattern state
  const [pattern, setPattern] = useState<PatternKind>("hex");
  const [cssPattern, setCssPattern] = useState<(typeof CSS_PATTERNS)[number]>("dots");
  const [bgHex, setBgHex] = useState("#09090B");
  const [fgHex, setFgHex] = useState("#38BDF8");
  const [patternScale, setPatternScale] = useState(32);
  const [patternStroke, setPatternStroke] = useState(2);
  const [patternOpacity, setPatternOpacity] = useState(55);

  // Noise texture state
  const [noiseBase, setNoiseBase] = useState("#18181B");
  const [noiseIntensity, setNoiseIntensity] = useState(36);
  const [noiseMono, setNoiseMono] = useState(true);
  const [noiseScale, setNoiseScale] = useState(1);
  const [noiseSeed, setNoiseSeed] = useState(1337);

  // Rendered preview & download
  const [previewUrl, setPreviewUrl] = useState("");
  const [meta, setMeta] = useState<{ format: string; bytes: number; width: number; height: number } | null>(null);

  const isCssPattern = slug === "css-pattern-generator";

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const cssOut = useMemo(() => {
    if (!isCssPattern) return null;
    return buildCssPattern({
      pattern: cssPattern,
      bgHex,
      fgHex,
      size: patternScale,
      thickness: patternStroke,
      opacity: patternOpacity / 100,
    });
  }, [isCssPattern, cssPattern, bgHex, fgHex, patternScale, patternStroke, patternOpacity]);

  // Render procedural canvas for PNG/JPG/WebP export
  useEffect(() => {
    if (isCssPattern) return;
    let cancelled = false;

    const render = async () => {
      const w = Math.max(64, Math.min(3840, Math.round(width)));
      const h = Math.max(64, Math.min(3840, Math.round(height)));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      if (slug === "noise-texture-generator") {
        // Generate noise directly at output size (capped smoothly for snappy interactive updates)
        const rgba = generateNoiseRgba(w, h, {
          baseHex: noiseBase,
          intensity: noiseIntensity,
          monochrome: noiseMono,
          grainScale: noiseScale,
          seed: noiseSeed,
        });
        ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
      } else if (slug === "pattern-generator") {
        renderPatternToCanvas(ctx, w, h, {
          pattern,
          bgHex,
          fgHex,
          scale: patternScale,
          strokeWidth: patternStroke,
          opacity: patternOpacity / 100,
        });
      } else if (slug === "mesh-gradient-generator" || (slug === "background-generator" && bgStyle === "mesh")) {
        renderMeshGradientToCanvas(ctx, w, h, meshBase, meshStops);
      } else if (bgStyle === "linear") {
        const rad = (linearAngle * Math.PI) / 180;
        const x0 = w / 2 - (Math.cos(rad) * w) / 2;
        const y0 = h / 2 - (Math.sin(rad) * h) / 2;
        const x1 = w / 2 + (Math.cos(rad) * w) / 2;
        const y1 = h / 2 + (Math.sin(rad) * h) / 2;
        const grad = ctx.createLinearGradient(x0, y0, x1, y1);
        grad.addColorStop(0, meshStops[0]?.hex ?? "#0EA5E9");
        grad.addColorStop(0.5, meshStops[1]?.hex ?? "#6366F1");
        grad.addColorStop(1, meshStops[2]?.hex ?? "#10B981");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      } else {
        const grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
        grad.addColorStop(0, meshStops[0]?.hex ?? "#38BDF8");
        grad.addColorStop(0.55, meshStops[1]?.hex ?? "#312E81");
        grad.addColorStop(1, meshBase);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      const blob = await canvasToBlob(canvas, exportMime, 0.92);
      const sig = detectImageSignature(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
      if (cancelled) return;
      setPreviewUrl(URL.createObjectURL(blob));
      setMeta({ format: sig.toUpperCase(), bytes: blob.size, width: w, height: h });
    };

    void render();
    return () => {
      cancelled = true;
    };
  }, [
    isCssPattern,
    slug,
    width,
    height,
    exportMime,
    noiseBase,
    noiseIntensity,
    noiseMono,
    noiseScale,
    noiseSeed,
    pattern,
    bgHex,
    fgHex,
    patternScale,
    patternStroke,
    patternOpacity,
    bgStyle,
    linearAngle,
    meshBase,
    meshStops,
  ]);

  const randomizeMesh = () => {
    const palette = ["#06B6D4", "#6366F1", "#EC4899", "#F97316", "#10B981", "#EAB308", "#8B5CF6", "#38BDF8"];
    setMeshStops((prev) =>
      prev.map(() => ({
        hex: palette[Math.floor(Math.random() * palette.length)],
        x: +(0.12 + Math.random() * 0.76).toFixed(2),
        y: +(0.12 + Math.random() * 0.76).toFixed(2),
        radius: +(0.45 + Math.random() * 0.35).toFixed(2),
      })),
    );
  };

  const ext = exportMime === "image/jpeg" ? "jpg" : exportMime === "image/webp" ? "webp" : "png";

  // --- CSS PATTERN GENERATOR ---
  if (isCssPattern && cssOut) {
    return (
      <div className="grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Pattern Style</span>
            <div className="grid grid-cols-3 gap-1.5">
              {CSS_PATTERNS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setCssPattern(p)}
                  className={`rounded-md border py-1.5 text-xs font-medium capitalize ${
                    cssPattern === p
                      ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                      : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>Background</span>
              <input
                type="color"
                value={bgHex}
                onChange={(e) => setBgHex(e.target.value)}
                className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>Foreground</span>
              <input
                type="color"
                value={fgHex}
                onChange={(e) => setFgHex(e.target.value)}
                className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
              />
            </label>
          </div>

          <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            <div className="flex justify-between">
              <span>Tile Size</span>
              <span>{patternScale} px</span>
            </div>
            <input
              type="range"
              min={8}
              max={96}
              value={patternScale}
              onChange={(e) => setPatternScale(Number(e.target.value))}
              className="w-full accent-zinc-900 dark:accent-zinc-100"
            />
          </label>

          <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            <div className="flex justify-between">
              <span>Line / Dot Size</span>
              <span>{patternStroke} px</span>
            </div>
            <input
              type="range"
              min={1}
              max={16}
              value={patternStroke}
              onChange={(e) => setPatternStroke(Number(e.target.value))}
              className="w-full accent-zinc-900 dark:accent-zinc-100"
            />
          </label>

          <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            <div className="flex justify-between">
              <span>Opacity</span>
              <span>{patternOpacity}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={100}
              value={patternOpacity}
              onChange={(e) => setPatternOpacity(Number(e.target.value))}
              className="w-full accent-zinc-900 dark:accent-zinc-100"
            />
          </label>

          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(cssOut.cssCode);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {copied ? <Check className="h-4 w-4 shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />}
            <span>{copied ? "Copied CSS" : "Copy Pure CSS"}</span>
          </button>
        </div>

        <div className="min-w-0 space-y-4">
          <div
            className="h-80 w-full rounded-xl border border-zinc-200 shadow-inner dark:border-zinc-800"
            style={{
              backgroundColor: cssOut.backgroundColor,
              backgroundImage: cssOut.backgroundImage,
              backgroundSize: cssOut.backgroundSize,
              backgroundPosition: cssOut.backgroundPosition,
            }}
          />
          <pre className="max-w-full overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-4 font-mono text-xs text-zinc-100 dark:border-zinc-800">
            {cssOut.cssCode}
          </pre>
        </div>
      </div>
    );
  }

  // --- PROCEDURAL IMAGE GENERATORS ---
  return (
    <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
        {/* Resolution selector */}
        <div className="space-y-2 border-b border-zinc-200 pb-4 dark:border-zinc-800">
          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Canvas Resolution</span>
          <div className="flex flex-wrap gap-1.5">
            {RESOLUTION_PRESETS.map((r) => (
              <button
                key={r.label}
                type="button"
                onClick={() => {
                  setWidth(r.w);
                  setHeight(r.h);
                }}
                className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                  width === r.w && height === r.h
                    ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                    : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 pt-1">
            <input
              type="number"
              min={64}
              max={3840}
              value={width}
              aria-label="Canvas width"
              onChange={(e) => setWidth(Number(e.target.value))}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
            <input
              type="number"
              min={64}
              max={3840}
              value={height}
              aria-label="Canvas height"
              onChange={(e) => setHeight(Number(e.target.value))}
              className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </div>
        </div>

        {/* Tool-specific controls */}
        {(slug === "background-generator" || slug === "mesh-gradient-generator") && (
          <div className="space-y-4">
            {slug === "background-generator" && (
              <div className="grid grid-cols-3 gap-1.5">
                {(["mesh", "linear", "radial"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setBgStyle(s)}
                    className={`rounded-md border py-1.5 text-xs font-medium capitalize ${
                      bgStyle === s
                        ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                        : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {slug === "background-generator" && bgStyle === "linear" && (
              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span>Gradient Angle</span>
                  <span>{linearAngle}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={360}
                  value={linearAngle}
                  onChange={(e) => setLinearAngle(Number(e.target.value))}
                  className="w-full accent-zinc-900 dark:accent-zinc-100"
                />
              </label>
            )}

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Presets</span>
              <div className="grid grid-cols-2 gap-1.5">
                {Object.entries(MESH_PRESETS).map(([key, p]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setMeshBase(p.baseHex);
                      setMeshStops(p.stops);
                    }}
                    className="rounded-md border border-zinc-200 px-2.5 py-1.5 text-left text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-900"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Color Nodes</span>
                <button
                  type="button"
                  onClick={randomizeMesh}
                  className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300"
                >
                  <Shuffle className="h-3 w-3" />
                  Shuffle
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={meshBase}
                  aria-label="Base color"
                  onChange={(e) => setMeshBase(e.target.value)}
                  className="h-8 w-10 rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                />
                {meshStops.map((stop, idx) => (
                  <input
                    key={idx}
                    type="color"
                    value={stop.hex}
                    aria-label={`Color stop ${idx + 1}`}
                    onChange={(e) =>
                      setMeshStops((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, hex: e.target.value } : item)),
                      )
                    }
                    className="h-8 w-10 rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                  />
                ))}
              </div>
            </div>
          </div>
        )}

        {slug === "pattern-generator" && (
          <div className="space-y-4">
            <div className="grid grid-cols-4 gap-1.5">
              {PATTERNS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPattern(p)}
                  className={`rounded-md border py-1.5 text-[11px] font-medium capitalize ${
                    pattern === p
                      ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                      : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <span>Background</span>
                <input
                  type="color"
                  value={bgHex}
                  onChange={(e) => setBgHex(e.target.value)}
                  className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                />
              </label>
              <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <span>Pattern Ink</span>
                <input
                  type="color"
                  value={fgHex}
                  onChange={(e) => setFgHex(e.target.value)}
                  className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <div className="flex justify-between">
                <span>Pattern Scale</span>
                <span>{patternScale} px</span>
              </div>
              <input
                type="range"
                min={12}
                max={120}
                value={patternScale}
                onChange={(e) => setPatternScale(Number(e.target.value))}
                className="w-full accent-zinc-900 dark:accent-zinc-100"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <div className="flex justify-between">
                <span>Stroke Width</span>
                <span>{patternStroke} px</span>
              </div>
              <input
                type="range"
                min={1}
                max={12}
                value={patternStroke}
                onChange={(e) => setPatternStroke(Number(e.target.value))}
                className="w-full accent-zinc-900 dark:accent-zinc-100"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <div className="flex justify-between">
                <span>Opacity</span>
                <span>{patternOpacity}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={patternOpacity}
                onChange={(e) => setPatternOpacity(Number(e.target.value))}
                className="w-full accent-zinc-900 dark:accent-zinc-100"
              />
            </label>
          </div>
        )}

        {slug === "noise-texture-generator" && (
          <div className="space-y-4">
            <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>Base Surface Color</span>
              <input
                type="color"
                value={noiseBase}
                onChange={(e) => setNoiseBase(e.target.value)}
                className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <div className="flex justify-between">
                <span>Noise Intensity</span>
                <span>{noiseIntensity}</span>
              </div>
              <input
                type="range"
                min={5}
                max={110}
                value={noiseIntensity}
                onChange={(e) => setNoiseIntensity(Number(e.target.value))}
                className="w-full accent-zinc-900 dark:accent-zinc-100"
              />
            </label>
            <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <div className="flex justify-between">
                <span>Grain Coarseness</span>
                <span>{noiseScale}×</span>
              </div>
              <input
                type="range"
                min={1}
                max={6}
                value={noiseScale}
                onChange={(e) => setNoiseScale(Number(e.target.value))}
                className="w-full accent-zinc-900 dark:accent-zinc-100"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={noiseMono}
                onChange={(e) => setNoiseMono(e.target.checked)}
              />
              <span>Monochrome grain</span>
            </label>
            <button
              type="button"
              onClick={() => setNoiseSeed((s) => s + 31)}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-200"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Reseed Texture (#{noiseSeed})</span>
            </button>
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
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => setExportMime(m)}
                className={`rounded-md border py-1.5 text-xs font-medium ${
                  exportMime === m
                    ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                    : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {meta && (
            <div className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              Verified <strong>{meta.format}</strong> · {meta.width}×{meta.height} · {formatBytes(meta.bytes)}
            </div>
          )}

          {previewUrl && (
            <a
              href={previewUrl}
              download={`${slug}-${width}x${height}.${ext}`}
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span className="truncate">Download {ext.toUpperCase()}</span>
            </a>
          )}
        </div>
      </div>

      {/* Live Preview */}
      <div className="flex items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 p-5 dark:border-zinc-800 dark:bg-zinc-900/60">
        {previewUrl && (
          <img
            src={previewUrl}
            alt="Generated background preview"
            className="max-h-[540px] max-w-full rounded-lg border border-zinc-300 shadow-sm dark:border-zinc-700"
          />
        )}
      </div>
    </div>
  );
}
