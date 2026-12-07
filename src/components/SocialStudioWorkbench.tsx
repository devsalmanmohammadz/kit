"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Copy, Download, Eye, EyeOff, Upload } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  PLATFORM_LIMITS,
  SOCIAL_PRESETS,
  formatHashtags,
  formatLineBreaks,
  formatSocialCaption,
  type SocialCanvasPreset,
} from "@/lib/engines/social-studio";

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const TEXTAREA_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

function downloadText(content: string, filename: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function CopyBtn({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      disabled={!text}
      onClick={async () => {
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          // Ignore clipboard permissions in headless mode
        }
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
      className={`${SECONDARY_BTN} disabled:opacity-40`}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : label}
    </button>
  );
}

function wrapCanvasLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

export default function SocialStudioWorkbench({ tool }: { tool: Tool }) {
  if (tool.slug === "caption-formatter") return <CaptionFormatterTool />;
  if (tool.slug === "line-break-formatter") return <LineBreakFormatterTool />;
  if (tool.slug === "hashtag-formatter") return <HashtagFormatterTool />;
  if (tool.slug === "profile-picture-maker") return <ProfilePictureMakerTool />;
  return <SocialGraphicCanvasTool initialSlug={tool.slug} />;
}

function SocialGraphicCanvasTool({ initialSlug }: { initialSlug: string }) {
  const [presetSlug, setPresetSlug] = useState(SOCIAL_PRESETS[initialSlug] ? initialSlug : "social-image-maker");
  const preset: SocialCanvasPreset = SOCIAL_PRESETS[presetSlug] ?? SOCIAL_PRESETS["social-image-maker"];

  const [title, setTitle] = useState(preset.defaultTitle);
  const [subtitle, setSubtitle] = useState(preset.defaultSubtitle);
  const [badge, setBadge] = useState(preset.defaultBadge);
  const [bgFrom, setBgFrom] = useState(preset.bgFrom);
  const [bgTo, setBgTo] = useState(preset.bgTo);
  const [textColor, setTextColor] = useState("#ffffff");
  const [showGuides, setShowGuides] = useState(true);
  const [format, setFormat] = useState<"image/png" | "image/jpeg" | "image/webp">("image/png");
  const [bgImage, setBgImage] = useState<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const drawScene = (canvas: HTMLCanvasElement, includeGuide: boolean) => {
    canvas.width = preset.width;
    canvas.height = preset.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, preset.width, preset.height);
    grad.addColorStop(0, bgFrom);
    grad.addColorStop(1, bgTo);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, preset.width, preset.height);

    if (bgImage) {
      const scale = Math.max(preset.width / bgImage.width, preset.height / bgImage.height);
      const dw = bgImage.width * scale;
      const dh = bgImage.height * scale;
      ctx.drawImage(bgImage, (preset.width - dw) / 2, (preset.height - dh) / 2, dw, dh);
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.fillRect(0, 0, preset.width, preset.height);
    }

    // Subtle geometric accent circle
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.beginPath();
    ctx.arc(preset.width * 0.85, preset.height * 0.18, Math.min(preset.width, preset.height) * 0.35, 0, Math.PI * 2);
    ctx.fill();

    const baseUnit = Math.min(preset.width, preset.height);
    const padX = preset.width * 0.09;
    const maxW = preset.width - padX * 2;
    const titleSize = Math.round(baseUnit * 0.11);
    const subSize = Math.round(baseUnit * 0.048);
    const badgeSize = Math.round(baseUnit * 0.032);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const centerX = preset.width / 2;
    let cursorY = preset.height * 0.38;

    if (badge.trim()) {
      ctx.font = `700 ${badgeSize}px system-ui, -apple-system, sans-serif`;
      const bw = ctx.measureText(badge.trim()).width + badgeSize * 1.8;
      const bh = badgeSize * 2;
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.beginPath();
      ctx.roundRect(centerX - bw / 2, cursorY - bh / 2 - titleSize * 0.7, bw, bh, bh / 2);
      ctx.fill();
      ctx.fillStyle = textColor;
      ctx.fillText(badge.trim(), centerX, cursorY - titleSize * 0.7);
      cursorY += badgeSize * 0.6;
    }

    ctx.fillStyle = textColor;
    ctx.font = `800 ${titleSize}px system-ui, -apple-system, sans-serif`;
    const titleLines = wrapCanvasLines(ctx, title, maxW).slice(0, 4);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, centerX, cursorY + idx * titleSize * 1.16);
    });

    if (subtitle.trim()) {
      ctx.font = `500 ${subSize}px system-ui, -apple-system, sans-serif`;
      ctx.globalAlpha = 0.86;
      const subLines = wrapCanvasLines(ctx, subtitle, maxW * 0.9).slice(0, 3);
      const subStartY = cursorY + titleLines.length * titleSize * 1.16 + subSize * 0.9;
      subLines.forEach((line, idx) => {
        ctx.fillText(line, centerX, subStartY + idx * subSize * 1.35);
      });
      ctx.globalAlpha = 1;
    }

    if (includeGuide && preset.safeGuide) {
      const g = preset.safeGuide;
      const gx = g.xPct * preset.width;
      const gy = g.yPct * preset.height;
      const gw = g.wPct * preset.width;
      const gh = g.hPct * preset.height;
      ctx.save();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.9)";
      ctx.lineWidth = Math.max(3, Math.round(baseUnit * 0.004));
      ctx.setLineDash([14, 10]);
      if (g.circle) {
        ctx.beginPath();
        ctx.arc(gx + gw / 2, gy + gh / 2, Math.min(gw, gh) / 2, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeRect(gx, gy, gw, gh);
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    if (canvasRef.current) drawScene(canvasRef.current, showGuides);
  });

  const handleDownload = () => {
    const exportCanvas = document.createElement("canvas");
    drawScene(exportCanvas, false);
    const ext = format === "image/png" ? "png" : format === "image/jpeg" ? "jpg" : "webp";
    exportCanvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${preset.slug}-${preset.width}x${preset.height}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
    }, format, 0.94);
  };

  const handleUploadBg = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== "string") return;
      const img = new Image();
      img.onload = () => setBgImage(img);
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {initialSlug === "social-image-maker" && (
          <select
            value={presetSlug}
            onChange={(e) => {
              const next = SOCIAL_PRESETS[e.target.value];
              setPresetSlug(e.target.value);
              if (next) {
                setTitle(next.defaultTitle);
                setSubtitle(next.defaultSubtitle);
                setBadge(next.defaultBadge);
                setBgFrom(next.bgFrom);
                setBgTo(next.bgTo);
              }
            }}
            className={INPUT_CLS}
          >
            {Object.values(SOCIAL_PRESETS)
              .filter((p) => p.slug !== "profile-picture-maker")
              .map((p) => (
                <option key={p.slug} value={p.slug}>{p.label}</option>
              ))}
          </select>
        )}
        <span className="rounded-lg bg-zinc-100 px-2.5 py-1 font-mono text-xs text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
          {preset.width} × {preset.height} px
        </span>
        <button type="button" onClick={() => setShowGuides((v) => !v)} className={SECONDARY_BTN}>
          {showGuides ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          {showGuides ? `Hide ${preset.safeGuideLabel}` : "Show Safe Guides"}
        </button>
        <label className={`${SECONDARY_BTN} cursor-pointer`}>
          <Upload className="h-3.5 w-3.5" /> Background Photo
          <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUploadBg(e.target.files?.[0])} />
        </label>
        <div className="ml-auto flex items-center gap-2">
          <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className={INPUT_CLS}>
            <option value="image/png">PNG</option>
            <option value="image/jpeg">JPEG</option>
            <option value="image/webp">WebP</option>
          </select>
          <button type="button" onClick={handleDownload} className={PRIMARY_BTN}>
            <Download className="h-4 w-4" /> Download Image
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-100 p-4 dark:border-zinc-800 dark:bg-zinc-950">
          <canvas
            ref={canvasRef}
            className="max-h-[420px] max-w-full rounded-lg shadow-lg"
            style={{ aspectRatio: `${preset.width} / ${preset.height}` }}
          />
        </div>
        <div className="space-y-3">
          <label className="block space-y-1 text-xs text-zinc-500">
            Badge / Eyebrow
            <input type="text" value={badge} onChange={(e) => setBadge(e.target.value)} className={`${INPUT_CLS} w-full`} />
          </label>
          <label className="block space-y-1 text-xs text-zinc-500">
            Headline
            <textarea rows={3} value={title} onChange={(e) => setTitle(e.target.value)} className={TEXTAREA_CLS} />
          </label>
          <label className="block space-y-1 text-xs text-zinc-500">
            Subtitle
            <input type="text" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className={`${INPUT_CLS} w-full`} />
          </label>
          <div className="flex flex-wrap gap-4 pt-1 text-xs text-zinc-600 dark:text-zinc-300">
            <label>Start <input type="color" value={bgFrom} onChange={(e) => setBgFrom(e.target.value)} /></label>
            <label>End <input type="color" value={bgTo} onChange={(e) => setBgTo(e.target.value)} /></label>
            <label>Text <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} /></label>
          </div>
          {bgImage && (
            <button type="button" onClick={() => setBgImage(null)} className={SECONDARY_BTN}>
              Remove Background Photo
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ProfilePictureMakerTool() {
  const [initials, setInitials] = useState("AK");
  const [shape, setShape] = useState<"circle" | "square">("circle");
  const [bgFrom, setBgFrom] = useState("#2563eb");
  const [bgTo, setBgTo] = useState("#7c3aed");
  const [ringColor, setRingColor] = useState("#ffffff");
  const [ringWidth, setRingWidth] = useState(24);
  const [zoom, setZoom] = useState(1);
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const drawAvatar = (canvas: HTMLCanvasElement) => {
    const size = 800;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, size, size);

    ctx.save();
    if (shape === "circle") {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 4, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
    }

    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, bgFrom);
    grad.addColorStop(1, bgTo);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    if (photo) {
      const baseScale = Math.max(size / photo.width, size / photo.height) * zoom;
      const dw = photo.width * baseScale;
      const dh = photo.height * baseScale;
      ctx.drawImage(photo, (size - dw) / 2, (size - dh) / 2, dw, dh);
    } else {
      ctx.fillStyle = "#ffffff";
      ctx.font = "800 280px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(initials.slice(0, 3).toUpperCase() || "AK", size / 2, size / 2 + 10);
    }
    ctx.restore();

    if (ringWidth > 0) {
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = ringWidth;
      if (shape === "circle") {
        ctx.beginPath();
        ctx.arc(size / 2, size / 2, size / 2 - ringWidth / 2 - 2, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeRect(ringWidth / 2, ringWidth / 2, size - ringWidth, size - ringWidth);
      }
    }
  };

  useEffect(() => {
    if (canvasRef.current) drawAvatar(canvasRef.current);
  });

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `avatar-${shape}-800x800.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  };

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="grid place-items-center rounded-2xl border border-zinc-200 bg-zinc-100 p-6 dark:border-zinc-800 dark:bg-zinc-950">
        <canvas ref={canvasRef} className="size-64 rounded-lg" />
      </div>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setShape("circle")} className={shape === "circle" ? PRIMARY_BTN : SECONDARY_BTN}>Round Avatar</button>
          <button type="button" onClick={() => setShape("square")} className={shape === "square" ? PRIMARY_BTN : SECONDARY_BTN}>Square Avatar</button>
          <label className={`${SECONDARY_BTN} cursor-pointer`}>
            <Upload className="h-3.5 w-3.5" /> Upload Photo
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = new FileReader();
                r.onload = () => {
                  if (typeof r.result !== "string") return;
                  const img = new Image();
                  img.onload = () => setPhoto(img);
                  img.src = r.result;
                };
                r.readAsDataURL(f);
              }}
            />
          </label>
        </div>
        {!photo ? (
          <label className="block space-y-1 text-xs text-zinc-500">
            Monogram Initials
            <input type="text" maxLength={3} value={initials} onChange={(e) => setInitials(e.target.value)} className={`${INPUT_CLS} w-32 font-mono uppercase`} />
          </label>
        ) : (
          <label className="block text-xs text-zinc-500">
            Photo Zoom ({zoom.toFixed(2)}×)
            <input type="range" min={1} max={2.5} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full" />
          </label>
        )}
        <label className="block text-xs text-zinc-500">
          Ring Border ({ringWidth}px)
          <input type="range" min={0} max={48} value={ringWidth} onChange={(e) => setRingWidth(Number(e.target.value))} className="w-full" />
        </label>
        <div className="flex flex-wrap gap-4 text-xs">
          <label>Gradient 1 <input type="color" value={bgFrom} onChange={(e) => setBgFrom(e.target.value)} /></label>
          <label>Gradient 2 <input type="color" value={bgTo} onChange={(e) => setBgTo(e.target.value)} /></label>
          <label>Ring <input type="color" value={ringColor} onChange={(e) => setRingColor(e.target.value)} /></label>
        </div>
        <button type="button" onClick={handleDownload} className={PRIMARY_BTN}>
          <Download className="h-4 w-4" /> Download 800×800 PNG
        </button>
      </div>
    </div>
  );
}

function CaptionFormatterTool() {
  const [platform, setPlatform] = useState<keyof typeof PLATFORM_LIMITS>("instagram");
  const [hook, setHook] = useState("Stop uploading private files to random websites.");
  const [body, setBody] = useState("Every tool in ALLKIT runs 100% locally in your browser.\n\nNo sign-up walls.\nNo server queues.");
  const [cta, setCta] = useState("Bookmark this post for your next project ↓");
  const [hashtagsRaw, setHashtagsRaw] = useState("web dev, privacy first, browser tools, productivity");
  const [preserveBlankLines, setPreserveBlankLines] = useState(true);
  const [hashtagStyle, setHashtagStyle] = useState<"camel" | "lower" | "upper">("camel");

  const res = useMemo(
    () => formatSocialCaption({ hook, body, cta, hashtagsRaw, platform, preserveBlankLines, hashtagStyle }),
    [hook, body, cta, hashtagsRaw, platform, preserveBlankLines, hashtagStyle],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {Object.entries(PLATFORM_LIMITS).map(([key, info]) => (
          <button key={key} type="button" onClick={() => setPlatform(key)} className={platform === key ? PRIMARY_BTN : SECONDARY_BTN}>
            {info.name}
          </button>
        ))}
        <span className={`ml-auto font-mono text-xs font-semibold ${res.overLimit ? "text-red-600" : "text-zinc-500"}`}>
          {res.chars} / {res.maxChars} chars · {res.hashtagCount} tags
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          <label className="block space-y-1 text-xs text-zinc-500">Opening Hook<input type="text" value={hook} onChange={(e) => setHook(e.target.value)} className={`${INPUT_CLS} w-full`} /></label>
          <label className="block space-y-1 text-xs text-zinc-500">Body Copy<textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} className={TEXTAREA_CLS} /></label>
          <label className="block space-y-1 text-xs text-zinc-500">Call to Action<input type="text" value={cta} onChange={(e) => setCta(e.target.value)} className={`${INPUT_CLS} w-full`} /></label>
          <label className="block space-y-1 text-xs text-zinc-500">Hashtags (comma or newline separated)<input type="text" value={hashtagsRaw} onChange={(e) => setHashtagsRaw(e.target.value)} className={`${INPUT_CLS} w-full`} /></label>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5"><input type="checkbox" checked={preserveBlankLines} onChange={(e) => setPreserveBlankLines(e.target.checked)} /> Preserve blank lines</label>
            <select value={hashtagStyle} onChange={(e) => setHashtagStyle(e.target.value as "camel" | "lower" | "upper")} className={INPUT_CLS}>
              <option value="camel">#CamelCase</option>
              <option value="lower">#lowercase</option>
              <option value="upper">#UPPERCASE</option>
            </select>
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-500">Ready-to-Paste Caption</span>
            <div className="flex gap-2">
              <CopyBtn text={res.output} label="Copy Caption" />
              <button type="button" onClick={() => downloadText(res.output, `${platform}-caption.txt`)} className={SECONDARY_BTN}>
                <Download className="h-3.5 w-3.5" /> .txt
              </button>
            </div>
          </div>
          <textarea rows={10} readOnly value={res.output} className={TEXTAREA_CLS} />
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <div className="font-semibold text-zinc-500">Feed Fold Preview</div>
            <p className="mt-1 whitespace-pre-wrap text-zinc-800 dark:text-zinc-200">
              {res.hookPreview}
              {res.isTruncatedAtFold && <span className="font-semibold text-zinc-400"> …more</span>}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function LineBreakFormatterTool() {
  const [input, setInput] = useState("Line one of your post.\n\nParagraph two with a preserved blank gap above.\n\nFinal takeaway!");
  const [strategy, setStrategy] = useState<"braille-blank" | "dot-spacer" | "clean-newlines">("braille-blank");
  const res = useMemo(() => formatLineBreaks(input, strategy), [input, strategy]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select value={strategy} onChange={(e) => setStrategy(e.target.value as typeof strategy)} className={INPUT_CLS}>
          <option value="braille-blank">Invisible Blank Spacer (Instagram / LinkedIn)</option>
          <option value="dot-spacer">Minimal Dot Spacer (·)</option>
          <option value="clean-newlines">Clean Trailing Spaces Only</option>
        </select>
        <span className="font-mono text-xs text-zinc-500">
          {res.preservedBreaks} blank line(s) preserved · {res.lineCount} lines
        </span>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={res.output} label="Copy Formatted" />
          <button type="button" onClick={() => downloadText(res.output, "formatted-post.txt")} className={PRIMARY_BTN}>
            <Download className="h-4 w-4" /> Download .txt
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <textarea rows={8} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} aria-label="Post text with blank lines" />
        <textarea rows={8} readOnly value={res.output} className={TEXTAREA_CLS} aria-label="Formatted line breaks output" />
      </div>
    </div>
  );
}

function HashtagFormatterTool() {
  const [input, setInput] = useState("web development, UI design, browser tools, ui design, #local-first, Open Source");
  const [style, setStyle] = useState<"camel" | "lower" | "upper">("camel");
  const [separator, setSeparator] = useState<"space" | "newline">("space");
  const [maxCount, setMaxCount] = useState(30);
  const res = useMemo(() => formatHashtags(input, { style, separator, maxCount }), [input, style, separator, maxCount]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select value={style} onChange={(e) => setStyle(e.target.value as "camel" | "lower" | "upper")} className={INPUT_CLS}>
          <option value="camel">#CamelCase (Accessible)</option>
          <option value="lower">#lowercase</option>
          <option value="upper">#UPPERCASE</option>
        </select>
        <select value={separator} onChange={(e) => setSeparator(e.target.value as "space" | "newline")} className={INPUT_CLS}>
          <option value="space">Space separated</option>
          <option value="newline">One per line</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          Max
          <input type="number" min={1} max={50} value={maxCount} onChange={(e) => setMaxCount(Math.max(1, Number(e.target.value) || 30))} className={`${INPUT_CLS} w-16 font-mono`} />
        </label>
        <span className="font-mono text-xs text-zinc-500">
          {res.tags.length} unique · {res.duplicatesRemoved} duplicate(s) removed
        </span>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={res.output} label="Copy Hashtags" />
          <button type="button" onClick={() => downloadText(res.output, "hashtags.txt")} className={PRIMARY_BTN}>
            <Download className="h-4 w-4" /> Download .txt
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <textarea rows={5} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} aria-label="Keywords to turn into hashtags" />
        <textarea rows={5} readOnly value={res.output} className={TEXTAREA_CLS} aria-label="Formatted hashtags output" />
      </div>
    </div>
  );
}
