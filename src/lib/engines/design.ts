// Pure browser-local design CSS, SVG optimizer, palette & type scale engines

import { parseColor } from "./developer";

export function optimizeSvg(svg: string): { output: string; originalBytes: number; optimizedBytes: number; savedPercent: number; error?: string } {
  const trimmed = svg.trim();
  if (!trimmed || !/<svg[\s>]/i.test(trimmed)) {
    return { output: "", originalBytes: 0, optimizedBytes: 0, savedPercent: 0, error: "Paste valid SVG markup starting with <svg>." };
  }
  const originalBytes = new TextEncoder().encode(svg).length;
  const cleaned = trimmed
    .replace(/<\?xml[\s\S]*?\?>/gi, "")
    .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<metadata[\s\S]*?<\/metadata>/gi, "")
    .replace(/\s+(?:xmlns:xlink|inkscape:[a-z-]+|sodipodi:[a-z-]+)="[^"]*"/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/>\s+</g, "><")
    .trim();

  const optimizedBytes = new TextEncoder().encode(cleaned).length;
  const savedPercent = originalBytes > 0 ? Math.max(0, Math.round(((originalBytes - optimizedBytes) / originalBytes) * 100)) : 0;
  return { output: cleaned, originalBytes, optimizedBytes, savedPercent };
}

function hslToHex(h: number, s: number, l: number): string {
  const hn = ((h % 360) + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const ln = Math.max(0, Math.min(100, l)) / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = ln - c / 2;
  let r = 0, g = 0, b = 0;
  if (hn < 60) [r, g, b] = [c, x, 0];
  else if (hn < 120) [r, g, b] = [x, c, 0];
  else if (hn < 180) [r, g, b] = [0, c, x];
  else if (hn < 240) [r, g, b] = [0, x, c];
  else if (hn < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return `#${[r + m, g + m, b + m].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

export function generatePalette(baseHex: string, scheme: "shades" | "analogous" | "complementary" | "triadic"): { colors: string[]; error?: string } {
  const parsed = parseColor(baseHex);
  if (!parsed.color) return { colors: [], error: parsed.error };
  const { h, s, l } = parsed.color.hsl;
  switch (scheme) {
    case "analogous":
      return { colors: [-40, -20, 0, 20, 40].map((d) => hslToHex(h + d, s, l)) };
    case "complementary":
      return { colors: [hslToHex(h, s, Math.max(15, l - 18)), hslToHex(h, s, l), hslToHex(h, s, Math.min(90, l + 18)), hslToHex(h + 180, s, l), hslToHex(h + 180, s, Math.max(15, l - 18))] };
    case "triadic":
      return { colors: [hslToHex(h, s, l), hslToHex(h + 120, s, l), hslToHex(h + 240, s, l), hslToHex(h, Math.max(15, s - 20), Math.min(92, l + 22)), hslToHex(h + 120, Math.max(15, s - 20), Math.max(15, l - 20))] };
    case "shades":
    default:
      return { colors: [92, 76, 56, 40, 22].map((lum) => hslToHex(h, s, lum)) };
  }
}

export function generateTypeScale(basePx = 16, ratio = 1.25): Array<{ step: string; px: number; rem: number }> {
  const steps = [
    { label: "xs", exp: -2 },
    { label: "sm", exp: -1 },
    { label: "base", exp: 0 },
    { label: "lg", exp: 1 },
    { label: "xl", exp: 2 },
    { label: "2xl", exp: 3 },
    { label: "3xl", exp: 4 },
    { label: "4xl", exp: 5 },
  ];
  return steps.map(({ label, exp }) => {
    const px = Number((basePx * Math.pow(ratio, exp)).toFixed(2));
    return { step: label, px, rem: Number((px / 16).toFixed(3)) };
  });
}
