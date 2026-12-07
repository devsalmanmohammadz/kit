// Pure RGBA local transparency, solid-background removal, white-background removal,
// and chroma-key (green/blue screen) spill-suppression engine.
// Explicitly non-AI, deterministic, 100% browser-local pixel math.

import { clampByte, hexToRgb, type RgbTuple } from "./image-pixels";

export interface AlphaInspectionStats {
  totalPixels: number;
  transparentPixels: number;
  semiTransparentPixels: number;
  opaquePixels: number;
  transparentPercent: number;
}

export function inspectAlphaStats(rgba: Uint8ClampedArray): AlphaInspectionStats {
  const totalPixels = Math.floor(rgba.length / 4);
  let transparentPixels = 0;
  let semiTransparentPixels = 0;
  let opaquePixels = 0;

  for (let i = 3; i < rgba.length; i += 4) {
    const a = rgba[i];
    if (a === 0) transparentPixels++;
    else if (a === 255) opaquePixels++;
    else semiTransparentPixels++;
  }

  return {
    totalPixels,
    transparentPixels,
    semiTransparentPixels,
    opaquePixels,
    transparentPercent:
      totalPixels > 0
        ? Math.round(((transparentPixels + semiTransparentPixels * 0.5) / totalPixels) * 1000) / 10
        : 0,
  };
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Estimates dominant corner background RGB by averaging the four image corners.
 */
export function detectCornerColor(rgba: Uint8ClampedArray, width: number, height: number): RgbTuple {
  const coords: Array<[number, number]> = [
    [0, 0],
    [Math.max(0, width - 1), 0],
    [0, Math.max(0, height - 1)],
    [Math.max(0, width - 1), Math.max(0, height - 1)],
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const [x, y] of coords) {
    const idx = (y * width + x) * 4;
    r += rgba[idx];
    g += rgba[idx + 1];
    b += rgba[idx + 2];
  }
  return [Math.round(r / 4), Math.round(g / 4), Math.round(b / 4)];
}

/**
 * Removes a solid background color via edge-seeded flood fill (contiguous=true)
 * or global color matching (contiguous=false) with smooth alpha feathering.
 */
export function removeSolidBackground(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  options: {
    targetHex?: string;
    autoDetectCorners?: boolean;
    tolerance?: number; // 0..180 Euclidean RGB distance
    feather?: number; // 0..60 soft transition band
    contiguous?: boolean;
  } = {},
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  const [tr, tg, tb] = options.autoDetectCorners || !options.targetHex
    ? detectCornerColor(src, width, height)
    : hexToRgb(options.targetHex);

  const tol = Math.max(1, Math.min(200, options.tolerance ?? 42));
  const feather = Math.max(0, Math.min(80, options.feather ?? 16));
  const outer = tol + feather;

  if (options.contiguous === false) {
    for (let i = 0; i < out.length; i += 4) {
      const dist = colorDist(out[i], out[i + 1], out[i + 2], tr, tg, tb);
      if (dist <= tol) {
        out[i + 3] = 0;
      } else if (feather > 0 && dist < outer) {
        const ratio = (dist - tol) / feather;
        out[i + 3] = clampByte(out[i + 3] * ratio);
      }
    }
    return out;
  }

  // Edge-seeded BFS flood fill so matching interior foreground pixels stay protected
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x: number, y: number) => {
    const pos = y * width + x;
    if (visited[pos]) return;
    const idx = pos * 4;
    const dist = colorDist(src[idx], src[idx + 1], src[idx + 2], tr, tg, tb);
    if (dist <= outer) {
      visited[pos] = 1;
      queue[tail++] = pos;
    }
  };

  for (let x = 0; x < width; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    tryEnqueue(0, y);
    tryEnqueue(width - 1, y);
  }

  while (head < tail) {
    const pos = queue[head++];
    const idx = pos * 4;
    const dist = colorDist(src[idx], src[idx + 1], src[idx + 2], tr, tg, tb);

    if (dist <= tol) {
      out[idx + 3] = 0;
      const x = pos % width;
      const y = (pos - x) / width;
      if (x > 0) tryEnqueue(x - 1, y);
      if (x + 1 < width) tryEnqueue(x + 1, y);
      if (y > 0) tryEnqueue(x, y - 1);
      if (y + 1 < height) tryEnqueue(x, y + 1);
    } else if (feather > 0 && dist < outer) {
      const ratio = (dist - tol) / feather;
      out[idx + 3] = clampByte(out[idx + 3] * ratio);
    }
  }

  return out;
}

