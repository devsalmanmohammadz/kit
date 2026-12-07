// Pure browser-local Design, Typography, SVG Security Audit, and CSS Surface engines (Batch 7B).

// ============================================================================
// 1. Font Pairings
// ============================================================================

export interface FontPairingPreset {
  id: string;
  name: string;
  vibe: string;
  headingFont: string;
  bodyFont: string;
  headingStack: string;
  bodyStack: string;
  headingWeight: number;
  bodyWeight: number;
  sampleTitle: string;
  sampleBody: string;
}

export const FONT_PAIRINGS: FontPairingPreset[] = [
  {
    id: "editorial-modern",
    name: "Editorial Modern",
    vibe: "Magazine · Essay · Publishing",
    headingFont: "Georgia",
    bodyFont: "Plus Jakarta Sans",
    headingStack: 'Georgia, "Times New Roman", serif',
    bodyStack: 'var(--font-jakarta), system-ui, -apple-system, sans-serif',
    headingWeight: 700,
    bodyWeight: 400,
    sampleTitle: "Clarity is the highest form of visual craft.",
    sampleBody: "Pairing a classic high-contrast serif headline with a neutral geometric sans-serif body creates effortless hierarchy across long-form articles and landing pages.",
  },
  {
    id: "precision-saas",
    name: "Precision SaaS",
    vibe: "Product · Docs · Engineering",
    headingFont: "Plus Jakarta Sans",
    bodyFont: "JetBrains Mono",
    headingStack: 'var(--font-jakarta), Inter, system-ui, sans-serif',
    bodyStack: 'var(--font-jetbrains), ui-monospace, SFMono-Regular, monospace',
    headingWeight: 700,
    bodyWeight: 400,
    sampleTitle: "Ship fast with predictable design tokens.",
    sampleBody: "Crisp neo-grotesk display headlines anchored by monospace metadata and technical body copy communicate precision and reliability.",
  },
  {
    id: "swiss-grid",
    name: "Swiss Grotesk",
    vibe: "Minimal · Portfolio · Architecture",
    headingFont: "Helvetica Neue",
    bodyFont: "System UI",
    headingStack: '"Helvetica Neue", Arial, sans-serif',
    bodyStack: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    headingWeight: 700,
    bodyWeight: 400,
    sampleTitle: "Structure precedes ornament.",
    sampleBody: "Tight display tracking and generous line height let strong typographic proportions carry the page without decorative clutter.",
  },
  {
    id: "literary-classic",
    name: "Literary Classic",
    vibe: "Book · Journal · Academic",
    headingFont: "Palatino",
    bodyFont: "Charter / Georgia",
    headingStack: 'Palatino, "Palatino Linotype", "Book Antiqua", serif',
    bodyStack: 'Charter, "Bitstream Charter", Georgia, serif',
    headingWeight: 700,
    bodyWeight: 400,
    sampleTitle: "Notes on enduring typography",
    sampleBody: "Warm humanist serif forms make extended reading comfortable at 17–19px with 1.65 line height and 65-character measures.",
  },
  {
    id: "brutalist-mono",
    name: "Neo-Brutal Mono",
    vibe: "Studio · Experimental · Dev Tools",
    headingFont: "Impact / System Bold",
    bodyFont: "JetBrains Mono",
    headingStack: '"Arial Black", "Helvetica Neue", sans-serif',
    bodyStack: 'var(--font-jetbrains), ui-monospace, monospace',
    headingWeight: 900,
    bodyWeight: 500,
    sampleTitle: "BOLD TYPE. ZERO FLUFF.",
    sampleBody: "Heavy display capitals paired with utilitarian monospace text deliver unapologetic contrast for creative campaigns and developer tools.",
  },
];

export function buildFontPairingCss(
  preset: FontPairingPreset,
  headingSizePx: number,
  bodySizePx: number,
  lineHeight: number,
): string {
  return `:root {\n  --font-heading: ${preset.headingStack};\n  --font-body: ${preset.bodyStack};\n}\n\nh1, h2, h3 {\n  font-family: var(--font-heading);\n  font-weight: ${preset.headingWeight};\n  font-size: ${headingSizePx}px;\n  line-height: 1.15;\n  letter-spacing: -0.025em;\n}\n\nbody {\n  font-family: var(--font-body);\n  font-weight: ${preset.bodyWeight};\n  font-size: ${bodySizePx}px;\n  line-height: ${lineHeight};\n}`;
}

// ============================================================================
// 2. Binary Font Header Inspector (TTF / OTF / WOFF / WOFF2)
// ============================================================================

export interface FontBinaryReport {
  format: string;
  sizeBytes: number;
  numTables: number;
  tableTags: string[];
  hasVariableAxes: boolean;
  hasColorGlyphs: boolean;
  hasKerning: boolean;
  error?: string;
}

