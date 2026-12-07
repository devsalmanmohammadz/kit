"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, CheckCircle2, Copy, Download, RefreshCw, ShieldAlert, Upload } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  FONT_PAIRINGS,
  buildCssBlob,
  buildCssButtonCode,
  buildCssNoiseSvg,
  buildFontPairingCss,
  buildNeoBrutalismCss,
  buildNeumorphismCss,
  buildTextShadowCss,
  calculateResponsiveClamp,
  generateSpacingScale,
  inspectFontBinary,
  inspectSvgMarkup,
  type FontBinaryReport,
  type TextShadowLayer,
} from "@/lib/engines/design-studio";

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const TEXTAREA_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

function downloadFile(content: string, filename: string, mime = "text/css;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function CopyBtn({ text, label = "Copy CSS" }: { text: string; label?: string }) {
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
          // Ignore headless clipboard restrictions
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

export default function DesignStudioWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "font-pairing":
      return <FontPairingTool />;
    case "font-inspector":
      return <FontInspectorTool />;
    case "svg-inspector":
      return <SvgInspectorTool />;
    case "spacing-calculator":
      return <SpacingCalculatorTool />;
    case "text-shadow-generator":
      return <TextShadowTool />;
    case "neumorphism-generator":
      return <NeumorphismTool />;
    case "neo-brutalism-generator":
      return <NeoBrutalismTool />;
    case "css-button-generator":
      return <CssButtonTool />;
    case "css-blob-generator":
      return <CssBlobTool />;
    case "css-noise-generator":
      return <CssNoiseTool />;
    case "responsive-font-calculator":
      return <ResponsiveFontTool />;
    default:
      return null;
  }
}

