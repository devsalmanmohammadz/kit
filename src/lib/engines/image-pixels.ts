// Pure RGBA Uint8ClampedArray image DSP, convolution, color-science, redaction & pixel-diff engine.
// Runs identically in Browser Canvas ImageData and Node Vitest unit tests with zero external dependencies.

export type RgbTuple = [number, number, number];
export type ColorBlindnessType = "protanopia" | "deuteranopia" | "tritanopia" | "achromatopsia";

export function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

export function hexToRgb(hex: string): RgbTuple {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.padEnd(6, "0").slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function luma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Duotone effect mapping dark luminance to shadowHex and bright luminance to highlightHex.
 */
export function applyDuotone(
  src: Uint8ClampedArray,
  shadowHex: string,
  highlightHex: string,
  intensity = 1,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const [sr, sg, sb] = hexToRgb(shadowHex);
  const [hr, hg, hb] = hexToRgb(highlightHex);
  const mix = Math.max(0, Math.min(1, intensity));

  for (let i = 0; i < src.length; i += 4) {
    const t = luma(src[i], src[i + 1], src[i + 2]) / 255;
    const dr = sr + (hr - sr) * t;
    const dg = sg + (hg - sg) * t;
    const db = sb + (hb - sb) * t;
    out[i] = clampByte(src[i] * (1 - mix) + dr * mix);
    out[i + 1] = clampByte(src[i + 1] * (1 - mix) + dg * mix);
    out[i + 2] = clampByte(src[i + 2] * (1 - mix) + db * mix);
    out[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Quantizes each RGB channel into `levels` discrete steps (2..32).
 */
export function applyPosterize(src: Uint8ClampedArray, levels = 5): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const n = Math.max(2, Math.min(32, Math.round(levels)));
  const step = 255 / (n - 1);

  for (let i = 0; i < src.length; i += 4) {
    out[i] = clampByte(Math.round(Math.round((src[i] / 255) * (n - 1)) * step));
    out[i + 1] = clampByte(Math.round(Math.round((src[i + 1] / 255) * (n - 1)) * step));
    out[i + 2] = clampByte(Math.round(Math.round((src[i + 2] / 255) * (n - 1)) * step));
    out[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Pure black & white binary luminance threshold.
 */
export function applyThreshold(
  src: Uint8ClampedArray,
  cutoff = 128,
  invert = false,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const limit = Math.max(0, Math.min(255, cutoff));

  for (let i = 0; i < src.length; i += 4) {
    const above = luma(src[i], src[i + 1], src[i + 2]) >= limit;
    const val = (invert ? !above : above) ? 255 : 0;
    out[i] = val;
    out[i + 1] = val;
    out[i + 2] = val;
    out[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Generic 3x3 spatial convolution kernel helper.
 */
export function applyKernel3x3(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  kernel: number[],
  bias = 0,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = bias;
      let g = bias;
      let b = bias;
      for (let ky = -1; ky <= 1; ky++) {
        const sy = Math.max(0, Math.min(height - 1, y + ky));
        for (let kx = -1; kx <= 1; kx++) {
          const sx = Math.max(0, Math.min(width - 1, x + kx));
          const w = kernel[(ky + 1) * 3 + (kx + 1)];
          const idx = (sy * width + sx) * 4;
          r += src[idx] * w;
          g += src[idx + 1] * w;
          b += src[idx + 2] * w;
        }
      }
      const dst = (y * width + x) * 4;
      out[dst] = clampByte(r);
      out[dst + 1] = clampByte(g);
      out[dst + 2] = clampByte(b);
      out[dst + 3] = src[dst + 3];
    }
  }
  return out;
}

/**
 * Raised-relief emboss convolution.
 */
export function applyEmboss(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 1.2,
  grayscale = false,
): Uint8ClampedArray {
  const s = Math.max(0.2, Math.min(3, strength));
  const embossed = applyKernel3x3(src, width, height, [-2 * s, -s, 0, -s, 1, s, 0, s, 2 * s], 128);
  if (!grayscale) return embossed;
  for (let i = 0; i < embossed.length; i += 4) {
    const g = clampByte(luma(embossed[i], embossed[i + 1], embossed[i + 2]));
    embossed[i] = g;
    embossed[i + 1] = g;
    embossed[i + 2] = g;
  }
  return embossed;
}

/**
 * Unsharp / spatial sharpen kernel.
 */
export function applySharpen(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 1,
): Uint8ClampedArray {
  const a = Math.max(0, Math.min(3, strength));
  return applyKernel3x3(src, width, height, [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0], 0);
}

/**
 * Sobel edge detection filter.
 */
export function applySobelEdges(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 28,
  invert = false,
): Uint8ClampedArray {
  const gray = new Float32Array(width * height);
  for (let i = 0, p = 0; i < src.length; i += 4, p++) {
    gray[p] = luma(src[i], src[i + 1], src[i + 2]);
  }
  const out = new Uint8ClampedArray(src.length);
  const gxK = [-1, 0, 1, -2, 0, 2, -1, 0, 1];
  const gyK = [-1, -2, -1, 0, 0, 0, 1, 2, 1];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let gx = 0;
      let gy = 0;
      for (let ky = -1; ky <= 1; ky++) {
        const sy = Math.max(0, Math.min(height - 1, y + ky));
        for (let kx = -1; kx <= 1; kx++) {
          const sx = Math.max(0, Math.min(width - 1, x + kx));
          const v = gray[sy * width + sx];
          const kIdx = (ky + 1) * 3 + (kx + 1);
          gx += v * gxK[kIdx];
          gy += v * gyK[kIdx];
        }
      }
      const mag = Math.sqrt(gx * gx + gy * gy);
      let edge = mag >= threshold ? Math.min(255, mag) : 0;
      if (invert) edge = 255 - edge;
      const dst = (y * width + x) * 4;
      out[dst] = clampByte(edge);
      out[dst + 1] = clampByte(edge);
      out[dst + 2] = clampByte(edge);
      out[dst + 3] = src[dst + 3];
    }
  }
  return out;
}

/**
 * Fast separable 2-pass box blur (approximates Gaussian cleanly when run twice).
 */
export function applyBoxBlur(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  radius = 4,
): Uint8ClampedArray {
  const r = Math.max(0, Math.min(40, Math.round(radius)));
  if (r === 0) return new Uint8ClampedArray(src);

  const tmp = new Uint8ClampedArray(src.length);
  const out = new Uint8ClampedArray(src.length);
  const win = r * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sa = 0;
    const rowOffset = y * width;
    for (let k = -r; k <= r; k++) {
      const cx = Math.max(0, Math.min(width - 1, k));
      const idx = (rowOffset + cx) * 4;
      sr += src[idx];
      sg += src[idx + 1];
      sb += src[idx + 2];
      sa += src[idx + 3];
    }
    for (let x = 0; x < width; x++) {
      const dst = (rowOffset + x) * 4;
      tmp[dst] = sr / win;
      tmp[dst + 1] = sg / win;
      tmp[dst + 2] = sb / win;
      tmp[dst + 3] = sa / win;

      const removeX = Math.max(0, x - r);
      const addX = Math.min(width - 1, x + r + 1);
      const rIdx = (rowOffset + removeX) * 4;
      const aIdx = (rowOffset + addX) * 4;
      sr += src[aIdx] - src[rIdx];
      sg += src[aIdx + 1] - src[rIdx + 1];
      sb += src[aIdx + 2] - src[rIdx + 2];
      sa += src[aIdx + 3] - src[rIdx + 3];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sa = 0;
    for (let k = -r; k <= r; k++) {
      const cy = Math.max(0, Math.min(height - 1, k));
      const idx = (cy * width + x) * 4;
      sr += tmp[idx];
      sg += tmp[idx + 1];
      sb += tmp[idx + 2];
      sa += tmp[idx + 3];
    }
    for (let y = 0; y < height; y++) {
      const dst = (y * width + x) * 4;
      out[dst] = sr / win;
      out[dst + 1] = sg / win;
      out[dst + 2] = sb / win;
      out[dst + 3] = sa / win;

      const removeY = Math.max(0, y - r);
      const addY = Math.min(height - 1, y + r + 1);
      const rIdx = (removeY * width + x) * 4;
      const aIdx = (addY * width + x) * 4;
      sr += tmp[aIdx] - tmp[rIdx];
      sg += tmp[aIdx + 1] - tmp[rIdx + 1];
      sb += tmp[aIdx + 2] - tmp[rIdx + 2];
      sa += tmp[aIdx + 3] - tmp[rIdx + 3];
    }
  }

  return out;
}

/**
 * Converts a photo to a graphite pencil sketch via grayscale + inverted blur + color-dodge blend.
 */
export function applyPencilSketch(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  blurRadius = 6,
  darkness = 1.15,
): Uint8ClampedArray {
  const grayInv = new Uint8ClampedArray(src.length);
  const grayVals = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < src.length; i += 4, p++) {
    const g = clampByte(luma(src[i], src[i + 1], src[i + 2]));
    grayVals[p] = g;
    const inv = 255 - g;
    grayInv[i] = inv;
    grayInv[i + 1] = inv;
    grayInv[i + 2] = inv;
    grayInv[i + 3] = 255;
  }

  const blurred = applyBoxBlur(grayInv, width, height, Math.max(1, blurRadius));
  const out = new Uint8ClampedArray(src.length);
  const k = Math.max(0.5, Math.min(2.5, darkness));

  for (let i = 0, p = 0; i < src.length; i += 4, p++) {
    const base = grayVals[p];
    const blend = blurred[i];
    const dodged = blend >= 255 ? 255 : Math.min(255, (base * 255) / Math.max(1, 255 - blend));
    const finalVal = clampByte(255 - (255 - dodged) * k);
    out[i] = finalVal;
    out[i + 1] = finalVal;
    out[i + 2] = finalVal;
    out[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Comic-style dot-screen halftone effect.
 */
export function applyHalftone(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  cellSize = 8,
  colorMode: "mono" | "color" = "mono",
  bgHex = "#FFFFFF",
  inkHex = "#111827",
): Uint8ClampedArray {
  const cell = Math.max(3, Math.min(32, Math.round(cellSize)));
  const out = new Uint8ClampedArray(src.length);
  const [bgR, bgG, bgB] = hexToRgb(bgHex);
  const [inkR, inkG, inkB] = hexToRgb(inkHex);

  // Fill background
  for (let i = 0; i < out.length; i += 4) {
    out[i] = bgR;
    out[i + 1] = bgG;
    out[i + 2] = bgB;
    out[i + 3] = src[i + 3];
  }

  const maxR = cell * 0.52;

  for (let cy = 0; cy < height; cy += cell) {
    for (let cx = 0; cx < width; cx += cell) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;
      const yEnd = Math.min(height, cy + cell);
      const xEnd = Math.min(width, cx + cell);
      for (let y = cy; y < yEnd; y++) {
        for (let x = cx; x < xEnd; x++) {
          const idx = (y * width + x) * 4;
          sumR += src[idx];
          sumG += src[idx + 1];
          sumB += src[idx + 2];
          count++;
        }
      }
      if (!count) continue;
      const avgR = sumR / count;
      const avgG = sumG / count;
      const avgB = sumB / count;
      const darkness = 1 - luma(avgR, avgG, avgB) / 255;
      const dotR = darkness * maxR;
      const midX = cx + cell / 2;
      const midY = cy + cell / 2;

      for (let y = cy; y < yEnd; y++) {
        for (let x = cx; x < xEnd; x++) {
          const dist = Math.hypot(x + 0.5 - midX, y + 0.5 - midY);
          if (dist <= dotR) {
            const idx = (y * width + x) * 4;
            if (colorMode === "color") {
              out[idx] = clampByte(avgR);
              out[idx + 1] = clampByte(avgG);
              out[idx + 2] = clampByte(avgB);
            } else {
              out[idx] = inkR;
              out[idx + 1] = inkG;
              out[idx + 2] = inkB;
            }
          }
        }
      }
    }
  }
  return out;
}

/**
 * Whole-image pixelation / pixel-art with optional color quantization.
 */
export function applyPixelArt(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  blockSize = 10,
  colorSteps = 8,
): Uint8ClampedArray {
  const bs = Math.max(2, Math.min(64, Math.round(blockSize)));
  const steps = Math.max(2, Math.min(32, Math.round(colorSteps)));
  const qStep = 255 / (steps - 1);
  const out = new Uint8ClampedArray(src.length);

  for (let by = 0; by < height; by += bs) {
    for (let bx = 0; bx < width; bx += bs) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let count = 0;
      const yEnd = Math.min(height, by + bs);
      const xEnd = Math.min(width, bx + bs);
      for (let y = by; y < yEnd; y++) {
        for (let x = bx; x < xEnd; x++) {
          const idx = (y * width + x) * 4;
          r += src[idx];
          g += src[idx + 1];
          b += src[idx + 2];
          a += src[idx + 3];
          count++;
        }
      }
      const qr = clampByte(Math.round(((r / count) / 255) * (steps - 1)) * qStep);
      const qg = clampByte(Math.round(((g / count) / 255) * (steps - 1)) * qStep);
      const qb = clampByte(Math.round(((b / count) / 255) * (steps - 1)) * qStep);
      const qa = clampByte(a / count);

      for (let y = by; y < yEnd; y++) {
        for (let x = bx; x < xEnd; x++) {
          const idx = (y * width + x) * 4;
          out[idx] = qr;
          out[idx + 1] = qg;
          out[idx + 2] = qb;
          out[idx + 3] = qa;
        }
      }
    }
  }
  return out;
}

/**
 * Tints an image with a chosen color while preserving luminance detail.
 */
export function applyColorize(
  src: Uint8ClampedArray,
  tintHex: string,
  strength = 0.65,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const [tr, tg, tb] = hexToRgb(tintHex);
  const s = Math.max(0, Math.min(1, strength));

  for (let i = 0; i < src.length; i += 4) {
    const lum = luma(src[i], src[i + 1], src[i + 2]) / 255;
    const cr = lum < 0.5 ? 2 * lum * tr : 255 - 2 * (1 - lum) * (255 - tr);
    const cg = lum < 0.5 ? 2 * lum * tg : 255 - 2 * (1 - lum) * (255 - tg);
    const cb = lum < 0.5 ? 2 * lum * tb : 255 - 2 * (1 - lum) * (255 - tb);
    out[i] = clampByte(src[i] * (1 - s) + cr * s);
    out[i + 1] = clampByte(src[i + 1] * (1 - s) + cg * s);
    out[i + 2] = clampByte(src[i + 2] * (1 - s) + cb * s);
    out[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Smooth radial darkening around image edges.
 */
export function applyVignette(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  strength = 0.6,
  radius = 0.72,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const cx = width / 2;
  const cy = height / 2;
  const maxDist = Math.hypot(cx, cy) || 1;
  const s = Math.max(0, Math.min(1, strength));
  const inner = Math.max(0.1, Math.min(0.95, radius));

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dist = Math.hypot(x - cx, y - cy) / maxDist;
      const t = Math.max(0, Math.min(1, (dist - inner * 0.45) / (1 - inner * 0.45)));
      const factor = 1 - s * t * t;
      const idx = (y * width + x) * 4;
      out[idx] = clampByte(src[idx] * factor);
      out[idx + 1] = clampByte(src[idx + 1] * factor);
      out[idx + 2] = clampByte(src[idx + 2] * factor);
      out[idx + 3] = src[idx + 3];
    }
  }
  return out;
}

/**
 * Deterministic analog film grain (seeded Mulberry32 PRNG so renders are stable).
 */
export function applyFilmGrain(
  src: Uint8ClampedArray,
  amount = 32,
  monochrome = true,
  seed = 42,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  let state = seed >>> 0;
  const nextRand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
  };
  const amp = Math.max(0, Math.min(140, amount)) * 2;

  for (let i = 0; i < src.length; i += 4) {
    if (monochrome) {
      const n = nextRand() * amp;
      out[i] = clampByte(src[i] + n);
      out[i + 1] = clampByte(src[i + 1] + n);
      out[i + 2] = clampByte(src[i + 2] + n);
    } else {
      out[i] = clampByte(src[i] + nextRand() * amp);
      out[i + 1] = clampByte(src[i + 1] + nextRand() * amp);
      out[i + 2] = clampByte(src[i + 2] + nextRand() * amp);
    }
    out[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Gamma curve midtone correction (gamma < 1 darkens, gamma > 1 brightens).
 */
export function applyGamma(src: Uint8ClampedArray, gamma = 1.2): Uint8ClampedArray {
  const g = Math.max(0.2, Math.min(4, gamma));
  const inv = 1 / g;
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    lut[i] = clampByte(Math.pow(i / 255, inv) * 255);
  }
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    out[i] = lut[src[i]];
    out[i + 1] = lut[src[i + 1]];
    out[i + 2] = lut[src[i + 2]];
    out[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Rotates pixel hues around the 360-degree HSL color wheel.
 */
export function applyHueShift(src: Uint8ClampedArray, degrees = 90): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const shift = (((degrees % 360) + 360) % 360) / 360;

  for (let i = 0; i < src.length; i += 4) {
    const r = src[i] / 255;
    const g = src[i + 1] / 255;
    const b = src[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }

    const nh = (h + shift) % 1;
    if (s === 0) {
      const v = clampByte(l * 255);
      out[i] = v;
      out[i + 1] = v;
      out[i + 2] = v;
    } else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      const hue2rgb = (t: number) => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
      };
      out[i] = clampByte(hue2rgb(nh + 1 / 3) * 255);
      out[i + 1] = clampByte(hue2rgb(nh) * 255);
      out[i + 2] = clampByte(hue2rgb(nh - 1 / 3) * 255);
    }
    out[i + 3] = src[i + 3];
  }
  return out;
}

/**
 * Solarize (Sabattier) partial tonal inversion above threshold.
 */
export function applySolarize(src: Uint8ClampedArray, threshold = 128): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const t = Math.max(0, Math.min(255, threshold));

  for (let i = 0; i < src.length; i += 4) {
    out[i] = src[i] > t ? 255 - src[i] : src[i];
    out[i + 1] = src[i + 1] > t ? 255 - src[i + 1] : src[i + 1];
    out[i + 2] = src[i + 2] > t ? 255 - src[i + 2] : src[i + 2];
    out[i + 3] = src[i + 3];
  }
  return out;
}

// Machado et al. (2009) physiologically based CVD simulation matrices (severity = 1.0)
const CVD_MATRICES: Record<ColorBlindnessType, number[]> = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritanopia: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  achromatopsia: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722],
};

export function simulateColorBlindnessRgb(rgb: RgbTuple, type: ColorBlindnessType): RgbTuple {
  const m = CVD_MATRICES[type];
  return [
    clampByte(rgb[0] * m[0] + rgb[1] * m[1] + rgb[2] * m[2]),
    clampByte(rgb[0] * m[3] + rgb[1] * m[4] + rgb[2] * m[5]),
    clampByte(rgb[0] * m[6] + rgb[1] * m[7] + rgb[2] * m[8]),
  ];
}

export function applyColorBlindness(
  src: Uint8ClampedArray,
  type: ColorBlindnessType,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  const m = CVD_MATRICES[type];
  for (let i = 0; i < src.length; i += 4) {
    const r = src[i];
    const g = src[i + 1];
    const b = src[i + 2];
    out[i] = clampByte(r * m[0] + g * m[1] + b * m[2]);
    out[i + 1] = clampByte(r * m[3] + g * m[4] + b * m[5]);
    out[i + 2] = clampByte(r * m[6] + g * m[7] + b * m[8]);
    out[i + 3] = src[i + 3];
  }
  return out;
}

export interface RedactRect {
  x: number;
  y: number;
  width: number;
  height: number;
  mode: "blur" | "pixelate" | "solid";
  strength?: number;
  colorHex?: string;
}

/**
 * Applies blur, pixelate, or solid redaction directly to specified rectangular regions.
 */
export function applyRegionRedactions(
  src: Uint8ClampedArray,
  width: number,
  height: number,
  rects: RedactRect[],
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src);
  for (const rect of rects) {
    const x0 = Math.max(0, Math.min(width - 1, Math.floor(rect.x)));
    const y0 = Math.max(0, Math.min(height - 1, Math.floor(rect.y)));
    const x1 = Math.max(x0 + 1, Math.min(width, Math.ceil(rect.x + rect.width)));
    const y1 = Math.max(y0 + 1, Math.min(height, Math.ceil(rect.y + rect.height)));
    const rw = x1 - x0;
    const rh = y1 - y0;

    if (rect.mode === "solid") {
      const [cr, cg, cb] = hexToRgb(rect.colorHex ?? "#000000");
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = (y * width + x) * 4;
          out[idx] = cr;
          out[idx + 1] = cg;
          out[idx + 2] = cb;
          out[idx + 3] = 255;
        }
      }
      continue;
    }

    // Extract region sub-buffer
    const sub = new Uint8ClampedArray(rw * rh * 4);
    for (let y = 0; y < rh; y++) {
      const srcStart = ((y0 + y) * width + x0) * 4;
      sub.set(out.subarray(srcStart, srcStart + rw * 4), y * rw * 4);
    }

    const processed =
      rect.mode === "pixelate"
        ? applyPixelArt(sub, rw, rh, rect.strength ?? 14, 32)
        : applyBoxBlur(applyBoxBlur(sub, rw, rh, rect.strength ?? 12), rw, rh, rect.strength ?? 12);

    for (let y = 0; y < rh; y++) {
      const dstStart = ((y0 + y) * width + x0) * 4;
      out.set(processed.subarray(y * rw * 4, (y + 1) * rw * 4), dstStart);
    }
  }
  return out;
}