export function inspectFontBinary(bytes: Uint8Array): FontBinaryReport {
  if (bytes.length < 12) {
    return { format: "Unknown", sizeBytes: bytes.length, numTables: 0, tableTags: [], hasVariableAxes: false, hasColorGlyphs: false, hasKerning: false, error: "File is too small to be a valid font binary." };
  }
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
  const sigHex = dv.getUint32(0, false);

  if (sig === "wOF2") {
    const numTables = dv.getUint16(12, false);
    return {
      format: "WOFF2 (Brotli-compressed OpenType)",
      sizeBytes: bytes.length,
      numTables,
      tableTags: ["(compressed WOFF2 stream)"],
      hasVariableAxes: false,
      hasColorGlyphs: false,
      hasKerning: true,
    };
  }

  if (sig === "wOFF") {
    const numTables = dv.getUint16(12, false);
    const tags: string[] = [];
    for (let i = 0; i < numTables && 44 + i * 20 + 4 <= bytes.length; i++) {
      const off = 44 + i * 20;
      tags.push(String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]));
    }
    return {
      format: "WOFF 1.0 (Web Open Font Format)",
      sizeBytes: bytes.length,
      numTables,
      tableTags: tags,
      hasVariableAxes: tags.includes("fvar"),
      hasColorGlyphs: tags.includes("COLR") || tags.includes("CBDT") || tags.includes("SVG "),
      hasKerning: tags.includes("GPOS") || tags.includes("kern"),
    };
  }

  if (sigHex === 0x00010000 || sig === "OTTO" || sig === "true") {
    const numTables = dv.getUint16(4, false);
    const tags: string[] = [];
    for (let i = 0; i < numTables && 12 + i * 16 + 4 <= bytes.length; i++) {
      const off = 12 + i * 16;
      tags.push(String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]));
    }
    return {
      format: sig === "OTTO" ? "OpenType CFF (.otf)" : "TrueType / OpenType (.ttf)",
      sizeBytes: bytes.length,
      numTables,
      tableTags: tags,
      hasVariableAxes: tags.includes("fvar"),
      hasColorGlyphs: tags.includes("COLR") || tags.includes("CBDT") || tags.includes("SVG "),
      hasKerning: tags.includes("GPOS") || tags.includes("kern"),
    };
  }

  return {
    format: "Unsupported",
    sizeBytes: bytes.length,
    numTables: 0,
    tableTags: [],
    hasVariableAxes: false,
    hasColorGlyphs: false,
    hasKerning: false,
    error: "Unrecognized font signature. Upload a .ttf, .otf, .woff, or .woff2 file.",
  };
}

// ============================================================================
// 3. SVG Inspector & Security Safety Audit
// ============================================================================

export interface SvgAuditReport {
  validSvg: boolean;
  byteSize: number;
  viewBox: string;
  width: string;
  height: string;
  elementCounts: Record<string, number>;
  totalElements: number;
  hazards: string[];
  safeStatus: "safe" | "warning" | "unsafe";
  error?: string;
}