function FontPairingTool() {
  const [presetId, setPresetId] = useState(FONT_PAIRINGS[0].id);
  const preset = FONT_PAIRINGS.find((p) => p.id === presetId) ?? FONT_PAIRINGS[0];
  const [headingSize, setHeadingSize] = useState(38);
  const [bodySize, setBodySize] = useState(16);
  const [lineHeight, setLineHeight] = useState(1.65);
  const [headline, setHeadline] = useState(preset.sampleTitle);
  const [body, setBody] = useState(preset.sampleBody);
  const css = useMemo(() => buildFontPairingCss(preset, headingSize, bodySize, lineHeight), [preset, headingSize, bodySize, lineHeight]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FONT_PAIRINGS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => {
              setPresetId(p.id);
              setHeadline(p.sampleTitle);
              setBody(p.sampleBody);
            }}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              p.id === presetId
                ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            }`}
          >
            {p.name}
          </button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">
          Heading Size ({headingSize}px)
          <input type="range" min={24} max={64} value={headingSize} onChange={(e) => setHeadingSize(Number(e.target.value))} className="w-full" />
        </label>
        <label className="space-y-1 text-xs text-zinc-500">
          Body Size ({bodySize}px)
          <input type="range" min={13} max={24} value={bodySize} onChange={(e) => setBodySize(Number(e.target.value))} className="w-full" />
        </label>
        <label className="space-y-1 text-xs text-zinc-500">
          Line Height ({lineHeight})
          <input type="range" min={1.2} max={2.0} step={0.05} value={lineHeight} onChange={(e) => setLineHeight(Number(e.target.value))} className="w-full" />
        </label>
      </div>
      <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mb-3 text-[11px] font-mono text-zinc-500">
          {preset.headingFont} + {preset.bodyFont} · {preset.vibe}
        </div>
        <h2 style={{ fontFamily: preset.headingStack, fontWeight: preset.headingWeight, fontSize: `${headingSize}px`, lineHeight: 1.15 }}>
          {headline}
        </h2>
        <p className="mt-3 max-w-2xl text-zinc-600 dark:text-zinc-300" style={{ fontFamily: preset.bodyStack, fontWeight: preset.bodyWeight, fontSize: `${bodySize}px`, lineHeight }}>
          {body}
        </p>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-500">Generated CSS Tokens</span>
          <div className="flex gap-2">
            <CopyBtn text={css} />
            <button type="button" onClick={() => downloadFile(css, `${preset.id}-typography.css`)} className={PRIMARY_BTN}>
              <Download className="h-4 w-4" /> Download .css
            </button>
          </div>
        </div>
        <pre className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-4 font-mono text-xs text-zinc-100 dark:border-zinc-800">{css}</pre>
      </div>
    </div>
  );
}

function FontInspectorTool() {
  const [fontName, setFontName] = useState("Built-in System Specimen (Plus Jakarta Sans)");
  const [fontFamilyCss, setFontFamilyCss] = useState("var(--font-jakarta), system-ui, sans-serif");
  const [sampleText, setSampleText] = useState("Sphinx of black quartz, judge my vow — 0123456789");
  const [report, setReport] = useState<FontBinaryReport | null>(null);
  const [error, setError] = useState("");

  const handleUpload = async (file?: File) => {
    if (!file) return;
    setError("");
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const parsed = inspectFontBinary(bytes);
    setReport(parsed);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    try {
      const faceName = `AllkitLoadedFont_${Date.now()}`;
      const face = new FontFace(faceName, buf);
      await face.load();
      document.fonts.add(face);
      setFontName(file.name);
      setFontFamilyCss(`"${faceName}", sans-serif`);
    } catch {
      setError("Binary headers were parsed, but the browser could not render this font face.");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className={`${PRIMARY_BTN} cursor-pointer`}>
          <Upload className="h-4 w-4" /> Load Font (.ttf, .otf, .woff, .woff2)
          <input type="file" accept=".ttf,.otf,.woff,.woff2,font/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0])} />
        </label>
        <input
          type="text"
          value={sampleText}
          onChange={(e) => setSampleText(e.target.value)}
          className={`${INPUT_CLS} min-w-[220px] flex-1`}
          aria-label="Font specimen preview text"
        />
      </div>
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}
      {report && !report.error && (
        <div className="grid gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="text-[11px] text-zinc-500">Format</div>
            <div className="mt-1 text-xs font-bold">{report.format}</div>
          </div>
          <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="text-[11px] text-zinc-500">SFNT Tables</div>
            <div className="mt-1 font-mono text-sm font-bold">{report.numTables}</div>
          </div>
          <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="text-[11px] text-zinc-500">Variable / Kerning</div>
            <div className="mt-1 text-xs font-semibold">
              {report.hasVariableAxes ? "Variable" : "Static"} · {report.hasKerning ? "GPOS/kern" : "No kern"}
            </div>
          </div>
          <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
            <div className="text-[11px] text-zinc-500">File Size</div>
            <div className="mt-1 font-mono text-sm font-bold">{(report.sizeBytes / 1024).toFixed(1)} KB</div>
          </div>
        </div>
      )}
      <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="font-mono text-xs text-zinc-500">{fontName}</div>
        {[42, 28, 20, 15].map((size) => (
          <div key={size} className="border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
            <span className="font-mono text-[10px] text-zinc-400">{size}px</span>
            <p className="mt-0.5 break-words" style={{ fontFamily: fontFamilyCss, fontSize: `${size}px`, lineHeight: 1.25 }}>
              {sampleText}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SvgInspectorTool() {
  const [svg, setSvg] = useState(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">\n  <rect x="10" y="10" width="100" height="100" rx="22" fill="#2563eb" />\n  <circle cx="60" cy="60" r="28" fill="#ffffff" />\n</svg>`,
  );
  const report = useMemo(() => inspectSvgMarkup(svg), [svg]);
  const jsonReport = useMemo(() => JSON.stringify(report, null, 2), [report]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold ${
            report.safeStatus === "safe"
              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
              : report.safeStatus === "warning"
                ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
          }`}
        >
          {report.safeStatus === "safe" ? <CheckCircle2 className="h-3.5 w-3.5" /> : report.safeStatus === "warning" ? <AlertTriangle className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
          Security audit: {report.safeStatus.toUpperCase()}
        </span>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={jsonReport} label="Copy JSON" />
          <button type="button" onClick={() => downloadFile(jsonReport, "svg-audit.json", "application/json")} className={SECONDARY_BTN}>
            <Download className="h-3.5 w-3.5" /> Download Report
          </button>
        </div>
      </div>

      {report.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {report.error}
        </div>
      )}

      {report.hazards.length > 0 && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <strong>Detected Hazards:</strong>
          <ul className="mt-1 list-disc pl-5">
            {report.hazards.map((h) => <li key={h}>{h}</li>)}
          </ul>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800"><div className="text-[11px] text-zinc-500">viewBox</div><div className="mt-1 font-mono text-sm font-bold">{report.viewBox}</div></div>
        <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800"><div className="text-[11px] text-zinc-500">Dimensions</div><div className="mt-1 font-mono text-sm font-bold">{report.width} × {report.height}</div></div>
        <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800"><div className="text-[11px] text-zinc-500">Elements</div><div className="mt-1 font-mono text-sm font-bold">{report.totalElements}</div></div>
        <div className="rounded-xl border border-zinc-200 p-3 dark:border-zinc-800"><div className="text-[11px] text-zinc-500">Size</div><div className="mt-1 font-mono text-sm font-bold">{report.byteSize} B</div></div>
      </div>

      <textarea rows={7} value={svg} onChange={(e) => setSvg(e.target.value)} className={TEXTAREA_CLS} aria-label="SVG markup to inspect" />
      <div className="flex flex-wrap gap-2">
        {Object.entries(report.elementCounts).map(([tag, count]) => (
          <span key={tag} className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950">
            &lt;{tag}&gt; ×{count}
          </span>
        ))}
      </div>
    </div>
  );
}

function SpacingCalculatorTool() {
  const [baseUnit, setBaseUnit] = useState(4);
  const [rootPx, setRootPx] = useState(16);
  const scale = useMemo(() => generateSpacingScale(baseUnit, rootPx), [baseUnit, rootPx]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
          Base unit (px)
          <input type="number" min={1} max={16} value={baseUnit} onChange={(e) => setBaseUnit(Math.max(1, Number(e.target.value) || 4))} className={`${INPUT_CLS} w-20 font-mono`} />
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
          Root font (px)
          <input type="number" min={10} max={24} value={rootPx} onChange={(e) => setRootPx(Math.max(10, Number(e.target.value) || 16))} className={`${INPUT_CLS} w-20 font-mono`} />
        </label>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={scale.css} label="Copy CSS Tokens" />
          <button type="button" onClick={() => downloadFile(scale.css, "spacing-tokens.css")} className={PRIMARY_BTN}>
            <Download className="h-4 w-4" /> Download .css
          </button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2">Token</th>
              <th className="px-3 py-2">Pixels</th>
              <th className="px-3 py-2">REM</th>
              <th className="px-3 py-2">Visual Bar</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
            {scale.tokens.map((t) => (
              <tr key={t.token} className="bg-white dark:bg-zinc-950">
                <td className="px-3 py-2 font-semibold">{t.token}</td>
                <td className="px-3 py-2">{t.px}px</td>
                <td className="px-3 py-2">{t.rem}rem</td>
                <td className="px-3 py-2">
                  <div className="h-3 rounded bg-blue-600" style={{ width: `${Math.min(240, t.px)}px` }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TextShadowTool() {
  const [text, setText] = useState("ALLKIT STUDIO");
  const [layers, setLayers] = useState<TextShadowLayer[]>([
    { x: 3, y: 3, blur: 0, color: "#2563eb" },
    { x: 6, y: 6, blur: 0, color: "#0f172a" },
  ]);
  const css = useMemo(() => buildTextShadowCss(layers), [layers]);
  const shadowValue = layers.map((l) => `${l.x}px ${l.y}px ${l.blur}px ${l.color}`).join(", ");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setLayers([{ x: 3, y: 3, blur: 0, color: "#2563eb" }, { x: 6, y: 6, blur: 0, color: "#0f172a" }])} className={SECONDARY_BTN}>Layered 3D</button>
        <button type="button" onClick={() => setLayers([{ x: 0, y: 0, blur: 10, color: "#38bdf8" }, { x: 0, y: 0, blur: 24, color: "#2563eb" }])} className={SECONDARY_BTN}>Soft Glow</button>
        <button type="button" onClick={() => setLayers([{ x: 4, y: 4, blur: 0, color: "#111111" }])} className={SECONDARY_BTN}>Neo-Brutal</button>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={css} />
          <button type="button" onClick={() => downloadFile(`.headline {\n  ${css}\n}`, "text-shadow.css")} className={PRIMARY_BTN}>
            <Download className="h-4 w-4" /> Download .css
          </button>
        </div>
      </div>
      <div className="grid place-items-center rounded-2xl border border-zinc-200 bg-zinc-50 p-10 text-center dark:border-zinc-800 dark:bg-zinc-950">
        <div className="text-4xl font-black tracking-tight sm:text-5xl" style={{ textShadow: shadowValue }}>{text}</div>
      </div>
      <input type="text" value={text} onChange={(e) => setText(e.target.value)} className={`${INPUT_CLS} w-full`} aria-label="Preview headline" />
      <div className="space-y-2">
        {layers.map((layer, idx) => (
          <div key={idx} className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 p-3 sm:grid-cols-4 dark:border-zinc-800">
            <label className="text-xs text-zinc-500">X ({layer.x}px)<input type="range" min={-20} max={20} value={layer.x} onChange={(e) => setLayers((ls) => ls.map((x, i) => (i === idx ? { ...x, x: Number(e.target.value) } : x)))} className="w-full" /></label>
            <label className="text-xs text-zinc-500">Y ({layer.y}px)<input type="range" min={-20} max={20} value={layer.y} onChange={(e) => setLayers((ls) => ls.map((x, i) => (i === idx ? { ...x, y: Number(e.target.value) } : x)))} className="w-full" /></label>
            <label className="text-xs text-zinc-500">Blur ({layer.blur}px)<input type="range" min={0} max={40} value={layer.blur} onChange={(e) => setLayers((ls) => ls.map((x, i) => (i === idx ? { ...x, blur: Number(e.target.value) } : x)))} className="w-full" /></label>
            <label className="text-xs text-zinc-500">Color<input type="color" value={layer.color} onChange={(e) => setLayers((ls) => ls.map((x, i) => (i === idx ? { ...x, color: e.target.value } : x)))} className="mt-1 h-7 w-full rounded" /></label>
          </div>
        ))}
      </div>
      <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-4 font-mono text-xs text-zinc-100">{css}</pre>
    </div>
  );
}

function NeumorphismTool() {
  const [baseColor, setBaseColor] = useState("#e0e5ec");
  const [distance, setDistance] = useState(14);
  const [blur, setBlur] = useState(28);
  const [intensity, setIntensity] = useState(0.15);
  const [radius, setRadius] = useState(28);
  const [shape, setShape] = useState<"flat" | "concave" | "convex" | "pressed">("flat");

  const res = useMemo(() => buildNeumorphismCss({ baseColor, distance, blur, intensity, radius, shape }), [baseColor, distance, blur, intensity, radius, shape]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid min-h-[260px] place-items-center rounded-2xl p-8" style={{ backgroundColor: baseColor }}>
          <div className="grid size-44 place-items-center text-xs font-semibold text-zinc-700" style={{ borderRadius: `${radius}px`, background: res.background, boxShadow: res.boxShadow }}>
            {shape.toUpperCase()}
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(["flat", "concave", "convex", "pressed"] as const).map((s) => (
              <button key={s} type="button" onClick={() => setShape(s)} className={shape === s ? PRIMARY_BTN : SECONDARY_BTN}>{s}</button>
            ))}
          </div>
          <label className="block text-xs text-zinc-500">Surface Color <input type="color" value={baseColor} onChange={(e) => setBaseColor(e.target.value)} className="ml-2 align-middle" /></label>
          <label className="block text-xs text-zinc-500">Distance ({distance}px)<input type="range" min={4} max={36} value={distance} onChange={(e) => setDistance(Number(e.target.value))} className="w-full" /></label>
          <label className="block text-xs text-zinc-500">Blur ({blur}px)<input type="range" min={8} max={72} value={blur} onChange={(e) => setBlur(Number(e.target.value))} className="w-full" /></label>
          <label className="block text-xs text-zinc-500">Intensity ({Math.round(intensity * 100)}%)<input type="range" min={0.05} max={0.35} step={0.01} value={intensity} onChange={(e) => setIntensity(Number(e.target.value))} className="w-full" /></label>
          <label className="block text-xs text-zinc-500">Radius ({radius}px)<input type="range" min={0} max={80} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full" /></label>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <CopyBtn text={res.css} />
        <button type="button" onClick={() => downloadFile(`.soft-surface {\n${res.css}\n}`, "neumorphism.css")} className={PRIMARY_BTN}><Download className="h-4 w-4" /> Download .css</button>
      </div>
      <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-4 font-mono text-xs text-zinc-100">{res.css}</pre>
    </div>
  );
}

function NeoBrutalismTool() {
  const [bgColor, setBgColor] = useState("#facc15");
  const [borderColor, setBorderColor] = useState("#111111");
  const [shadowColor, setShadowColor] = useState("#111111");
  const [borderWidth, setBorderWidth] = useState(3);
  const [offsetX, setOffsetX] = useState(6);
  const [offsetY, setOffsetY] = useState(6);
  const [radius, setRadius] = useState(8);
  const { css } = useMemo(() => buildNeoBrutalismCss({ bgColor, borderColor, shadowColor, borderWidth, offsetX, offsetY, radius }), [bgColor, borderColor, shadowColor, borderWidth, offsetX, offsetY, radius]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid min-h-[240px] place-items-center rounded-2xl border border-zinc-200 bg-zinc-100 p-8 dark:border-zinc-800 dark:bg-zinc-950">
          <div
            className="w-60 p-5 text-zinc-950 transition"
            style={{ backgroundColor: bgColor, border: `${borderWidth}px solid ${borderColor}`, borderRadius: `${radius}px`, boxShadow: `${offsetX}px ${offsetY}px 0px ${shadowColor}` }}
          >
            <div className="text-sm font-black uppercase">Neo-Brutal Card</div>
            <p className="mt-1 text-xs font-medium">Hard shadow, crisp stroke, tactile click state.</p>
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-4 text-xs">
            <label>Fill <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} /></label>
            <label>Border <input type="color" value={borderColor} onChange={(e) => setBorderColor(e.target.value)} /></label>
            <label>Shadow <input type="color" value={shadowColor} onChange={(e) => setShadowColor(e.target.value)} /></label>
          </div>
          <label className="block text-xs text-zinc-500">Border Width ({borderWidth}px)<input type="range" min={1} max={8} value={borderWidth} onChange={(e) => setBorderWidth(Number(e.target.value))} className="w-full" /></label>
          <label className="block text-xs text-zinc-500">Shadow Offset X ({offsetX}px)<input type="range" min={0} max={16} value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} className="w-full" /></label>
          <label className="block text-xs text-zinc-500">Shadow Offset Y ({offsetY}px)<input type="range" min={0} max={16} value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} className="w-full" /></label>
          <label className="block text-xs text-zinc-500">Corner Radius ({radius}px)<input type="range" min={0} max={24} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full" /></label>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <CopyBtn text={css} />
        <button type="button" onClick={() => downloadFile(css, "neo-brutalism.css")} className={PRIMARY_BTN}><Download className="h-4 w-4" /> Download .css</button>
      </div>
      <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-4 font-mono text-xs text-zinc-100">{css}</pre>
    </div>
  );
}

function CssButtonTool() {
  const [label, setLabel] = useState("Launch Workspace");
  const [variant, setVariant] = useState<"solid" | "outline" | "soft" | "neo-brutal">("solid");
  const [bgColor, setBgColor] = useState("#2563eb");
  const [textColor, setTextColor] = useState("#ffffff");
  const [radius, setRadius] = useState(10);
  const [padX, setPadX] = useState(20);
  const [padY, setPadY] = useState(11);
  const [fontSize, setFontSize] = useState(14);

  const { css, html } = useMemo(
    () => buildCssButtonCode({ label, variant, bgColor, textColor, radius, padX, padY, fontSize }),
    [label, variant, bgColor, textColor, radius, padX, padY, fontSize],
  );

  const previewStyle: React.CSSProperties =
    variant === "solid"
      ? { backgroundColor: bgColor, color: textColor, borderRadius: `${radius}px`, padding: `${padY}px ${padX}px`, fontSize: `${fontSize}px`, fontWeight: 600 }
      : variant === "outline"
        ? { backgroundColor: "transparent", color: bgColor, border: `2px solid ${bgColor}`, borderRadius: `${radius}px`, padding: `${padY}px ${padX}px`, fontSize: `${fontSize}px`, fontWeight: 600 }
        : variant === "soft"
          ? { backgroundColor: `${bgColor}22`, color: bgColor, border: `1px solid ${bgColor}44`, borderRadius: `${radius}px`, padding: `${padY}px ${padX}px`, fontSize: `${fontSize}px`, fontWeight: 600 }
          : { backgroundColor: bgColor, color: textColor, border: "3px solid #111111", boxShadow: "4px 4px 0 #111111", borderRadius: `${radius}px`, padding: `${padY}px ${padX}px`, fontSize: `${fontSize}px`, fontWeight: 700 };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid min-h-[200px] place-items-center rounded-2xl border border-zinc-200 bg-zinc-50 p-8 dark:border-zinc-800 dark:bg-zinc-950">
          <button type="button" style={previewStyle}>{label}</button>
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(["solid", "outline", "soft", "neo-brutal"] as const).map((v) => (
              <button key={v} type="button" onClick={() => setVariant(v)} className={variant === v ? PRIMARY_BTN : SECONDARY_BTN}>{v}</button>
            ))}
          </div>
          <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} className={`${INPUT_CLS} w-full`} aria-label="Button label" />
          <div className="flex flex-wrap gap-4 text-xs">
            <label>Accent <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} /></label>
            <label>Text <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} /></label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-xs text-zinc-500">Radius ({radius}px)<input type="range" min={0} max={32} value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="w-full" /></label>
            <label className="text-xs text-zinc-500">Pad X ({padX}px)<input type="range" min={8} max={44} value={padX} onChange={(e) => setPadX(Number(e.target.value))} className="w-full" /></label>
            <label className="text-xs text-zinc-500">Pad Y ({padY}px)<input type="range" min={4} max={24} value={padY} onChange={(e) => setPadY(Number(e.target.value))} className="w-full" /></label>
          </div>
          <label className="block text-xs text-zinc-500">Font Size ({fontSize}px)<input type="range" min={12} max={24} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full" /></label>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <CopyBtn text={`${html}\n\n${css}`} label="Copy HTML + CSS" />
        <button type="button" onClick={() => downloadFile(css, "button.css")} className={PRIMARY_BTN}><Download className="h-4 w-4" /> Download .css</button>
      </div>
      <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-4 font-mono text-xs text-zinc-100">{`${html}\n\n${css}`}</pre>
    </div>
  );
}

function CssBlobTool() {
  const [radii, setRadii] = useState<[number, number, number, number, number, number, number, number]>([64, 36, 58, 42, 46, 62, 38, 54]);
  const [fromColor, setFromColor] = useState("#2563eb");
  const [toColor, setToColor] = useState("#9333ea");
  const { borderRadius, css } = useMemo(() => buildCssBlob(radii, fromColor, toColor), [radii, fromColor, toColor]);

  const randomize = () => {
    const r = () => Math.floor(25 + Math.random() * 55);
    setRadii([r(), r(), r(), r(), r(), r(), r(), r()]);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="grid min-h-[260px] place-items-center rounded-2xl border border-zinc-200 bg-zinc-50 p-8 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="size-52 transition-all duration-200" style={{ borderRadius, background: `linear-gradient(135deg, ${fromColor}, ${toColor})` }} />
        </div>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={randomize} className={PRIMARY_BTN}><RefreshCw className="h-4 w-4" /> Randomize Blob</button>
            <label className="text-xs">From <input type="color" value={fromColor} onChange={(e) => setFromColor(e.target.value)} /></label>
            <label className="text-xs">To <input type="color" value={toColor} onChange={(e) => setToColor(e.target.value)} /></label>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {radii.map((val, i) => (
              <label key={i} className="text-xs text-zinc-500">
                Radius {i + 1} ({val}%)
                <input
                  type="range"
                  min={10}
                  max={90}
                  value={val}
                  onChange={(e) => {
                    const next = [...radii] as typeof radii;
                    next[i] = Number(e.target.value);
                    setRadii(next);
                  }}
                  className="w-full"
                />
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <CopyBtn text={css} />
        <button type="button" onClick={() => downloadFile(css, "blob.css")} className={SECONDARY_BTN}><Download className="h-3.5 w-3.5" /> Download .css</button>
      </div>
      <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-4 font-mono text-xs text-zinc-100">{css}</pre>
    </div>
  );
}

function CssNoiseTool() {
  const [baseFrequency, setBaseFrequency] = useState(0.75);
  const [numOctaves, setNumOctaves] = useState(3);
  const [opacity, setOpacity] = useState(0.35);
  const [tileSize, setTileSize] = useState(180);
  const [monochrome, setMonochrome] = useState(true);
  const res = useMemo(
    () => buildCssNoiseSvg({ baseFrequency, numOctaves, opacity, tileSize, monochrome }),
    [baseFrequency, numOctaves, opacity, tileSize, monochrome],
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div
          className="grid min-h-[220px] place-items-center rounded-2xl border border-zinc-200 bg-gradient-to-br from-blue-600 to-indigo-900 p-6 text-white dark:border-zinc-800"
          style={{ backgroundImage: `url("${res.dataUri}"), linear-gradient(135deg, #2563eb, #312e81)` }}
        >
          <span className="rounded-lg bg-black/40 px-3 py-1.5 font-mono text-xs backdrop-blur-sm">Inline SVG Grain Preview</span>
        </div>
        <div className="space-y-3">
          <label className="block text-xs text-zinc-500">Frequency ({baseFrequency})<input type="range" min={0.1} max={1.5} step={0.05} value={baseFrequency} onChange={(e) => setBaseFrequency(Number(e.target.value))} className="w-full" /></label>
          <label className="block text-xs text-zinc-500">Octaves ({numOctaves})<input type="range" min={1} max={6} value={numOctaves} onChange={(e) => setNumOctaves(Number(e.target.value))} className="w-full" /></label>
          <label className="block text-xs text-zinc-500">Opacity ({Math.round(opacity * 100)}%)<input type="range" min={0.05} max={0.85} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full" /></label>
          <label className="block text-xs text-zinc-500">Tile Size ({tileSize}px)<input type="range" min={64} max={320} step={16} value={tileSize} onChange={(e) => setTileSize(Number(e.target.value))} className="w-full" /></label>
          <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
            <input type="checkbox" checked={monochrome} onChange={(e) => setMonochrome(e.target.checked)} /> Monochrome grain
          </label>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <CopyBtn text={res.css} />
        <button type="button" onClick={() => downloadFile(res.rawSvg, "noise-grain.svg", "image/svg+xml")} className={PRIMARY_BTN}><Download className="h-4 w-4" /> Download .svg</button>
      </div>
      <pre className="overflow-x-auto rounded-xl bg-zinc-950 p-4 font-mono text-xs text-zinc-100">{res.css}</pre>
    </div>
  );
}

