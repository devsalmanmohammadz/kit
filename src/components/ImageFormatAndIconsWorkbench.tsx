/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import { AlertCircle, Check, Copy, Download, Sparkles, Upload } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  APP_ICON_PRESETS,
  FAVICON_EXPORT_SIZES,
  buildPlaceholderSvg,
  createSamplePngBytes,
  detectImageSignature,
  encodeMultiSizeIco,
  encodeRgbaToBmp,
} from "@/lib/engines/image-binary";

export const FORMAT_ICONS_SLUGS = new Set([
  "avif-to-jpg",
  "avif-to-png",
  "bmp-to-png",
  "gif-to-png",
  "svg-to-png",
  "favicon-generator",
  "text-favicon",
  "image-to-ico",
  "app-icon-generator",
  "image-to-base64",
]);

interface ConvertedFile {
  id: string;
  inputName: string;
  inputSig: string;
  inputBytes: number;
  outputName: string;
  outputSig: string;
  outputMime: string;
  outputBytes: number;
  width: number;
  height: number;
  url: string;
  blob: Blob;
}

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

function decodeBlobToImage(blob: Blob, filename: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new Error(
          `This browser could not decode "${filename}". Verify the file is not corrupted and that your browser supports this image codec.`,
        ),
      );
    };
    img.src = url;
  });
}