export function inspectSvgMarkup(markup: string): SvgAuditReport {
  const src = markup.trim();
  const byteSize = new TextEncoder().encode(src).length;
  if (!src || !/<svg\b/i.test(src)) {
    return {
      validSvg: false,
      byteSize,
      viewBox: "—",
      width: "—",
      height: "—",
      elementCounts: {},
      totalElements: 0,
      hazards: [],
      safeStatus: "unsafe",
      error: "Input does not contain a root <svg> element.",
    };
  }

  const svgTag = /<svg\b([^>]*)>/i.exec(src)?.[1] ?? "";
  const viewBox = /viewBox\s*=\s*["']([^"']+)["']/i.exec(svgTag)?.[1] ?? "None";
  const width = /\bwidth\s*=\s*["']([^"']+)["']/i.exec(svgTag)?.[1] ?? "Auto";
  const height = /\bheight\s*=\s*["']([^"']+)["']/i.exec(svgTag)?.[1] ?? "Auto";

  const elementCounts: Record<string, number> = {};
  let totalElements = 0;
  for (const m of src.matchAll(/<([a-zA-Z][a-zA-Z0-9:-]*)\b/g)) {
    const tag = m[1].toLowerCase();
    elementCounts[tag] = (elementCounts[tag] ?? 0) + 1;
    totalElements++;
  }

  const hazards: string[] = [];
  if (/<script\b/i.test(src)) hazards.push("Contains executable <script> tag");
  if (/\son[a-z]+\s*=/i.test(src)) hazards.push("Contains inline event handler attribute (on*)");
  if (/javascript:/i.test(src)) hazards.push("Contains javascript: URI scheme");
  if (/<foreignObject\b/i.test(src)) hazards.push("Contains <foreignObject> embedded HTML");
  if (/(?:xlink:)?href\s*=\s*["']https?:/i.test(src)) hazards.push("References external HTTP(S) resource");
  if (/<iframe\b|<object\b|<embed\b/i.test(src)) hazards.push("Contains embedded active document element");

  const safeStatus =
    hazards.some((h) => /script|event|javascript:|iframe/i.test(h))
      ? "unsafe"
      : hazards.length > 0
        ? "warning"
        : "safe";

  return { validSvg: true, byteSize, viewBox, width, height, elementCounts, totalElements, hazards, safeStatus };
}

// ============================================================================
// 4. Spacing Scale, Text Shadow, Neumorphism, Neo-Brutalism, Button, Blob, Noise, Clamp
// ============================================================================

export function generateSpacingScale(baseUnitPx = 4, rootFontPx = 16) {
  const steps = [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24];
  const tokens = steps.map((mult) => {
    const px = +(mult * baseUnitPx).toFixed(2);
    const rem = +(px / rootFontPx).toFixed(4);
    const key = String(mult).replace(".", "_");
    return { token: `--space-${key}`, mult, px, rem };
  });
  const css = `:root {\n${tokens.map((t) => `  ${t.token}: ${t.rem}rem; /* ${t.px}px */`).join("\n")}\n}`;
  return { tokens, css };
}

export interface TextShadowLayer {
  x: number;
  y: number;
  blur: number;
  color: string;
}

export function buildTextShadowCss(layers: TextShadowLayer[]): string {
  if (layers.length === 0) return "text-shadow: none;";
  const val = layers.map((l) => `${l.x}px ${l.y}px ${l.blur}px ${l.color}`).join(",\n    ");
  return `text-shadow: ${val};`;
}

function adjustHexBrightness(hex: string, delta: number): string {
  const clean = hex.replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return hex;
  const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * (1 + delta))));
  const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * (1 + delta))));
  const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * (1 + delta))));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function buildNeumorphismCss(opts: {
  baseColor: string;
  distance: number;
  blur: number;
  intensity: number;
  radius: number;
  shape: "flat" | "concave" | "convex" | "pressed";
}) {
  const light = adjustHexBrightness(opts.baseColor, opts.intensity);
  const dark = adjustHexBrightness(opts.baseColor, -opts.intensity);
  const d = opts.distance;
  const b = opts.blur;

  let background = opts.baseColor;
  if (opts.shape === "concave") background = `linear-gradient(145deg, ${dark}, ${light})`;
  else if (opts.shape === "convex") background = `linear-gradient(145deg, ${light}, ${dark})`;

  const inset = opts.shape === "pressed" ? "inset " : "";
  const boxShadow = `${inset}${d}px ${d}px ${b}px ${dark}, ${inset}${-d}px ${-d}px ${b}px ${light}`;
  const css = `border-radius: ${opts.radius}px;\nbackground: ${background};\nbox-shadow: ${boxShadow};`;
  return { background, boxShadow, css, light, dark };
}

export function buildNeoBrutalismCss(opts: {
  bgColor: string;
  borderColor: string;
  shadowColor: string;
  borderWidth: number;
  offsetX: number;
  offsetY: number;
  radius: number;
}) {
  const css = `.brutal-card {\n  background: ${opts.bgColor};\n  border: ${opts.borderWidth}px solid ${opts.borderColor};\n  border-radius: ${opts.radius}px;\n  box-shadow: ${opts.offsetX}px ${opts.offsetY}px 0px ${opts.shadowColor};\n  transition: transform 120ms ease, box-shadow 120ms ease;\n}\n\n.brutal-card:hover {\n  transform: translate(-2px, -2px);\n  box-shadow: ${opts.offsetX + 2}px ${opts.offsetY + 2}px 0px ${opts.shadowColor};\n}\n\n.brutal-card:active {\n  transform: translate(${opts.offsetX}px, ${opts.offsetY}px);\n  box-shadow: 0px 0px 0px ${opts.shadowColor};\n}`;
  return { css };
}

