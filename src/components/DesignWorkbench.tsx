"use client";

import { useMemo, useState } from "react";
import { AlertCircle, Check, Copy, Download, RotateCcw } from "lucide-react";
import type { Tool } from "@/lib/tools";
import { copyToClipboard } from "@/lib/clipboard";
import { generatePalette, generateTypeScale, optimizeSvg } from "@/lib/engines/design";

const SAMPLE_SVG = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Exported from vector editor -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
  <metadata>Editor metadata</metadata>
  <rect x="10" y="10" width="100" height="100" rx="20" fill="#2563EB" />
  <circle cx="60" cy="60" r="28" fill="#FFFFFF" />
</svg>`;

export default function DesignWorkbench({ tool }: { tool: Tool }) {
  const [copied, setCopied] = useState(false);

  // Gradient state
  const [gradAngle, setGradAngle] = useState(135);
  const [gradStart, setGradStart] = useState("#2563EB");
  const [gradEnd, setGradEnd] = useState("#0EA5E9");
  const [gradType, setGradType] = useState<"linear" | "radial">("linear");

  // Shadow state
  const [shadowX, setShadowX] = useState(0);
  const [shadowY, setShadowY] = useState(16);
  const [shadowBlur, setShadowBlur] = useState(40);
  const [shadowSpread, setShadowSpread] = useState(-8);
  const [shadowOpacity, setShadowOpacity] = useState(20);

  // Border radius state
  const [tl, setTl] = useState(20);
  const [tr, setTr] = useState(20);
  const [br, setBr] = useState(20);
  const [bl, setBl] = useState(20);

  // Glassmorphism state
  const [glassBlur, setGlassBlur] = useState(14);
  const [glassOpacity, setGlassOpacity] = useState(28);
  const [glassBorder, setGlassBorder] = useState(30);

  // Palette state
  const [baseHex, setBaseHex] = useState("#2563EB");
  const [scheme, setScheme] = useState<"shades" | "analogous" | "complementary" | "triadic">("shades");

  // Type scale state
  const [basePx, setBasePx] = useState(16);
  const [scaleRatio, setScaleRatio] = useState(1.25);

  // SVG optimizer state
  const [svgInput, setSvgInput] = useState("");
  const [svgResult, setSvgResult] = useState<ReturnType<typeof optimizeSvg> | null>(null);

  const copyCss = async (text: string) => {
    await copyToClipboard(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const downloadFile = (name: string, content: string, type = "text/plain") => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const gradientCss = gradType === "linear"
    ? `background: linear-gradient(${gradAngle}deg, ${gradStart}, ${gradEnd});`
    : `background: radial-gradient(circle, ${gradStart}, ${gradEnd});`;

  const shadowValue = `${shadowX}px ${shadowY}px ${shadowBlur}px ${shadowSpread}px rgba(15, 23, 42, ${(shadowOpacity / 100).toFixed(2)})`;
  const shadowCss = `box-shadow: ${shadowValue};`;

  const radiusValue = `${tl}px ${tr}px ${br}px ${bl}px`;
  const radiusCss = `border-radius: ${radiusValue};`;

  const glassCss = [
    `background: rgba(255, 255, 255, ${(glassOpacity / 100).toFixed(2)});`,
    `backdrop-filter: blur(${glassBlur}px);`,
    `-webkit-backdrop-filter: blur(${glassBlur}px);`,
    `border: 1px solid rgba(255, 255, 255, ${(glassBorder / 100).toFixed(2)});`,
  ].join("\n");

  const palette = useMemo(() => generatePalette(baseHex, scheme), [baseHex, scheme]);
  const typeSteps = useMemo(() => generateTypeScale(basePx, scaleRatio), [basePx, scaleRatio]);

  if (tool.slug === "svg-optimizer" || tool.slug === "svg-tools") {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="grid md:grid-cols-2">
          <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 md:border-b-0 md:border-r sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <label htmlFor="svg-input" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Source SVG</label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => { setSvgInput(SAMPLE_SVG); setSvgResult(optimizeSvg(SAMPLE_SVG)); }}
                  className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Load sample
                </button>
                <button
                  type="button"
                  onClick={() => { setSvgInput(""); setSvgResult(null); }}
                  className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  <RotateCcw size={13} /> Reset
                </button>
              </div>
            </div>
            <textarea
              id="svg-input"
              value={svgInput}
              onChange={(e) => setSvgInput(e.target.value)}
              placeholder="<svg viewBox='0 0 24 24'>...</svg>"
              className="h-64 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            <button
              type="button"
              onClick={() => setSvgResult(optimizeSvg(svgInput))}
              className="mt-4 h-10 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              Optimize SVG
            </button>
          </div>
          <div className="p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Optimized output</span>
              {svgResult?.output && (
                <button
                  type="button"
                  onClick={() => copyCss(svgResult.output)}
                  className="flex items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
                </button>
              )}
            </div>
            <textarea
              readOnly
              value={svgResult?.output ?? ""}
              placeholder="Optimized SVG markup appears here..."
              className="h-64 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            {svgResult?.error && (
              <p className="mt-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                <AlertCircle size={16} /> {svgResult.error}
              </p>
            )}
            {svgResult?.output && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="font-mono text-xs tabular-nums text-zinc-600 dark:text-zinc-400">
                  {svgResult.originalBytes} B → {svgResult.optimizedBytes} B ({svgResult.savedPercent}% saved)
                </p>
                <button
                  type="button"
                  onClick={() => downloadFile("optimized.svg", svgResult.output, "image/svg+xml")}
                  className="flex h-9 items-center gap-2 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                >
                  <Download size={14} /> Download SVG
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (tool.slug === "palette-generator") {
    const cssVars = palette.colors.map((c, i) => `--color-${(i + 1) * 100}: ${c};`).join("\n");
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Base color
            <div className="mt-1.5 flex items-center gap-2">
              <input type="color" value={/^#[0-9a-f]{6}$/i.test(baseHex) ? baseHex : "#2563EB"} onChange={(e) => setBaseHex(e.target.value.toUpperCase())} className="h-10 w-12 cursor-pointer rounded border border-zinc-200 dark:border-zinc-700" />
              <input value={baseHex} onChange={(e) => setBaseHex(e.target.value)} className="h-10 w-32 rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </div>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {(["shades", "analogous", "complementary", "triadic"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setScheme(mode)}
                className={`h-10 rounded-lg px-3.5 text-sm font-medium capitalize transition ${
                  scheme === mode
                    ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                    : "border border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
        {palette.error ? (
          <p className="mt-4 text-sm text-red-600 dark:text-red-400">{palette.error}</p>
        ) : (
          <>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {palette.colors.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => copyCss(hex)}
                  className="group overflow-hidden rounded-xl border border-zinc-200 text-left transition hover:-translate-y-0.5 dark:border-zinc-800"
                >
                  <div className="h-24 w-full" style={{ backgroundColor: hex }} />
                  <div className="bg-white p-2.5 dark:bg-zinc-950">
                    <p className="font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">{hex}</p>
                    <p className="text-[11px] text-zinc-500">Click to copy</p>
                  </div>
                </button>
              ))}
            </div>
            <div className="mt-5 flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <pre className="font-mono text-xs text-zinc-800 dark:text-zinc-200">{cssVars}</pre>
              <button
                type="button"
                onClick={() => copyCss(cssVars)}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy CSS"}
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  if (tool.slug === "type-scale") {
    const css = typeSteps.map((s) => `--text-${s.step}: ${s.rem}rem; /* ${s.px}px */`).join("\n");
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Base font size (px): {basePx}px
            <input type="range" min={12} max={24} value={basePx} onChange={(e) => setBasePx(Number(e.target.value))} className="mt-2 w-full" />
          </label>
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Scale ratio
            <select value={scaleRatio} onChange={(e) => setScaleRatio(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
              <option value={1.125}>1.125 — Major Second</option>
              <option value={1.2}>1.200 — Minor Third</option>
              <option value={1.25}>1.250 — Major Third</option>
              <option value={1.333}>1.333 — Perfect Fourth</option>
              <option value={1.414}>1.414 — Augmented Fourth</option>
              <option value={1.5}>1.500 — Perfect Fifth</option>
            </select>
          </label>
        </div>
        <div className="mt-6 divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {[...typeSteps].reverse().map((s) => (
            <div key={s.step} className="flex items-baseline justify-between gap-4 overflow-hidden px-4 py-3">
              <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100" style={{ fontSize: `${Math.min(56, s.px)}px`, lineHeight: 1.2 }}>
                ALLKIT Type Scale
              </span>
              <span className="shrink-0 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                {s.step} · {s.px}px · {s.rem}rem
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => copyCss(css)}
          className="mt-4 flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white dark:bg-white dark:text-zinc-950"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied CSS variables" : "Copy CSS variables"}
        </button>
      </div>
    );
  }

  // Interactive visual CSS builders: Gradient, Shadow, Border Radius, Glassmorphism
  const activeCss = tool.slug === "css-shadow"
    ? shadowCss
    : tool.slug === "border-radius"
      ? radiusCss
      : tool.slug === "glassmorphism-generator"
        ? glassCss
        : gradientCss;

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="grid md:grid-cols-2">
        <div className="min-w-0 space-y-4 border-b border-zinc-200 p-5 dark:border-zinc-800 md:border-b-0 md:border-r sm:p-6">
          {tool.slug === "gradient-generator" && (
            <>
              <div className="flex gap-2">
                {(["linear", "radial"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setGradType(t)}
                    className={`h-9 rounded-lg px-3.5 text-sm font-medium capitalize ${gradType === t ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950" : "border border-zinc-200 dark:border-zinc-700"}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {gradType === "linear" && (
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Angle: {gradAngle}°
                  <input type="range" min={0} max={360} value={gradAngle} onChange={(e) => setGradAngle(Number(e.target.value))} className="mt-2 w-full" />
                </label>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Start color
                  <div className="mt-1 flex items-center gap-2">
                    <input type="color" value={gradStart} onChange={(e) => setGradStart(e.target.value)} className="h-9 w-10 rounded border border-zinc-200 dark:border-zinc-700" />
                    <input value={gradStart} onChange={(e) => setGradStart(e.target.value)} className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950" />
                  </div>
                </label>
                <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  End color
                  <div className="mt-1 flex items-center gap-2">
                    <input type="color" value={gradEnd} onChange={(e) => setGradEnd(e.target.value)} className="h-9 w-10 rounded border border-zinc-200 dark:border-zinc-700" />
                    <input value={gradEnd} onChange={(e) => setGradEnd(e.target.value)} className="h-9 w-full rounded-lg border border-zinc-200 bg-white px-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950" />
                  </div>
                </label>
              </div>
            </>
          )}

          {tool.slug === "css-shadow" && (
            <>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Horizontal offset: {shadowX}px<input type="range" min={-50} max={50} value={shadowX} onChange={(e) => setShadowX(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Vertical offset: {shadowY}px<input type="range" min={-50} max={60} value={shadowY} onChange={(e) => setShadowY(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Blur radius: {shadowBlur}px<input type="range" min={0} max={100} value={shadowBlur} onChange={(e) => setShadowBlur(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Spread: {shadowSpread}px<input type="range" min={-30} max={40} value={shadowSpread} onChange={(e) => setShadowSpread(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Opacity: {shadowOpacity}%<input type="range" min={0} max={100} value={shadowOpacity} onChange={(e) => setShadowOpacity(Number(e.target.value))} className="mt-1 w-full" /></label>
            </>
          )}

          {tool.slug === "border-radius" && (
            <div className="grid grid-cols-2 gap-4">
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Top-left: {tl}px<input type="range" min={0} max={100} value={tl} onChange={(e) => setTl(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Top-right: {tr}px<input type="range" min={0} max={100} value={tr} onChange={(e) => setTr(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Bottom-left: {bl}px<input type="range" min={0} max={100} value={bl} onChange={(e) => setBl(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Bottom-right: {br}px<input type="range" min={0} max={100} value={br} onChange={(e) => setBr(Number(e.target.value))} className="mt-1 w-full" /></label>
            </div>
          )}

          {tool.slug === "glassmorphism-generator" && (
            <>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Blur: {glassBlur}px<input type="range" min={0} max={40} value={glassBlur} onChange={(e) => setGlassBlur(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Surface opacity: {glassOpacity}%<input type="range" min={5} max={80} value={glassOpacity} onChange={(e) => setGlassOpacity(Number(e.target.value))} className="mt-1 w-full" /></label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">Border opacity: {glassBorder}%<input type="range" min={0} max={100} value={glassBorder} onChange={(e) => setGlassBorder(Number(e.target.value))} className="mt-1 w-full" /></label>
            </>
          )}
        </div>

        <div className="flex min-w-0 flex-col justify-between gap-4 p-5 sm:p-6">
          <div
            className="grid h-56 place-items-center rounded-xl border border-zinc-200 dark:border-zinc-800"
            style={
              tool.slug === "gradient-generator"
                ? { background: gradType === "linear" ? `linear-gradient(${gradAngle}deg, ${gradStart}, ${gradEnd})` : `radial-gradient(circle, ${gradStart}, ${gradEnd})` }
                : tool.slug === "glassmorphism-generator"
                  ? { background: "linear-gradient(135deg, #1d4ed8, #0f766e)" }
                  : undefined
            }
          >
            {tool.slug === "css-shadow" && (
              <div className="h-28 w-44 rounded-xl bg-white dark:bg-zinc-800" style={{ boxShadow: shadowValue }} />
            )}
            {tool.slug === "border-radius" && (
              <div className="h-32 w-44 bg-blue-600" style={{ borderRadius: radiusValue }} />
            )}
            {tool.slug === "glassmorphism-generator" && (
              <div
                className="flex h-32 w-56 items-center justify-center rounded-2xl text-sm font-semibold text-white"
                style={{
                  background: `rgba(255,255,255,${(glassOpacity / 100).toFixed(2)})`,
                  backdropFilter: `blur(${glassBlur}px)`,
                  border: `1px solid rgba(255,255,255,${(glassBorder / 100).toFixed(2)})`,
                }}
              >
                Frosted Glass Surface
              </div>
            )}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Generated CSS</span>
              <button
                type="button"
                onClick={() => copyCss(activeCss)}
                className="flex items-center gap-1 text-xs font-semibold text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy CSS"}
              </button>
            </div>
            <pre className="overflow-x-auto font-mono text-xs text-zinc-900 dark:text-zinc-100">{activeCss}</pre>
          </div>
        </div>
      </div>
    </div>
  );
}
