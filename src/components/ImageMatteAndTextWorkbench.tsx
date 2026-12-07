/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { AlertCircle, Check, Copy, Download, RotateCcw, Sparkles, Upload } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  inspectAlphaStats,
  removeChromaKey,
  removeSolidBackground,
  removeWhiteBackground,
  type AlphaInspectionStats,
} from "@/lib/engines/image-matte";
import { rgbToHex } from "@/lib/engines/image-pixels";
import {
  buildPlaceholderSvg,
  buildSpriteSheetLayout,
  createSamplePngBytes,
  detectImageSignature,
  rgbaToAscii,
} from "@/lib/engines/image-binary";

export const MATTE_TEXT_SLUGS = new Set([
  "remove-background",
  "remove-white-background",
  "green-screen-remover",
  "meme-generator",
  "add-caption",
  "add-text-to-image",
  "image-to-ascii",
  "sprite-sheet-generator",
  "placeholder-image",
]);

const PLACEHOLDER_PRESETS = [
  { label: "OG Card (1200×630)", w: 1200, h: 630 },
  { label: "HD Banner (1280×720)", w: 1280, h: 720 },
  { label: "Square (800×800)", w: 800, h: 800 },
  { label: "Card (600×400)", w: 600, h: 400 },
  { label: "Avatar (256×256)", w: 256, h: 256 },
];

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime = "image/png", q = 0.92): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(`Browser could not encode ${mime}.`))),
      mime,
      q,
    );
  });
}