export function buildCssButtonCode(opts: {
  label: string;
  variant: "solid" | "outline" | "soft" | "neo-brutal";
  bgColor: string;
  textColor: string;
  radius: number;
  padX: number;
  padY: number;
  fontSize: number;
}) {
  const common = `  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  padding: ${opts.padY}px ${opts.padX}px;\n  font-size: ${opts.fontSize}px;\n  font-weight: 600;\n  border-radius: ${opts.radius}px;\n  cursor: pointer;\n  transition: all 150ms ease;`;
  let specific = "";
  if (opts.variant === "solid") {
    specific = `  background: ${opts.bgColor};\n  color: ${opts.textColor};\n  border: 1px solid transparent;\n}\n.btn:hover {\n  filter: brightness(1.08);\n  transform: translateY(-1px);\n}`;
  } else if (opts.variant === "outline") {
    specific = `  background: transparent;\n  color: ${opts.bgColor};\n  border: 2px solid ${opts.bgColor};\n}\n.btn:hover {\n  background: ${opts.bgColor};\n  color: ${opts.textColor};\n}`;
  } else if (opts.variant === "soft") {
    specific = `  background: ${opts.bgColor}22;\n  color: ${opts.bgColor};\n  border: 1px solid ${opts.bgColor}44;\n}\n.btn:hover {\n  background: ${opts.bgColor}33;\n}`;
  } else {
    specific = `  background: ${opts.bgColor};\n  color: ${opts.textColor};\n  border: 3px solid #111111;\n  box-shadow: 4px 4px 0 #111111;\n}\n.btn:active {\n  transform: translate(4px, 4px);\n  box-shadow: 0 0 0 #111111;\n}`;
  }
  const css = `.btn {\n${common}\n${specific}`;
  const html = `<button class="btn">${opts.label}</button>`;
  return { css, html };
}

export function buildCssBlob(radii: [number, number, number, number, number, number, number, number], fromColor: string, toColor: string) {
  const [a, b, c, d, e, f, g, h] = radii.map((n) => Math.max(5, Math.min(95, Math.round(n))));
  const borderRadius = `${a}% ${b}% ${c}% ${d}% / ${e}% ${f}% ${g}% ${h}%`;
  const css = `.blob {\n  width: 280px;\n  height: 280px;\n  border-radius: ${borderRadius};\n  background: linear-gradient(135deg, ${fromColor}, ${toColor});\n}`;
  return { borderRadius, css };
}

export function buildCssNoiseSvg(opts: {
  baseFrequency: number;
  numOctaves: number;
  opacity: number;
  tileSize: number;
  monochrome: boolean;
}) {
  const filterInner = opts.monochrome
    ? `<feTurbulence type='fractalNoise' baseFrequency='${opts.baseFrequency}' numOctaves='${opts.numOctaves}' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/>`
    : `<feTurbulence type='fractalNoise' baseFrequency='${opts.baseFrequency}' numOctaves='${opts.numOctaves}' stitchTiles='stitch'/>`;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${opts.tileSize}' height='${opts.tileSize}'><filter id='n'>${filterInner}</filter><rect width='100%' height='100%' filter='url(%23n)' opacity='${opts.opacity}'/></svg>`;
  const rawSvg = svg.replace(/%23/g, "#");
  const dataUri = `data:image/svg+xml,${svg.replace(/</g, "%3C").replace(/>/g, "%3E").replace(/'/g, "%27")}`;
  const css = `.grain-overlay {\n  background-image: url("${dataUri}");\n  background-repeat: repeat;\n}`;
  return { rawSvg, dataUri, css };
}

export function calculateResponsiveClamp(opts: {
  minFontPx: number;
  maxFontPx: number;
  minViewportPx: number;
  maxViewportPx: number;
  rootPx?: number;
}): { clampCss: string; slopeVw: number; interceptRem: number; atViewportPx: (vw: number) => number; error?: string } {
  const root = opts.rootPx ?? 16;
  if (opts.maxViewportPx <= opts.minViewportPx) {
    return { clampCss: "", slopeVw: 0, interceptRem: 0, atViewportPx: () => opts.minFontPx, error: "Max viewport width must be greater than min viewport width." };
  }
  const minRem = +(opts.minFontPx / root).toFixed(4);
  const maxRem = +(opts.maxFontPx / root).toFixed(4);
  const slope = (opts.maxFontPx - opts.minFontPx) / (opts.maxViewportPx - opts.minViewportPx);
  const slopeVw = +(slope * 100).toFixed(4);
  const interceptRem = +((opts.minFontPx - slope * opts.minViewportPx) / root).toFixed(4);
  const sign = slopeVw >= 0 ? "+" : "-";
  const preferred = `${interceptRem}rem ${sign} ${Math.abs(slopeVw)}vw`;
  const clampCss = `font-size: clamp(${minRem}rem, ${preferred}, ${maxRem}rem);`;
  const atViewportPx = (vw: number) => {
    const raw = (interceptRem * root) + (slopeVw / 100) * vw;
    return +Math.max(Math.min(opts.minFontPx, opts.maxFontPx), Math.min(Math.max(opts.minFontPx, opts.maxFontPx), raw)).toFixed(2);
  };
  return { clampCss, slopeVw, interceptRem, atViewportPx };
}