function renderIconToCanvas(
  source: HTMLImageElement | null,
  size: number,
  textOpts?: {
    text: string;
    bgHex: string;
    textHex: string;
    radiusPct: number;
    fontFamily: string;
  },
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const r = Math.round(((textOpts?.radiusPct ?? 0) / 100) * (size / 2));
  if (r > 0) {
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(size - r, 0);
    ctx.quadraticCurveTo(size, 0, size, r);
    ctx.lineTo(size, size - r);
    ctx.quadraticCurveTo(size, size, size - r, size);
    ctx.lineTo(r, size);
    ctx.quadraticCurveTo(0, size, 0, size - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.clip();
  }

  if (source) {
    // Cover-fit centered square
    const scale = Math.max(size / source.naturalWidth, size / source.naturalHeight);
    const dw = source.naturalWidth * scale;
    const dh = source.naturalHeight * scale;
    ctx.drawImage(source, (size - dw) / 2, (size - dh) / 2, dw, dh);
  } else if (textOpts) {
    ctx.fillStyle = textOpts.bgHex;
    ctx.fillRect(0, 0, size, size);
    const label = textOpts.text.trim().slice(0, 3) || "AK";
    const fontSize = Math.round(size * (label.length === 1 ? 0.58 : label.length === 2 ? 0.44 : 0.34));
    ctx.fillStyle = textOpts.textHex;
    ctx.font = `700 ${fontSize}px ${textOpts.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, size / 2, size / 2 + size * 0.03);
  }
  return canvas;
}

export default function ImageFormatAndIconsWorkbench({ tool }: { tool: Tool }) {
  const slug = tool.slug;
  const inputRef = useRef<HTMLInputElement>(null);

  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState("");

  // Format conversion state
  const [jpgQuality, setJpgQuality] = useState(90);
  const [jpgBg, setJpgBg] = useState("#FFFFFF");
  const [svgScale, setSvgScale] = useState(2);
  const [svgCustomWidth, setSvgCustomWidth] = useState(1024);
  const [svgUseCustomWidth, setSvgUseCustomWidth] = useState(false);
  const [converted, setConverted] = useState<ConvertedFile[]>([]);

  // Base64 state
  const [base64Preview, setBase64Preview] = useState("");
  const [base64DataUri, setBase64DataUri] = useState("");
  const [base64Meta, setBase64Meta] = useState<{
    name: string;
    mime: string;
    sig: string;
    bytes: number;
    width: number;
    height: number;
  } | null>(null);
  const [base64Tab, setBase64Tab] = useState<"datauri" | "raw" | "html" | "css">("datauri");

  // Icon & Favicon state
  const [iconSource, setIconSource] = useState<HTMLImageElement | null>(null);
  const [iconSourceName, setIconSourceName] = useState("");
  const [icoSizes, setIcoSizes] = useState<number[]>([16, 32, 48, 64, 128, 256]);
  const [textLabel, setTextLabel] = useState("AK");
  const [textBg, setTextBg] = useState("#09090B");
  const [textColor, setTextColor] = useState("#FFFFFF");
  const [iconRadius, setIconRadius] = useState(24);
  const [iconFont, setIconFont] = useState("system-ui, -apple-system, sans-serif");
  const [iconPreviewUrl, setIconPreviewUrl] = useState("");
  const [icoDownload, setIcoDownload] = useState<{ url: string; bytes: number; sig: string; count: number } | null>(
    null,
  );
  const [iconPackBusy, setIconPackBusy] = useState(false);

  const isConverter =
    slug === "avif-to-jpg" ||
    slug === "avif-to-png" ||
    slug === "bmp-to-png" ||
    slug === "gif-to-png" ||
    slug === "svg-to-png";
  const isBase64 = slug === "image-to-base64";
  const isTextFavicon = slug === "text-favicon";
  const isIconTool =
    slug === "favicon-generator" ||
    slug === "text-favicon" ||
    slug === "image-to-ico" ||
    slug === "app-icon-generator";

  useEffect(() => {
    return () => {
      converted.forEach((c) => URL.revokeObjectURL(c.url));
    };
  }, [converted]);

  useEffect(() => {
    return () => {
      if (base64Preview) URL.revokeObjectURL(base64Preview);
    };
  }, [base64Preview]);

  useEffect(() => {
    return () => {
      if (iconPreviewUrl) URL.revokeObjectURL(iconPreviewUrl);
    };
  }, [iconPreviewUrl]);

  useEffect(() => {
    return () => {
      if (icoDownload?.url) URL.revokeObjectURL(icoDownload.url);
    };
  }, [icoDownload]);

  const targetMime = slug === "avif-to-jpg" ? "image/jpeg" : "image/png";
  const targetExt = slug === "avif-to-jpg" ? "jpg" : "png";

  const convertBlobs = useCallback(
    async (entries: Array<{ blob: Blob; name: string }>) => {
      setError("");
      const results: ConvertedFile[] = [];

      for (const { blob, name } of entries) {
        try {
          const head = new Uint8Array(await blob.slice(0, 256).arrayBuffer());
          const inputSig = detectImageSignature(head);
          const img = await decodeBlobToImage(blob, name);

          let outW = img.naturalWidth || 512;
          let outH = img.naturalHeight || 512;
          if (slug === "svg-to-png") {
            if (svgUseCustomWidth) {
              outW = Math.max(16, Math.min(4096, svgCustomWidth));
              outH = Math.max(16, Math.round((outW * (img.naturalHeight || 512)) / (img.naturalWidth || 512)));
            } else {
              outW = Math.round(outW * svgScale);
              outH = Math.round(outH * svgScale);
            }
          }

          const canvas = document.createElement("canvas");
          canvas.width = outW;
          canvas.height = outH;
          const ctx = canvas.getContext("2d");
          if (!ctx) throw new Error("Canvas 2D unavailable.");
          if (targetMime === "image/jpeg") {
            ctx.fillStyle = jpgBg;
            ctx.fillRect(0, 0, outW, outH);
          }
          ctx.drawImage(img, 0, 0, outW, outH);

          const outBlob = await canvasToBlob(canvas, targetMime, jpgQuality / 100);
          const outHead = new Uint8Array(await outBlob.slice(0, 32).arrayBuffer());
          const outputSig = detectImageSignature(outHead);

          const expectedSig = targetMime === "image/jpeg" ? "jpeg" : "png";
          if (outputSig !== expectedSig) {
            throw new Error(
              `Output verification failed for ${name}: expected ${expectedSig.toUpperCase()} bytes, got ${outputSig.toUpperCase()}.`,
            );
          }

          results.push({
            id: `${name}-${Math.random().toString(36).slice(2, 8)}`,
            inputName: name,
            inputSig: inputSig.toUpperCase(),
            inputBytes: blob.size,
            outputName: `${name.replace(/\.[^.]+$/, "")}.${targetExt}`,
            outputSig: outputSig.toUpperCase(),
            outputMime: outBlob.type || targetMime,
            outputBytes: outBlob.size,
            width: outW,
            height: outH,
            url: URL.createObjectURL(outBlob),
            blob: outBlob,
          });
        } catch (e) {
          setError(e instanceof Error ? e.message : `Failed to convert ${name}.`);
        }
      }

      if (results.length > 0) {
        setConverted((prev) => [...prev, ...results]);
      }
    },
    [slug, svgUseCustomWidth, svgCustomWidth, svgScale, targetMime, targetExt, jpgBg, jpgQuality],
  );

  // Generate live icon preview + real multi-size .ico binary
  useEffect(() => {
    if (!isIconTool) return;
    if (!isTextFavicon && !iconSource) return;
    let cancelled = false;

    const build = async () => {
      const textOpts = {
        text: textLabel,
        bgHex: textBg,
        textHex: textColor,
        radiusPct: iconRadius,
        fontFamily: iconFont,
      };
      const previewCanvas = renderIconToCanvas(isTextFavicon ? null : iconSource, 256, textOpts);
      const previewBlob = await canvasToBlob(previewCanvas, "image/png", 1);

      const sizesToPack =
        slug === "image-to-ico"
          ? icoSizes.length > 0
            ? icoSizes
            : [32]
          : [16, 32, 48];
      const frames: Array<{ size: number; png: Uint8Array }> = [];
      for (const sz of sizesToPack) {
        const c = renderIconToCanvas(isTextFavicon ? null : iconSource, sz, textOpts);
        const b = await canvasToBlob(c, "image/png", 1);
        frames.push({ size: sz, png: new Uint8Array(await b.arrayBuffer()) });
      }
      const icoBytes = encodeMultiSizeIco(frames);
      const sig = detectImageSignature(icoBytes);
      const icoBlob = new Blob([icoBytes as unknown as BlobPart], { type: "image/x-icon" });

      if (cancelled) return;
      setIconPreviewUrl(URL.createObjectURL(previewBlob));
      setIcoDownload({
        url: URL.createObjectURL(icoBlob),
        bytes: icoBytes.byteLength,
        sig: sig.toUpperCase(),
        count: frames.length,
      });
    };

    void build();
    return () => {
      cancelled = true;
    };
  }, [isIconTool, isTextFavicon, iconSource, textLabel, textBg, textColor, iconRadius, iconFont, slug, icoSizes]);

  const loadBase64Blob = async (blob: Blob, name: string) => {
    setError("");
    try {
      const head = new Uint8Array(await blob.slice(0, 64).arrayBuffer());
      const sig = detectImageSignature(head);
      const img = await decodeBlobToImage(blob, name);
      const dataUri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read file as Base64."));
        reader.readAsDataURL(blob);
      });
      setBase64Preview(URL.createObjectURL(blob));
      setBase64DataUri(dataUri);
      setBase64Meta({
        name,
        mime: blob.type || `image/${sig}`,
        sig: sig.toUpperCase(),
        bytes: blob.size,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not encode image.");
    }
  };

  const handleLoadSample = async () => {
    setError("");
    if (slug === "bmp-to-png") {
      // Build a real 24-bit Windows BMP binary locally!
      const w = 320;
      const h = 200;
      const rgba = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          rgba[i] = Math.round((x / w) * 230 + 20);
          rgba[i + 1] = Math.round((y / h) * 180 + 40);
          rgba[i + 2] = 210;
          rgba[i + 3] = 255;
        }
      }
      const bmpBytes = encodeRgbaToBmp(w, h, rgba);
      const blob = new Blob([bmpBytes as unknown as BlobPart], { type: "image/bmp" });
      await convertBlobs([{ blob, name: "sample-bitmap.bmp" }]);
    } else if (slug === "svg-to-png") {
      const svgMarkup = buildPlaceholderSvg({
        width: 512,
        height: 320,
        bgHex: "#0F172A",
        textHex: "#38BDF8",
        label: "ALLKIT SVG",
      });
      const blob = new Blob([svgMarkup], { type: "image/svg+xml" });
      await convertBlobs([{ blob, name: "sample-vector.svg" }]);
    } else if (isConverter) {
      const pngBytes = createSamplePngBytes("photo", 480, 320);
      const blob = new Blob([pngBytes as unknown as BlobPart], { type: "image/png" });
      await convertBlobs([{ blob, name: "sample-source.png" }]);
    } else if (isBase64) {
      const pngBytes = createSamplePngBytes("white-logo", 240, 240);
      const blob = new Blob([pngBytes as unknown as BlobPart], { type: "image/png" });
      await loadBase64Blob(blob, "sample-logo.png");
    } else if (isIconTool && !isTextFavicon) {
      const pngBytes = createSamplePngBytes("white-logo", 512, 512);
      const blob = new Blob([pngBytes as unknown as BlobPart], { type: "image/png" });
      const img = await decodeBlobToImage(blob, "sample-brand-logo.png");
      setIconSource(img);
      setIconSourceName("sample-brand-logo.png");
    }
  };

  const downloadZipConverted = async () => {
    const zip = new JSZip();
    converted.forEach((c) => zip.file(c.outputName, c.blob));
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-batch.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const downloadIconPackZip = async () => {
    setIconPackBusy(true);
    try {
      const zip = new JSZip();
      const textOpts = {
        text: textLabel,
        bgHex: textBg,
        textHex: textColor,
        radiusPct: iconRadius,
        fontFamily: iconFont,
      };

      if (slug === "app-icon-generator") {
        for (const preset of APP_ICON_PRESETS) {
          const c = renderIconToCanvas(iconSource, preset.size, textOpts);
          const b = await canvasToBlob(c, "image/png", 1);
          zip.file(`${preset.folder}/${preset.name}`, b);
        }
      } else {
        // Favicon pack: favicon.ico + PNG sizes + site.webmanifest
        const icoFrames: Array<{ size: number; png: Uint8Array }> = [];
        for (const sz of FAVICON_EXPORT_SIZES) {
          const c = renderIconToCanvas(isTextFavicon ? null : iconSource, sz, textOpts);
          const b = await canvasToBlob(c, "image/png", 1);
          const filename =
            sz === 180
              ? "apple-touch-icon.png"
              : sz === 192 || sz === 512
                ? `android-chrome-${sz}x${sz}.png`
                : `favicon-${sz}x${sz}.png`;
          zip.file(filename, b);
          if (sz <= 48) {
            icoFrames.push({ size: sz, png: new Uint8Array(await b.arrayBuffer()) });
          }
        }
        zip.file("favicon.ico", encodeMultiSizeIco(icoFrames));
        zip.file(
          "site.webmanifest",
          JSON.stringify(
            {
              name: "Web App",
              short_name: "App",
              icons: [
                { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
                { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
              ],
              theme_color: textBg,
              background_color: textBg,
              display: "standalone",
            },
            null,
            2,
          ),
        );
      }

      const zipBlob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = slug === "app-icon-generator" ? "app-icon-pack.zip" : "favicon-pack.zip";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setIconPackBusy(false);
    }
  };

  const faviconHtmlSnippet = `<link rel="icon" href="/favicon.ico" sizes="any">\n<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">`;

  const base64Snippet = useMemo(() => {
    if (!base64DataUri) return "";
    if (base64Tab === "datauri") return base64DataUri;
    if (base64Tab === "raw") return base64DataUri.split(",")[1] ?? "";
    if (base64Tab === "html") {
      return `<img src="${base64DataUri}" alt="${base64Meta?.name ?? "image"}" width="${base64Meta?.width ?? ""}" height="${base64Meta?.height ?? ""}" />`;
    }
    return `background-image: url("${base64DataUri}");`;
  }, [base64DataUri, base64Tab, base64Meta]);

  const copyText = async (value: string, key: string) => {
    await navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(""), 1800);
  };

  // --- IMAGE TO BASE64 ---
  if (isBase64) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-zinc-700 dark:bg-zinc-900/40">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void loadBase64Blob(f, f.name);
            }}
            className="hidden"
          />
          <Upload className="mb-2 h-6 w-6 text-zinc-500" />
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
            Select an image to encode as a verified Base64 Data URI, HTML, or CSS string
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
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
              <span>Load Sample Logo</span>
            </button>
          </div>
        </div>

        {base64Meta && (
          <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <img
                src={base64Preview}
                alt={base64Meta.name}
                className="mx-auto max-h-44 rounded-lg border border-zinc-200 dark:border-zinc-800"
              />
              <dl className="space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
                <div className="flex justify-between">
                  <dt>Detected</dt>
                  <dd className="font-semibold text-zinc-950 dark:text-zinc-50">{base64Meta.sig}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Dimensions</dt>
                  <dd>
                    {base64Meta.width}×{base64Meta.height}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt>Binary size</dt>
                  <dd>{formatBytes(base64Meta.bytes)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Base64 chars</dt>
                  <dd>{base64DataUri.length.toLocaleString()}</dd>
                </div>
              </dl>
            </div>

            <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-lg border border-zinc-200 p-0.5 dark:border-zinc-800">
                  {(
                    [
                      ["datauri", "Data URI"],
                      ["raw", "Raw Base64"],
                      ["html", "HTML <img>"],
                      ["css", "CSS url()"],
                    ] as const
                  ).map(([tab, label]) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setBase64Tab(tab)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                        base64Tab === tab
                          ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                          : "text-zinc-600 dark:text-zinc-400"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(base64Snippet, "b64")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  {copied === "b64" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied === "b64" ? "Copied" : "Copy Output"}</span>
                </button>
              </div>
              <textarea
                readOnly
                rows={8}
                value={base64Snippet}
                className="w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- ICON / FAVICON / ICO / APP ICON GENERATORS ---
  if (isIconTool) {
    return (
      <div className="space-y-6">
        {!isTextFavicon && !iconSource ? (
          <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-300 bg-zinc-50/70 p-10 text-center dark:border-zinc-700 dark:bg-zinc-900/40">
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  setIconSource(await decodeBlobToImage(f, f.name));
                  setIconSourceName(f.name);
                  setError("");
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Could not load icon source.");
                }
              }}
              className="hidden"
            />
            <Upload className="mb-3 h-7 w-7 text-zinc-500" />
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              Upload a square logo (PNG, SVG, JPG, WebP) to build real binary icons
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Upload className="h-4 w-4 shrink-0" />
                <span>Choose Logo</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <Sparkles className="h-4 w-4 shrink-0" />
                <span>Load Sample Logo</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
            <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-950">
              {!isTextFavicon && (
                <div className="flex items-center justify-between border-b border-zinc-200 pb-3 dark:border-zinc-800">
                  <span className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    {iconSourceName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setIconSource(null);
                      setIconSourceName("");
                      setIconPreviewUrl("");
                      setIcoDownload(null);
                    }}
                    className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                  >
                    Change
                  </button>
                </div>
              )}

              {isTextFavicon && (
                <div className="space-y-3">
                  <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Letters or Emoji (1–3 chars)</span>
                    <input
                      type="text"
                      maxLength={3}
                      value={textLabel}
                      onChange={(e) => setTextLabel(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-semibold text-zinc-950 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      <span>Background</span>
                      <input
                        type="color"
                        value={textBg}
                        onChange={(e) => setTextBg(e.target.value)}
                        className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                      />
                    </label>
                    <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      <span>Text</span>
                      <input
                        type="color"
                        value={textColor}
                        onChange={(e) => setTextColor(e.target.value)}
                        className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    <span>Typeface</span>
                    <select
                      value={iconFont}
                      onChange={(e) => setIconFont(e.target.value)}
                      className="w-full rounded-lg border border-zinc-300 bg-white px-2.5 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    >
                      <option value="system-ui, -apple-system, sans-serif">System Sans</option>
                      <option value="Georgia, serif">Editorial Serif</option>
                      <option value="ui-monospace, SFMono-Regular, monospace">Monospace</option>
                    </select>
                  </label>
                </div>
              )}

              <label className="block space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span>Corner Rounding</span>
                  <span>{iconRadius}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={iconRadius}
                  onChange={(e) => setIconRadius(Number(e.target.value))}
                  className="w-full accent-zinc-900 dark:accent-zinc-100"
                />
              </label>

              {slug === "image-to-ico" && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                    Embedded ICO Icon Sizes
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[16, 24, 32, 48, 64, 128, 256].map((sz) => {
                      const active = icoSizes.includes(sz);
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() =>
                            setIcoSizes((prev) =>
                              active
                                ? prev.length > 1
                                  ? prev.filter((x) => x !== sz)
                                  : prev
                                : [...prev, sz].sort((a, b) => a - b),
                            )
                          }
                          className={`rounded-md border py-1 text-xs font-medium ${
                            active
                              ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                              : "border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400"
                          }`}
                        >
                          {sz}×{sz}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {icoDownload && (
                <div className="rounded-lg bg-zinc-100 px-3 py-2 text-[11px] text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                  Verified <strong>{icoDownload.sig}</strong> binary · {icoDownload.count} embedded sizes ·{" "}
                  {formatBytes(icoDownload.bytes)}
                </div>
              )}

              {icoDownload && slug !== "app-icon-generator" && (
                <a
                  href={icoDownload.url}
                  download="favicon.ico"
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span className="truncate">Download favicon.ico</span>
                </a>
              )}

              {slug !== "image-to-ico" && (
                <button
                  type="button"
                  disabled={iconPackBusy}
                  onClick={downloadIconPackZip}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span className="truncate">
                    {iconPackBusy
                      ? "Packaging ZIP…"
                      : slug === "app-icon-generator"
                        ? `Download ${APP_ICON_PRESETS.length} App Icons (ZIP)`
                        : "Download Favicon Pack (ZIP)"}
                  </span>
                </button>
              )}
            </div>

            <div className="min-w-0 space-y-4">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-900/60">
                <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  Multi-Size Live Preview
                </p>
                <div className="flex flex-wrap items-end gap-6">
                  {[16, 32, 48, 64, 128].map((sz) => (
                    <div key={sz} className="flex flex-col items-center gap-1.5">
                      {iconPreviewUrl && (
                        <img
                          src={iconPreviewUrl}
                          alt={`${sz}px preview`}
                          style={{ width: sz, height: sz }}
                          className="rounded-xs border border-black/10 shadow-xs"
                        />
                      )}
                      <span className="font-mono text-[10px] text-zinc-500">{sz}px</span>
                    </div>
                  ))}
                </div>
              </div>

              {(slug === "favicon-generator" || slug === "text-favicon") && (
                <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      HTML &lt;head&gt; Tags
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(faviconHtmlSnippet, "html")}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
                    >
                      {copied === "html" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied === "html" ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                  <pre className="overflow-x-auto rounded-lg bg-zinc-100 p-3 font-mono text-[11px] text-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                    {faviconHtmlSnippet}
                  </pre>
                </div>
              )}

              {slug === "app-icon-generator" && (
                <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
                  <p className="mb-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Included Sizes ({APP_ICON_PRESETS.length} files across iOS, Android &amp; Web)
                  </p>
                  <div className="grid gap-1.5 text-xs text-zinc-600 sm:grid-cols-2 dark:text-zinc-400">
                    {APP_ICON_PRESETS.map((p) => (
                      <div key={`${p.folder}/${p.name}`} className="flex justify-between rounded bg-zinc-50 px-2.5 py-1 dark:bg-zinc-900">
                        <span className="truncate font-mono text-[11px]">
                          {p.folder}/{p.name}
                        </span>
                        <span className="ml-2 shrink-0 font-mono text-[11px] text-zinc-500">
                          {p.size}×{p.size}
                        </span>
                      </div>
                    ))}
                  </div>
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

  // --- FORMAT CONVERTERS (AVIF, BMP, GIF, SVG -> PNG/JPG) ---
  return (
    <div className="space-y-6">
      <div className="grid gap-4 rounded-xl border border-zinc-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-3 dark:border-zinc-800 dark:bg-zinc-950">
        {slug === "avif-to-jpg" ? (
          <>
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <div className="flex justify-between">
                <span>JPEG Quality</span>
                <span>{jpgQuality}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                value={jpgQuality}
                onChange={(e) => setJpgQuality(Number(e.target.value))}
                className="w-full accent-zinc-900 dark:accent-zinc-100"
              />
            </label>
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>Transparency Matte Color</span>
              <input
                type="color"
                value={jpgBg}
                onChange={(e) => setJpgBg(e.target.value)}
                className="h-9 w-full rounded border border-zinc-300 bg-transparent p-0.5 dark:border-zinc-700"
              />
            </label>
          </>
        ) : slug === "svg-to-png" ? (
          <>
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <span>Scale Multiplier</span>
              <select
                value={svgScale}
                disabled={svgUseCustomWidth}
                onChange={(e) => setSvgScale(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              >
                <option value={1}>1× (Native SVG size)</option>
                <option value={2}>2× (Retina / HiDPI)</option>
                <option value={3}>3× (Print / Crisp)</option>
                <option value={4}>4× (Ultra HD)</option>
              </select>
            </label>
            <label className="space-y-1 text-xs font-medium text-zinc-700 dark:text-zinc-300">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={svgUseCustomWidth}
                  onChange={(e) => setSvgUseCustomWidth(e.target.checked)}
                />
                <span>Custom Width (px)</span>
              </div>
              <input
                type="number"
                min={16}
                max={4096}
                disabled={!svgUseCustomWidth}
                value={svgCustomWidth}
                onChange={(e) => setSvgCustomWidth(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-900 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
              />
            </label>
          </>
        ) : (
          <div className="text-xs text-zinc-600 sm:col-span-2 lg:col-span-3 dark:text-zinc-400">
            Decodes your local file via the browser image engine, re-encodes as real lossless <strong>PNG</strong>, and verifies output magic bytes (<code className="font-mono">89 50 4E 47</code>) before download.
          </div>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const files = Array.from(e.dataTransfer.files).map((f) => ({ blob: f, name: f.name }));
          void convertBlobs(files);
        }}
        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-9 text-center transition-colors ${
          dragging
            ? "border-zinc-950 bg-zinc-100 dark:border-white dark:bg-zinc-900"
            : "border-zinc-300 bg-zinc-50/70 dark:border-zinc-700 dark:bg-zinc-900/40"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={slug === "svg-to-png" ? ".svg,image/svg+xml" : "image/*"}
          multiple
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []).map((f) => ({ blob: f, name: f.name }));
            void convertBlobs(files);
          }}
          className="hidden"
        />
        <Upload className="mb-2 h-6 w-6 text-zinc-500" />
        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
          Drop one or more files to convert to {targetExt.toUpperCase()}
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <Upload className="h-4 w-4 shrink-0" />
            <span>Select Files</span>
          </button>
          <button
            type="button"
            onClick={handleLoadSample}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-900 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>
              {slug === "bmp-to-png"
                ? "Convert Sample BMP"
                : slug === "svg-to-png"
                  ? "Rasterize Sample SVG"
                  : "Convert Sample Image"}
            </span>
          </button>
        </div>
      </div>

      {converted.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              Converted Files ({converted.length})
            </span>
            <div className="flex gap-2">
              {converted.length > 1 && (
                <button
                  type="button"
                  onClick={downloadZipConverted}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Download All (ZIP)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setConverted([])}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {converted.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-950"
              >
                <img
                  src={item.url}
                  alt={item.outputName}
                  className="h-16 w-16 shrink-0 rounded-lg border border-zinc-200 object-cover dark:border-zinc-800"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                    {item.outputName}
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    {item.inputSig} → <strong className="text-emerald-600 dark:text-emerald-400">{item.outputSig}</strong>{" "}
                    · {item.width}×{item.height} · {formatBytes(item.outputBytes)}
                  </p>
                  <a
                    href={item.url}
                    download={item.outputName}
                    className="mt-2 inline-flex min-h-8 items-center gap-1.5 rounded-md bg-zinc-950 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Download</span>
                  </a>
                </div>
              </div>
            ))}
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