function ResponsiveFontTool() {
  const [minFontPx, setMinFontPx] = useState(18);
  const [maxFontPx, setMaxFontPx] = useState(44);
  const [minViewportPx, setMinViewportPx] = useState(375);
  const [maxViewportPx, setMaxViewportPx] = useState(1280);
  const [simVw, setSimVw] = useState(768);

  const res = useMemo(
    () => calculateResponsiveClamp({ minFontPx, maxFontPx, minViewportPx, maxViewportPx }),
    [minFontPx, maxFontPx, minViewportPx, maxViewportPx],
  );
  const computedPx = res.atViewportPx(simVw);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <label className="space-y-1 text-xs text-zinc-500">Min Font (px)<input type="number" value={minFontPx} onChange={(e) => setMinFontPx(Number(e.target.value) || 12)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Max Font (px)<input type="number" value={maxFontPx} onChange={(e) => setMaxFontPx(Number(e.target.value) || 32)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Min Viewport (px)<input type="number" value={minViewportPx} onChange={(e) => setMinViewportPx(Number(e.target.value) || 320)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Max Viewport (px)<input type="number" value={maxViewportPx} onChange={(e) => setMaxViewportPx(Number(e.target.value) || 1440)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {res.error}
        </div>
      ) : (
        <>
          <div className="space-y-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950">
            <label className="flex items-center justify-between text-xs text-zinc-500">
              <span>Simulated viewport: <strong className="font-mono text-zinc-900 dark:text-white">{simVw}px</strong></span>
              <span>Computed size: <strong className="font-mono text-blue-600 dark:text-blue-400">{computedPx}px</strong></span>
            </label>
            <input type="range" min={320} max={1600} value={simVw} onChange={(e) => setSimVw(Number(e.target.value))} className="w-full" />
            <p className="pt-2 font-bold tracking-tight" style={{ fontSize: `${computedPx}px`, lineHeight: 1.15 }}>
              Fluid Responsive Typography
            </p>
          </div>
          <div className="flex items-center justify-between gap-2">
            <code className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-zinc-950 px-3.5 py-2.5 font-mono text-xs text-emerald-400">{res.clampCss}</code>
            <CopyBtn text={res.clampCss} />
          </div>
        </>
      )}
    </div>
  );
}