function decodeBlob(blob: Blob, name: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not decode ${name}.`));
    };
    img.src = url;
  });
}

interface SpriteItem {
  id: string;
  name: string;
  width: number;
  height: number;
  image: HTMLImageElement;
}

export default function ImageMatteAndTextWorkbench({ tool }: { tool: Tool }) {
  const slug = tool.slug;
  const inputRef = useRef<HTMLInputElement>(null);

  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [sourceSize, setSourceSize] = useState({ width: 0, height: 0 });
  const [sourcePixels, setSourcePixels] = useState<Uint8ClampedArray | null>(null);

  // Matte / Background removal state
  const [autoCorners, setAutoCorners] = useState(true);
  const [targetHex, setTargetHex] = useState("#FFFFFF");
  const [contiguous, setContiguous] = useState(true);
  const [tolerance, setTolerance] = useState(44);
  const [whiteThreshold, setWhiteThreshold] = useState(230);
  const [feather, setFeather] = useState(18);
  const [chromaColor, setChromaColor] = useState<"green" | "blue" | "custom">("green");
  const [chromaCustomHex, setChromaCustomHex] = useState("#00B140");
  const [spillSuppression, setSpillSuppression] = useState(70);
  const [useReplaceBg, setUseReplaceBg] = useState(false);
  const [replaceBgHex, setReplaceBgHex] = useState("#0F172A");
  const [alphaStats, setAlphaStats] = useState<AlphaInspectionStats | null>(null);

  // Meme / Caption / Add Text state
  const [topText, setTopText] = useState("WHEN YOUR TESTS PASS");
  const [bottomText, setBottomText] = useState("ON THE FIRST BUILD");
  const [captionText, setCaptionText] = useState("Browser-local image processing with zero uploads");
  const [captionPosition, setCaptionPosition] = useState<"bottom" | "top">("bottom");
  const [captionBg, setCaptionBg] = useState("#09090B");
  const [textColor, setTextColor] = useState("#FFFFFF");
  const [fontSize, setFontSize] = useState(42);
  const [textX, setTextX] = useState(50);
  const [textY, setTextY] = useState(50);
  const [textStroke, setTextStroke] = useState(true);

  // ASCII state
  const [asciiCols, setAsciiCols] = useState(72);
  const [asciiMode, setAsciiMode] = useState<"plain" | "blocks" | "html">("plain");
  const [asciiInvert, setAsciiInvert] = useState(false);

  // Sprite sheet state
  const [sprites, setSprites] = useState<SpriteItem[]>([]);
  const [spriteCols, setSpriteCols] = useState(4);
  const [spritePad, setSpritePad] = useState(6);
  const [spritePrefix, setSpritePrefix] = useState("icon");
  const [spriteTab, setSpriteTab] = useState<"css" | "json">("css");

  // Placeholder image state
  const [phWidth, setPhWidth] = useState(800);
  const [phHeight, setPhHeight] = useState(450);
  const [phBg, setPhBg] = useState("#18181B");
  const [phTextCol, setPhTextCol] = useState("#F4F4F5");
  const [phLabel, setPhLabel] = useState("");
  const [phFormat, setPhFormat] = useState<"image/png" | "image/jpeg" | "image/webp" | "image/svg+xml">("image/png");

  // Shared output preview
  const [outputUrl, setOutputUrl] = useState("");
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputMeta, setOutputMeta] = useState<{ format: string; bytes: number; width: number; height: number } | null>(
    null,
  );

  const isMatte =
    slug === "remove-background" || slug === "remove-white-background" || slug === "green-screen-remover";
  const isTextTool = slug === "meme-generator" || slug === "add-caption" || slug === "add-text-to-image";
  const isAscii = slug === "image-to-ascii";
  const isSprite = slug === "sprite-sheet-generator";
  const isPlaceholder = slug === "placeholder-image";

  useEffect(() => {
    return () => {
      if (outputUrl) URL.revokeObjectURL(outputUrl);
    };
  }, [outputUrl]);

  const loadSingleBlob = useCallback(async (blob: Blob, name: string) => {
    setError("");
    try {
      const img = await decodeBlob(blob, name);
      const maxDim = 1400;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight, 1));
      const w = Math.max(1, Math.round(img.naturalWidth * scale));
      const h = Math.max(1, Math.round(img.naturalHeight * scale));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas 2D unavailable.");
      ctx.drawImage(img, 0, 0, w, h);
      setSourceImg(img);
      setSourceName(name);
      setSourceSize({ width: w, height: h });
      setSourcePixels(new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load image.");
    }
  }, []);

  // Matte rendering effect
  useEffect(() => {
    if (!isMatte || !sourcePixels || sourceSize.width === 0) return;
    let cancelled = false;

    const run = async () => {
      let processed: Uint8ClampedArray;
      if (slug === "remove-white-background") {
        processed = removeWhiteBackground(sourcePixels, { threshold: whiteThreshold, feather });
      } else if (slug === "green-screen-remover") {
        processed = removeChromaKey(sourcePixels, {
          keyColor: chromaColor,
          customHex: chromaCustomHex,
          similarity: tolerance,
          smoothness: feather,
          spillSuppression: spillSuppression / 100,
          replaceBgHex: useReplaceBg ? replaceBgHex : undefined,
        });
      } else {
        processed = removeSolidBackground(sourcePixels, sourceSize.width, sourceSize.height, {
          autoDetectCorners: autoCorners,
          targetHex,
          tolerance,
          feather,
          contiguous,
        });
      }

      const stats = inspectAlphaStats(processed);
      const c = document.createElement("canvas");
      c.width = sourceSize.width;
      c.height = sourceSize.height;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.putImageData(new ImageData(new Uint8ClampedArray(processed), sourceSize.width, sourceSize.height), 0, 0);
      const blob = await canvasToBlob(c, "image/png", 1);
      const sig = detectImageSignature(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
      if (cancelled) return;
      setAlphaStats(stats);
      setOutputBlob(blob);
      setOutputUrl(URL.createObjectURL(blob));
      setOutputMeta({ format: sig.toUpperCase(), bytes: blob.size, width: c.width, height: c.height });
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    isMatte,
    sourcePixels,
    sourceSize,
    slug,
    whiteThreshold,
    feather,
    chromaColor,
    chromaCustomHex,
    tolerance,
    spillSuppression,
    useReplaceBg,
    replaceBgHex,
    autoCorners,
    targetHex,
    contiguous,
  ]);

  // Meme / Caption / Add Text rendering effect
  useEffect(() => {
    if (!isTextTool || !sourceImg) return;
    let cancelled = false;

    const run = async () => {
      const w = sourceImg.naturalWidth;
      const h = sourceImg.naturalHeight;
      const c = document.createElement("canvas");
      const ctx = c.getContext("2d");
      if (!ctx) return;

      if (slug === "add-caption") {
        const barH = Math.max(54, Math.round(fontSize * 1.9));
        c.width = w;
        c.height = h + barH;
        const imgY = captionPosition === "top" ? barH : 0;
        const barY = captionPosition === "top" ? 0 : h;
        ctx.drawImage(sourceImg, 0, imgY, w, h);
        ctx.fillStyle = captionBg;
        ctx.fillRect(0, barY, w, barH);
        ctx.fillStyle = textColor;
        ctx.font = `600 ${Math.round(fontSize * 0.72)}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(captionText, w / 2, barY + barH / 2, w - 32);
      } else if (slug === "meme-generator") {
        c.width = w;
        c.height = h;
        ctx.drawImage(sourceImg, 0, 0, w, h);
        const scaledFont = Math.max(20, Math.round((fontSize / 640) * w));
        ctx.font = `900 ${scaledFont}px Impact, "Arial Black", system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillStyle = textColor;
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = Math.max(3, Math.round(scaledFont / 10));
        ctx.lineJoin = "round";

        if (topText.trim()) {
          ctx.textBaseline = "top";
          ctx.strokeText(topText.toUpperCase(), w / 2, Math.round(h * 0.04), w - 24);
          ctx.fillText(topText.toUpperCase(), w / 2, Math.round(h * 0.04), w - 24);
        }
        if (bottomText.trim()) {
          ctx.textBaseline = "bottom";
          ctx.strokeText(bottomText.toUpperCase(), w / 2, Math.round(h * 0.96), w - 24);
          ctx.fillText(bottomText.toUpperCase(), w / 2, Math.round(h * 0.96), w - 24);
        }
      } else {
        // add-text-to-image
        c.width = w;
        c.height = h;
        ctx.drawImage(sourceImg, 0, 0, w, h);
        ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const px = (textX / 100) * w;
        const py = (textY / 100) * h;
        if (textStroke) {
          ctx.strokeStyle = "rgba(0,0,0,0.75)";
          ctx.lineWidth = Math.max(2, Math.round(fontSize / 12));
          ctx.lineJoin = "round";
          ctx.strokeText(captionText, px, py);
        }
        ctx.fillStyle = textColor;
        ctx.fillText(captionText, px, py);
      }

      const blob = await canvasToBlob(c, "image/png", 1);
      const sig = detectImageSignature(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
      if (cancelled) return;
      setOutputBlob(blob);
      setOutputUrl(URL.createObjectURL(blob));
      setOutputMeta({ format: sig.toUpperCase(), bytes: blob.size, width: c.width, height: c.height });
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    isTextTool,
    sourceImg,
    slug,
    fontSize,
    captionPosition,
    captionBg,
    textColor,
    captionText,
    topText,
    bottomText,
    textX,
    textY,
    textStroke,
  ]);

  // ASCII computed output
  const asciiOutput = useMemo(() => {
    if (!isAscii || !sourcePixels || sourceSize.width === 0) return null;
    return rgbaToAscii(sourcePixels, sourceSize.width, sourceSize.height, {
      cols: asciiCols,
      mode: asciiMode,
      invert: asciiInvert,
    });
  }, [isAscii, sourcePixels, sourceSize, asciiCols, asciiMode, asciiInvert]);

  // Sprite sheet layout & live canvas render
  const spriteLayout = useMemo(() => {
    if (!isSprite || sprites.length === 0) return null;
    return buildSpriteSheetLayout(
      sprites.map((s) => ({ name: s.name, width: s.width, height: s.height })),
      { columns: spriteCols, padding: spritePad, prefix: spritePrefix },
    );
  }, [isSprite, sprites, spriteCols, spritePad, spritePrefix]);

  useEffect(() => {
    if (!isSprite || !spriteLayout || sprites.length === 0) return;
    let cancelled = false;
    const renderSheet = async () => {
      const c = document.createElement("canvas");
      c.width = spriteLayout.sheetWidth;
      c.height = spriteLayout.sheetHeight;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      spriteLayout.placements.forEach((p, idx) => {
        ctx.drawImage(sprites[idx].image, p.x, p.y, p.width, p.height);
      });
      const blob = await canvasToBlob(c, "image/png", 1);
      const sig = detectImageSignature(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
      if (cancelled) return;
      setOutputBlob(blob);
      setOutputUrl(URL.createObjectURL(blob));
      setOutputMeta({ format: sig.toUpperCase(), bytes: blob.size, width: c.width, height: c.height });
    };
    void renderSheet();
    return () => {
      cancelled = true;
    };
  }, [isSprite, spriteLayout, sprites]);

  // Placeholder image live render
  const placeholderSvg = useMemo(
    () =>
      buildPlaceholderSvg({
        width: phWidth,
        height: phHeight,
        bgHex: phBg,
        textHex: phTextCol,
        label: phLabel,
      }),
    [phWidth, phHeight, phBg, phTextCol, phLabel],
  );

  useEffect(() => {
    if (!isPlaceholder) return;
    let cancelled = false;
    const renderPh = async () => {
      if (phFormat === "image/svg+xml") {
        const blob = new Blob([placeholderSvg], { type: "image/svg+xml" });
        if (cancelled) return;
        setOutputBlob(blob);
        setOutputUrl(URL.createObjectURL(blob));
        setOutputMeta({ format: "SVG", bytes: blob.size, width: phWidth, height: phHeight });
        return;
      }
      const w = Math.max(16, Math.min(4096, Math.round(phWidth)));
      const h = Math.max(16, Math.min(4096, Math.round(phHeight)));
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = phBg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = phTextCol;
      ctx.globalAlpha = 0.2;
      ctx.strokeRect(1, 1, w - 2, h - 2);
      ctx.globalAlpha = 1;
      const label = phLabel.trim() || `${w} × ${h}`;
      const fs = Math.max(12, Math.min(96, Math.round(Math.min(w, h) * 0.14)));
      ctx.fillStyle = phTextCol;
      ctx.font = `600 ${fs}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, w / 2, h / 2);

      const blob = await canvasToBlob(c, phFormat, 0.92);
      const sig = detectImageSignature(new Uint8Array(await blob.slice(0, 16).arrayBuffer()));
      if (cancelled) return;
      setOutputBlob(blob);
      setOutputUrl(URL.createObjectURL(blob));
      setOutputMeta({ format: sig.toUpperCase(), bytes: blob.size, width: w, height: h });
    };
    void renderPh();
    return () => {
      cancelled = true;
    };
  }, [isPlaceholder, placeholderSvg, phFormat, phWidth, phHeight, phBg, phTextCol, phLabel]);

  const handleLoadSample = async () => {
    setError("");
    if (isSprite) {
      const colors = ["#0EA5E9", "#10B981", "#F59E0B", "#EC4899"];
      const labels = ["home", "search", "bell", "star"];
      const items: SpriteItem[] = [];
      for (let i = 0; i < colors.length; i++) {
        const svg = buildPlaceholderSvg({
          width: 96,
          height: 96,
          bgHex: colors[i],
          textHex: "#FFFFFF",
          label: labels[i].toUpperCase().slice(0, 2),
        });
        const img = await decodeBlob(new Blob([svg], { type: "image/svg+xml" }), `${labels[i]}.svg`);
        items.push({ id: labels[i], name: `${labels[i]}.png`, width: 96, height: 96, image: img });
      }
      setSprites(items);
      return;
    }

    const variant =
      slug === "green-screen-remover"
        ? "green-screen"
        : slug === "remove-white-background" || slug === "remove-background"
          ? "white-logo"
          : "photo";
    const bytes = createSamplePngBytes(variant, 560, 380);
    await loadSingleBlob(new Blob([bytes as unknown as BlobPart], { type: "image/png" }), `sample-${variant}.png`);
  };

  const handleEyedropperClick = (e: React.MouseEvent<HTMLImageElement>) => {
    if (slug !== "remove-background" || !sourcePixels || sourceSize.width === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(sourceSize.width - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * sourceSize.width)));
    const y = Math.min(sourceSize.height - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * sourceSize.height)));
    const idx = (y * sourceSize.width + x) * 4;
    setAutoCorners(false);
    setTargetHex(rgbToHex(sourcePixels[idx], sourcePixels[idx + 1], sourcePixels[idx + 2]));
  };

  const downloadSpriteZip = async () => {
    if (!outputBlob || !spriteLayout) return;
    const zip = new JSZip();
    zip.file("sprite-sheet.png", outputBlob);
    zip.file("sprite-sheet.css", spriteLayout.css);
    zip.file("sprite-atlas.json", spriteLayout.json);
    const z = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(z);
    const a = document.createElement("a");
    a.href = url;
    a.download = "sprite-sheet-pack.zip";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const copyText = async (val: string, key: string) => {
    await navigator.clipboard.writeText(val);
    setCopied(key);
    setTimeout(() => setCopied(""), 1800);
  };

  // --- PLACEHOLDER IMAGE GENERATOR ---
  if (isPlaceholder) {
    const ext =
      phFormat === "image/svg+xml" ? "svg" : phFormat === "image/jpeg" ? "jpg" : phFormat === "image/webp" ? "webp" : "png";
    return (
      <div className="grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
        <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>Width (px)</span>
              <input
                type="number"
                min={16}
                max={4096}
                value={phWidth}
                onChange={(e) => setPhWidth(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>Height (px)</span>
              <input
                type="number"
                min={16}
                max={4096}
                value={phHeight}
                onChange={(e) => setPhHeight(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {PLACEHOLDER_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setPhWidth(p.w);
                  setPhHeight(p.h);
                }}
                className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                {p.label}
              </button>
            ))}
          </div>

          <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            <span>Custom Label (optional)</span>
            <input
              type="text"
              placeholder={`${phWidth} × ${phHeight}`}
              value={phLabel}
              onChange={(e) => setPhLabel(e.target.value)}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>Background</span>
              <input
                type="color"
                value={phBg}
                onChange={(e) => setPhBg(e.target.value)}
                className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>Text</span>
              <input
                type="color"
                value={phTextCol}
                onChange={(e) => setPhTextCol(e.target.value)}
                className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
              />
            </label>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                ["image/png", "PNG"],
                ["image/jpeg", "JPG"],
                ["image/webp", "WebP"],
                ["image/svg+xml", "SVG"],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                type="button"
                onClick={() => setPhFormat(m)}
                className={`rounded-md border py-1.5 text-xs font-medium ${
                  phFormat === m
                    ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                    : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {outputMeta && (
            <div className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              Verified <strong>{outputMeta.format}</strong> · {outputMeta.width}×{outputMeta.height} ·{" "}
              {formatBytes(outputMeta.bytes)}
            </div>
          )}

          {outputUrl && (
            <a
              href={outputUrl}
              download={`placeholder-${phWidth}x${phHeight}.${ext}`}
              className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Download className="h-4 w-4 shrink-0" />
              <span className="truncate">Download {ext.toUpperCase()}</span>
            </a>
          )}
        </div>

        <div className="flex items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 p-6 dark:border-zinc-800 dark:bg-zinc-900/60">
          {outputUrl && (
            <img
              src={outputUrl}
              alt="Placeholder preview"
              className="max-h-[480px] max-w-full rounded-md border border-zinc-300 shadow-sm dark:border-zinc-700"
            />
          )}
        </div>
      </div>
    );
  }

  // --- SPRITE SHEET GENERATOR ---
  if (isSprite) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-zinc-700 dark:bg-zinc-900/40">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={async (e) => {
              const list = Array.from(e.target.files ?? []);
              const loaded: SpriteItem[] = [];
              for (const f of list) {
                if (!f.type.startsWith("image/")) continue;
                const img = await decodeBlob(f, f.name);
                loaded.push({
                  id: `${f.name}-${Math.random().toString(36).slice(2, 7)}`,
                  name: f.name,
                  width: img.naturalWidth,
                  height: img.naturalHeight,
                  image: img,
                });
              }
              if (loaded.length) setSprites((prev) => [...prev, ...loaded]);
            }}
            className="hidden"
          />
          <Upload className="mb-2 h-6 w-6 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Pack multiple icons or game frames into one PNG sprite sheet + CSS &amp; JSON atlas
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>Add Sprite Frames</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSample}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>Load 4 Sample Icons</span>
            </button>
          </div>
        </div>

        {spriteLayout && (
          <div className="grid gap-6 lg:grid-cols-[310px_minmax(0,1fr)]">
            <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  {sprites.length} Sprites · {spriteLayout.sheetWidth}×{spriteLayout.sheetHeight}
                </span>
                <button
                  type="button"
                  onClick={() => setSprites([])}
                  className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                >
                  Clear
                </button>
              </div>
              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span>Columns</span>
                  <span>{spriteCols}</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={spriteCols}
                  onChange={(e) => setSpriteCols(Number(e.target.value))}
                  className="w-full accent-zinc-900 dark:accent-zinc-100"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span>Frame Padding</span>
                  <span>{spritePad} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={32}
                  value={spritePad}
                  onChange={(e) => setSpritePad(Number(e.target.value))}
                  className="w-full accent-zinc-900 dark:accent-zinc-100"
                />
              </label>
              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <span>CSS Class Prefix</span>
                <input
                  type="text"
                  value={spritePrefix}
                  onChange={(e) => setSpritePrefix(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                />
              </label>

              <button
                type="button"
                onClick={downloadSpriteZip}
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span className="truncate">Download PNG + CSS + JSON (ZIP)</span>
              </button>
            </div>

            <div className="min-w-0 space-y-4">
              <div className="flex items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 p-5 dark:border-zinc-800 dark:bg-zinc-900/60">
                {outputUrl && (
                  <img
                    src={outputUrl}
                    alt="Packed sprite sheet"
                    className="max-h-72 max-w-full rounded border border-zinc-300 dark:border-zinc-700"
                  />
                )}
              </div>

              <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
                <div className="flex items-center justify-between">
                  <div className="inline-flex rounded-lg border border-zinc-200 p-0.5 dark:border-zinc-800">
                    {(["css", "json"] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setSpriteTab(tab)}
                        className={`rounded-md px-3 py-1 text-xs font-medium uppercase ${
                          spriteTab === tab
                            ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                            : "text-zinc-600 dark:text-zinc-400"
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(spriteTab === "css" ? spriteLayout.css : spriteLayout.json, "sprite")
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300"
                  >
                    {copied === "sprite" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied === "sprite" ? "Copied" : "Copy"}</span>
                  </button>
                </div>
                <pre className="max-h-60 overflow-auto rounded-lg bg-zinc-100 p-3 font-mono text-[11px] text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                  {spriteTab === "css" ? spriteLayout.css : spriteLayout.json}
                </pre>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- SINGLE-IMAGE TOOLS: MATTE REMOVAL / MEME / CAPTION / TEXT / ASCII ---
  return (
    <div className="space-y-6">
      {!sourcePixels ? (
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 p-10 text-center dark:border-zinc-700 dark:bg-zinc-900/40">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadSingleBlob(f, f.name);
            }}
            className="hidden"
          />
          <Upload className="mb-3 h-7 w-7 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            {isMatte
              ? "Drop an image for 100% local deterministic color/flood-fill/chroma-key removal"
              : isAscii
                ? "Drop an image to convert into ASCII art, Unicode shading blocks, or colored HTML"
                : "Drop an image to add custom typography, meme captions, or a caption bar"}
          </p>
          {isMatte && (
            <p className="mt-1 max-w-lg text-xs text-zinc-500 dark:text-zinc-400">
              Runs locally using pixel color distance, edge-seeded flood-fill, and YCbCr chroma-key math (not cloud AI). Ideal for logos, product shots on solid backdrops, and green/blue screen frames.
            </p>
          )}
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
              <span>
                {slug === "green-screen-remover"
                  ? "Load Green-Screen Sample"
                  : isMatte
                    ? "Load White-Backdrop Logo"
                    : "Load Sample Photo"}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
          {/* Controls */}
          <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">{sourceName}</p>
                <p className="text-xs text-zinc-500">
                  {sourceSize.width}×{sourceSize.height} px
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSourcePixels(null);
                  setSourceImg(null);
                  setOutputUrl("");
                  setAlphaStats(null);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            </div>

            {slug === "remove-background" && (
              <div className="space-y-3.5">
                <p className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  Deterministic local color/flood-fill matting (no external AI). Click anywhere on the preview to sample a background color.
                </p>
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={autoCorners}
                    onChange={(e) => setAutoCorners(e.target.checked)}
                  />
                  <span>Auto-detect backdrop from corners</span>
                </label>
                {!autoCorners && (
                  <label className="flex items-center justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Key Color ({targetHex})</span>
                    <input
                      type="color"
                      value={targetHex}
                      onChange={(e) => setTargetHex(e.target.value)}
                      className="h-8 w-16 rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                    />
                  </label>
                )}
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={contiguous}
                    onChange={(e) => setContiguous(e.target.checked)}
                  />
                  <span>Edge-connected flood fill (protects interior)</span>
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Color Tolerance</span>
                    <span>{tolerance}</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={150}
                    value={tolerance}
                    onChange={(e) => setTolerance(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Edge Feathering</span>
                    <span>{feather}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={feather}
                    onChange={(e) => setFeather(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              </div>
            )}

            {slug === "remove-white-background" && (
              <div className="space-y-3.5">
                <p className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  Deterministic low-saturation luminance cutout (local pixel math, not AI) — clears white inside enclosed letters too.
                </p>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>White Cutoff Threshold</span>
                    <span>{whiteThreshold}</span>
                  </div>
                  <input
                    type="range"
                    min={150}
                    max={254}
                    value={whiteThreshold}
                    onChange={(e) => setWhiteThreshold(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Soft Edge Ramp</span>
                    <span>{feather}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={feather}
                    onChange={(e) => setFeather(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              </div>
            )}

            {slug === "green-screen-remover" && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {(["green", "blue", "custom"] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setChromaColor(k)}
                      className={`rounded-md border py-1.5 text-xs font-medium capitalize ${
                        chromaColor === k
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
                {chromaColor === "custom" && (
                  <input
                    type="color"
                    value={chromaCustomHex}
                    onChange={(e) => setChromaCustomHex(e.target.value)}
                    className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                  />
                )}
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Chroma Similarity</span>
                    <span>{tolerance}</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={95}
                    value={tolerance}
                    onChange={(e) => setTolerance(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Edge Smoothness</span>
                    <span>{feather}</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={50}
                    value={feather}
                    onChange={(e) => setFeather(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Color Spill Suppression</span>
                    <span>{spillSuppression}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={spillSuppression}
                    onChange={(e) => setSpillSuppression(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={useReplaceBg}
                    onChange={(e) => setUseReplaceBg(e.target.checked)}
                  />
                  <span>Composite over solid backdrop</span>
                </label>
                {useReplaceBg && (
                  <input
                    type="color"
                    value={replaceBgHex}
                    onChange={(e) => setReplaceBgHex(e.target.value)}
                    className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                  />
                )}
              </div>
            )}

            {slug === "meme-generator" && (
              <div className="space-y-3">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Top Caption</span>
                  <input
                    type="text"
                    value={topText}
                    onChange={(e) => setTopText(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Bottom Caption</span>
                  <input
                    type="text"
                    value={bottomText}
                    onChange={(e) => setBottomText(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </label>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Font Scale</span>
                    <span>{fontSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={88}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
              </div>
            )}

            {slug === "add-caption" && (
              <div className="space-y-3">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Caption Text</span>
                  <input
                    type="text"
                    value={captionText}
                    onChange={(e) => setCaptionText(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["bottom", "top"] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => setCaptionPosition(pos)}
                      className={`rounded-md border py-1.5 text-xs font-medium capitalize ${
                        captionPosition === pos
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {pos} Bar
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Bar Fill</span>
                    <input
                      type="color"
                      value={captionBg}
                      onChange={(e) => setCaptionBg(e.target.value)}
                      className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Text Color</span>
                    <input
                      type="color"
                      value={textColor}
                      onChange={(e) => setTextColor(e.target.value)}
                      className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                    />
                  </label>
                </div>
              </div>
            )}

            {slug === "add-text-to-image" && (
              <div className="space-y-3">
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <span>Overlay Text</span>
                  <input
                    type="text"
                    value={captionText}
                    onChange={(e) => setCaptionText(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>X ({textX}%)</span>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={textX}
                      onChange={(e) => setTextX(Number(e.target.value))}
                      className="w-full accent-zinc-900 dark:accent-zinc-100"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Y ({textY}%)</span>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={textY}
                      onChange={(e) => setTextY(Number(e.target.value))}
                      className="w-full accent-zinc-900 dark:accent-zinc-100"
                    />
                  </label>
                </div>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Font Size</span>
                    <span>{fontSize} px</span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={120}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <input
                      type="checkbox"
                      checked={textStroke}
                      onChange={(e) => setTextStroke(e.target.checked)}
                    />
                    <span>Dark outline</span>
                  </label>
                  <input
                    type="color"
                    value={textColor}
                    onChange={(e) => setTextColor(e.target.value)}
                    className="h-8 w-14 rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                  />
                </div>
              </div>
            )}

            {isAscii && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      ["plain", "ASCII"],
                      ["blocks", "Blocks"],
                      ["html", "Color HTML"],
                    ] as const
                  ).map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setAsciiMode(m)}
                      className={`rounded-md border py-1.5 text-xs font-medium ${
                        asciiMode === m
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200 text-zinc-700 dark:border-zinc-800 dark:text-zinc-300"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <div className="flex justify-between">
                    <span>Width (Characters)</span>
                    <span>{asciiCols}</span>
                  </div>
                  <input
                    type="range"
                    min={24}
                    max={140}
                    value={asciiCols}
                    onChange={(e) => setAsciiCols(Number(e.target.value))}
                    className="w-full accent-zinc-900 dark:accent-zinc-100"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={asciiInvert}
                    onChange={(e) => setAsciiInvert(e.target.checked)}
                  />
                  <span>Invert dark/light ramp</span>
                </label>
                {asciiOutput && (
                  <button
                    type="button"
                    onClick={() =>
                      void copyText(asciiMode === "html" ? asciiOutput.html : asciiOutput.text, "ascii")
                    }
                    className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    {copied === "ascii" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    <span>{copied === "ascii" ? "Copied Output" : "Copy ASCII Output"}</span>
                  </button>
                )}
              </div>
            )}

            {isMatte && alphaStats && (
              <div className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                Transparent pixels: <strong>{alphaStats.transparentPercent}%</strong> (
                {alphaStats.transparentPixels.toLocaleString()} clear)
              </div>
            )}

            {!isAscii && outputMeta && outputUrl && (
              <>
                <div className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  Verified <strong>{outputMeta.format}</strong> · {outputMeta.width}×{outputMeta.height} ·{" "}
                  {formatBytes(outputMeta.bytes)}
                </div>
                <a
                  href={outputUrl}
                  download={`${sourceName.replace(/\.[^.]+$/, "")}-${slug}.png`}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span className="truncate">Download Transparent PNG</span>
                </a>
              </>
            )}
          </div>

          {/* Preview Area */}
          {isAscii && asciiOutput ? (
            asciiMode === "html" ? (
              <iframe
                title="Colored ASCII preview"
                sandbox=""
                srcDoc={`<!doctype html><html><body style="margin:0;background:#09090b;">${asciiOutput.html}</body></html>`}
                className="h-[520px] w-full rounded-xl border border-zinc-200 dark:border-zinc-800"
              />
            ) : (
              <pre className="max-h-[540px] overflow-auto rounded-xl border border-zinc-200 bg-zinc-950 p-4 font-mono text-[10px] leading-[1.05] text-zinc-100 dark:border-zinc-800">
                {asciiOutput.text}
              </pre>
            )
          ) : (
            <div
              className="flex items-center justify-center overflow-auto rounded-xl border border-zinc-200 p-6 dark:border-zinc-800"
              style={{
                backgroundImage:
                  "linear-gradient(45deg, rgba(161,161,170,0.22) 25%, transparent 25%), linear-gradient(-45deg, rgba(161,161,170,0.22) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(161,161,170,0.22) 75%), linear-gradient(-45deg, transparent 75%, rgba(161,161,170,0.22) 75%)",
                backgroundSize: "16px 16px",
                backgroundPosition: "0 0, 0 8px, 8px -8px, -8px 0",
              }}
            >
              {outputUrl && (
                <img
                  src={outputUrl}
                  alt="Processed preview"
                  onClick={handleEyedropperClick}
                  className={`max-h-[540px] max-w-full rounded-sm object-contain ${
                    slug === "remove-background" ? "cursor-crosshair" : ""
                  }`}
                />
              )}
            </div>
          )}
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