/**
 * Turns white and near-white pixels transparent everywhere in the image,
 * including enclosed counters inside letters and logos.
 */
export function removeWhiteBackground(
  src: Uint8ClampedArray,
  options: {
    threshold?: number; // 150..254 luminance cutoff
    feather?: number; // 0..60 smooth edge ramp
  } = {},
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  const threshold = Math.max(120, Math.min(254, options.threshold ?? 232));
  const feather = Math.max(0, Math.min(70, options.feather ?? 22));
  const lower = Math.max(0, threshold - feather);

  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    const g = out[i + 1];
    const b = out[i + 2];
    const minChan = Math.min(r, g, b);
    const maxChan = Math.max(r, g, b);
    const sat = maxChan - minChan;

    // Only remove low-saturation bright pixels so bright yellows/cyans stay intact
    if (minChan >= threshold && sat < 45) {
      out[i + 3] = 0;
    } else if (feather > 0 && minChan > lower && sat < 55) {
      const alphaScale = 1 - (minChan - lower) / Math.max(1, threshold - lower);
      out[i + 3] = clampByte(out[i + 3] * Math.max(0, Math.min(1, alphaScale)));
    }
  }
  return out;
}

function rgbToCbCr(r: number, g: number, b: number): [number, number] {
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  return [cb, cr];
}

/**
 * Real YCbCr chroma-key remover for green-screen, blue-screen, or custom key colors
 * with edge feathering and color-spill suppression.
 */
export function removeChromaKey(
  src: Uint8ClampedArray,
  options: {
    keyColor?: "green" | "blue" | "custom";
    customHex?: string;
    similarity?: number; // 10..95 chroma distance threshold
    smoothness?: number; // 1..50 edge feather ramp
    spillSuppression?: number; // 0..1 despill strength
    replaceBgHex?: string; // optional opaque replacement background
  } = {},
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  const keyRgb: RgbTuple =
    options.keyColor === "blue"
      ? [0, 71, 187]
      : options.keyColor === "custom" && options.customHex
        ? hexToRgb(options.customHex)
        : [0, 177, 64];

  const [keyCb, keyCr] = rgbToCbCr(keyRgb[0], keyRgb[1], keyRgb[2]);
  const sim = Math.max(8, Math.min(110, options.similarity ?? 44));
  const smooth = Math.max(1, Math.min(60, options.smoothness ?? 18));
  const spill = Math.max(0, Math.min(1, options.spillSuppression ?? 0.7));
  const bgRgb = options.replaceBgHex ? hexToRgb(options.replaceBgHex) : null;

  for (let i = 0; i < out.length; i += 4) {
    const r = out[i];
    let g = out[i + 1];
    let b = out[i + 2];
    const origA = out[i + 3];

    const [cb, cr] = rgbToCbCr(r, g, b);
    const dist = Math.hypot(cb - keyCb, cr - keyCr);

    let alphaFactor = 1;
    if (dist <= sim) {
      alphaFactor = 0;
    } else if (dist < sim + smooth) {
      alphaFactor = (dist - sim) / smooth;
    }

    // Spill suppression clamps excess key channel on edge pixels
    if (spill > 0 && alphaFactor > 0) {
      if (options.keyColor === "blue") {
        const avgRG = (r + g) / 2;
        if (b > avgRG) b = clampByte(b - (b - avgRG) * spill);
      } else {
        const avgRB = (r + b) / 2;
        if (g > avgRB) g = clampByte(g - (g - avgRB) * spill);
      }
    }

    const finalAlpha = clampByte(origA * alphaFactor);
    if (bgRgb) {
      const aNorm = finalAlpha / 255;
      out[i] = clampByte(r * aNorm + bgRgb[0] * (1 - aNorm));
      out[i + 1] = clampByte(g * aNorm + bgRgb[1] * (1 - aNorm));
      out[i + 2] = clampByte(b * aNorm + bgRgb[2] * (1 - aNorm));
      out[i + 3] = 255;
    } else {
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = finalAlpha;
    }
  }
  return out;
}