export interface ImageDiffMetrics {
  diffRgba: Uint8ClampedArray;
  diffPixels: number;
  totalPixels: number;
  diffPercent: number;
  similarityPercent: number;
}

/**
 * Pixel-by-pixel comparison of two equal-sized RGBA buffers.
 */
export function computeRgbaDiff(
  a: Uint8ClampedArray,
  b: Uint8ClampedArray,
  threshold = 20,
): ImageDiffMetrics {
  const len = Math.min(a.length, b.length);
  const diffRgba = new Uint8ClampedArray(len);
  const totalPixels = Math.floor(len / 4);
  let diffPixels = 0;

  for (let i = 0; i < len; i += 4) {
    const delta =
      Math.abs(a[i] - b[i]) +
      Math.abs(a[i + 1] - b[i + 1]) +
      Math.abs(a[i + 2] - b[i + 2]) +
      Math.abs(a[i + 3] - b[i + 3]);
    if (delta > threshold) {
      diffPixels++;
      diffRgba[i] = 225;
      diffRgba[i + 1] = 29;
      diffRgba[i + 2] = 72;
      diffRgba[i + 3] = 255;
    } else {
      const g = clampByte(luma(a[i], a[i + 1], a[i + 2]) * 0.4 + 145);
      diffRgba[i] = g;
      diffRgba[i + 1] = g;
      diffRgba[i + 2] = g;
      diffRgba[i + 3] = 255;
    }
  }

  const diffPercent = totalPixels > 0 ? Math.round((diffPixels / totalPixels) * 10000) / 100 : 0;
  return {
    diffRgba,
    diffPixels,
    totalPixels,
    diffPercent,
    similarityPercent: Math.round((100 - diffPercent) * 100) / 100,
  };
}
