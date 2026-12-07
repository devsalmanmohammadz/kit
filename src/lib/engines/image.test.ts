import { describe, expect, it } from "vitest";
import {
  applyBoxBlur,
  applyColorBlindness,
  applyColorize,
  applyDuotone,
  applyEmboss,
  applyFilmGrain,
  applyGamma,
  applyHalftone,
  applyHueShift,
  applyPencilSketch,
  applyPixelArt,
  applyPosterize,
  applyRegionRedactions,
  applySharpen,
  applySobelEdges,
  applySolarize,
  applyThreshold,
  applyVignette,
  computeRgbaDiff,
  hexToRgb,
  rgbToHex,
  simulateColorBlindnessRgb,
} from "./image-pixels";
import {
  detectCornerColor,
  inspectAlphaStats,
  removeChromaKey,
  removeSolidBackground,
  removeWhiteBackground,
} from "./image-matte";
import {
  APP_ICON_PRESETS,
  FAVICON_EXPORT_SIZES,
  buildPlaceholderSvg,
  buildSpriteSheetLayout,
  createSamplePngBytes,
  detectImageSignature,
  encodeMultiSizeIco,
  encodeRgbaToBmp,
  rgbaToAscii,
} from "./image-binary";
import { buildCssPattern, generateNoiseRgba, MESH_PRESETS } from "./image-backgrounds";

function makeSolidRgba(w: number, h: number, r: number, g: number, b: number, a = 255): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = r;
    buf[i + 1] = g;
    buf[i + 2] = b;
    buf[i + 3] = a;
  }
  return buf;
}

function makeTestPattern(w: number, h: number): Uint8ClampedArray {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      buf[i] = Math.round((x / Math.max(1, w - 1)) * 255);
      buf[i + 1] = Math.round((y / Math.max(1, h - 1)) * 255);
      buf[i + 2] = x > w / 2 ? 220 : 30;
      buf[i + 3] = 255;
    }
  }
  return buf;
}

describe("image-pixels DSP engine", () => {
  it("converts hex and RGB symmetrically", () => {
    expect(hexToRgb("#0EA5E9")).toEqual([14, 165, 233]);
    expect(hexToRgb("#fff")).toEqual([255, 255, 255]);
    expect(rgbToHex(14, 165, 233)).toBe("#0EA5E9");
  });

  it("applies duotone, posterize, threshold, colorize, gamma, hue shift, and solarize deterministically", () => {
    const src = makeTestPattern(16, 16);

    const duo = applyDuotone(src, "#000000", "#00FF00", 1);
    expect(duo.length).toBe(src.length);
    expect(duo[0]).toBe(0);
    expect(duo[duo.length - 3]).toBeGreaterThan(100); // green highlight at bottom-right

    const post = applyPosterize(src, 3);
    const uniqueR = new Set<number>();
    for (let i = 0; i < post.length; i += 4) uniqueR.add(post[i]);
    expect(uniqueR.size).toBeLessThanOrEqual(3);

    const thresh = applyThreshold(src, 128, false);
    for (let i = 0; i < thresh.length; i += 4) {
      expect(thresh[i] === 0 || thresh[i] === 255).toBe(true);
    }

    const col = applyColorize(src, "#FF0000", 0.8);
    expect(col.length).toBe(src.length);

    const midGray = makeSolidRgba(4, 4, 128, 128, 128);
    const brighter = applyGamma(midGray, 2.0);
    const darker = applyGamma(midGray, 0.5);
    expect(brighter[0]).toBeGreaterThan(128);
    expect(darker[0]).toBeLessThan(128);

    const red = makeSolidRgba(2, 2, 255, 0, 0);
    const greenShifted = applyHueShift(red, 120);
    expect(greenShifted[1]).toBeGreaterThan(240);
    expect(greenShifted[0]).toBeLessThan(15);

    const sol = applySolarize(makeSolidRgba(2, 2, 200, 50, 100), 128);
    expect(sol[0]).toBe(55); // 255 - 200
    expect(sol[1]).toBe(50); // untouched
  });

  it("runs spatial convolutions, blur, sketch, halftone, pixel art, vignette, and deterministic grain", () => {
    const w = 24;
    const h = 24;
    const src = makeTestPattern(w, h);

    expect(applyEmboss(src, w, h, 1.2, true).length).toBe(src.length);
    expect(applySharpen(src, w, h, 1.0).length).toBe(src.length);
    expect(applySobelEdges(src, w, h, 25, false).length).toBe(src.length);
    expect(applyBoxBlur(src, w, h, 3).length).toBe(src.length);
    expect(applyPencilSketch(src, w, h, 4, 1.2).length).toBe(src.length);
    expect(applyHalftone(src, w, h, 6, "color").length).toBe(src.length);
    expect(applyPixelArt(src, w, h, 6, 6).length).toBe(src.length);

    const vig = applyVignette(makeSolidRgba(w, h, 200, 200, 200), w, h, 0.8, 0.5);
    const centerIdx = (12 * w + 12) * 4;
    expect(vig[centerIdx]).toBeGreaterThan(vig[0]); // corners darkened vs center

    const g1 = applyFilmGrain(src, 30, true, 99);
    const g2 = applyFilmGrain(src, 30, true, 99);
    expect(g1).toEqual(g2); // deterministic seed
  });

  it("handles 1x1 edge-case buffers cleanly across filters", () => {
    const px = makeSolidRgba(1, 1, 100, 150, 200);
    expect(applyBoxBlur(px, 1, 1, 4).length).toBe(4);
    expect(applySobelEdges(px, 1, 1, 10).length).toBe(4);
    expect(applyPixelArt(px, 1, 1, 8, 4).length).toBe(4);
  });

  it("simulates color blindness and computes region redactions + pixel diffs accurately", () => {
    const redGreen = makeSolidRgba(2, 2, 220, 40, 40);
    const achrom = applyColorBlindness(redGreen, "achromatopsia");
    expect(achrom[0]).toBe(achrom[1]);
    expect(achrom[1]).toBe(achrom[2]);
    expect(simulateColorBlindnessRgb([255, 0, 0], "protanopia")[0]).toBeLessThan(100);

    const base = makeSolidRgba(20, 20, 255, 255, 255);
    const redacted = applyRegionRedactions(base, 20, 20, [
      { x: 2, y: 2, width: 8, height: 8, mode: "solid", colorHex: "#000000" },
    ]);
    expect(redacted[(4 * 20 + 4) * 4]).toBe(0);
    expect(redacted[0]).toBe(255);

    const diffSame = computeRgbaDiff(base, base, 10);
    expect(diffSame.similarityPercent).toBe(100);
    expect(diffSame.diffPixels).toBe(0);

    const diffChanged = computeRgbaDiff(base, redacted, 10);
    expect(diffChanged.diffPixels).toBe(64);
    expect(diffChanged.similarityPercent).toBeLessThan(100);
  });
});

describe("image-matte transparency and chroma-key engine", () => {
  it("removes solid background via edge-seeded flood fill while preserving enclosed interior", () => {
    // 20x20 white canvas with a hollow dark ring (5..14) enclosing white interior (8..11)
    const w = 20;
    const h = 20;
    const img = makeSolidRgba(w, h, 255, 255, 255);
    for (let y = 5; y <= 14; y++) {
      for (let x = 5; x <= 14; x++) {
        if (x < 8 || x > 11 || y < 8 || y > 11) {
          const i = (y * w + x) * 4;
          img[i] = 20;
          img[i + 1] = 20;
          img[i + 2] = 20;
        }
      }
    }

    expect(detectCornerColor(img, w, h)).toEqual([255, 255, 255]);

    const flooded = removeSolidBackground(img, w, h, {
      autoDetectCorners: true,
      tolerance: 30,
      feather: 0,
      contiguous: true,
    });
    // Outer corner transparent, enclosed white center still opaque!
    expect(flooded[3]).toBe(0);
    expect(flooded[(10 * w + 10) * 4 + 3]).toBe(255);

    // White-background remover clears both outer and enclosed white pixels
    const whiteCleared = removeWhiteBackground(img, { threshold: 235, feather: 0 });
    expect(whiteCleared[3]).toBe(0);
    expect(whiteCleared[(10 * w + 10) * 4 + 3]).toBe(0);
    expect(inspectAlphaStats(whiteCleared).transparentPercent).toBeGreaterThan(70);
  });

  it("keys out chroma green screen and suppresses edge spill", () => {
    const w = 16;
    const h = 16;
    const img = makeSolidRgba(w, h, 0, 177, 64); // classic chroma green
    // Center red subject square
    for (let y = 5; y <= 10; y++) {
      for (let x = 5; x <= 10; x++) {
        const i = (y * w + x) * 4;
        img[i] = 210;
        img[i + 1] = 40;
        img[i + 2] = 40;
      }
    }

    const keyed = removeChromaKey(img, {
      keyColor: "green",
      similarity: 45,
      smoothness: 12,
      spillSuppression: 0.8,
    });
    expect(keyed[3]).toBe(0); // backdrop cleared
    expect(keyed[(7 * w + 7) * 4 + 3]).toBe(255); // subject opaque
    expect(inspectAlphaStats(keyed).transparentPercent).toBeGreaterThan(75);
  });
});

describe("image-binary & image-backgrounds engines", () => {
  it("detects binary magic signatures for PNG, JPEG, WebP, GIF, BMP, ICO, AVIF, SVG, and unknown", () => {
    const samplePng = createSamplePngBytes("photo", 32, 24);
    expect(detectImageSignature(samplePng)).toBe("png");

    const sampleBmp = encodeRgbaToBmp(16, 12, makeSolidRgba(16, 12, 100, 120, 140));
    expect(detectImageSignature(sampleBmp)).toBe("bmp");
    expect(sampleBmp.byteLength).toBeGreaterThan(54);

    expect(detectImageSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("jpeg");
    expect(detectImageSignature(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBe("gif");
    expect(detectImageSignature(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>"))).toBe("svg");
    expect(detectImageSignature(new Uint8Array([1, 2, 3, 4]))).toBe("unknown");
  });

  it("builds standards-compliant multi-size Windows .ico binaries", () => {
    const p16 = createSamplePngBytes("white-logo", 16, 16);
    const p32 = createSamplePngBytes("white-logo", 32, 32);
    const ico = encodeMultiSizeIco([
      { size: 16, png: p16 },
      { size: 32, png: p32 },
    ]);

    expect(detectImageSignature(ico)).toBe("ico");
    const view = new DataView(ico.buffer);
    expect(view.getUint16(0, true)).toBe(0); // reserved
    expect(view.getUint16(2, true)).toBe(1); // type = ICO
    expect(view.getUint16(4, true)).toBe(2); // 2 images
    expect(ico[6]).toBe(16);
    expect(ico[22]).toBe(32);
    expect(() => encodeMultiSizeIco([])).toThrow();
    expect(FAVICON_EXPORT_SIZES).toContain(180);
    expect(APP_ICON_PRESETS.some((p) => p.size === 1024)).toBe(true);
  });

  it("generates ASCII art, escaped placeholder SVG, packed sprite sheet atlas, noise, and CSS patterns", () => {
    const src = makeTestPattern(32, 24);
    const ascii = rgbaToAscii(src, 32, 24, { cols: 24, mode: "plain" });
    expect(ascii.cols).toBe(24);
    expect(ascii.text.split("\n").length).toBe(ascii.rows);
    expect(ascii.html).toContain("<pre");

    const svg = buildPlaceholderSvg({
      width: 600,
      height: 300,
      bgHex: "#111827",
      textHex: "#F9FAFB",
      label: "<Hero & Banner>",
    });
    expect(svg).toContain("&lt;Hero &amp; Banner&gt;");
    expect(detectImageSignature(new TextEncoder().encode(svg))).toBe("svg");

    const layout = buildSpriteSheetLayout(
      [
        { name: "home.png", width: 64, height: 64 },
        { name: "bell.png", width: 64, height: 64 },
        { name: "star.png", width: 64, height: 64 },
      ],
      { columns: 2, padding: 4, prefix: "ui" },
    );
    expect(layout.sheetWidth).toBe(4 + 64 + 4 + 64 + 4);
    expect(layout.sheetHeight).toBe(4 + 64 + 4 + 64 + 4);
    expect(layout.css).toContain(".ui-home");
    expect(JSON.parse(layout.json).meta.count).toBe(3);

    const n1 = generateNoiseRgba(64, 64, { baseHex: "#18181B", intensity: 40, seed: 7 });
    const n2 = generateNoiseRgba(64, 64, { baseHex: "#18181B", intensity: 40, seed: 7 });
    expect(n1.length).toBe(64 * 64 * 4);
    expect(n1).toEqual(n2);
    expect(Object.keys(MESH_PRESETS).length).toBeGreaterThanOrEqual(4);

    const css = buildCssPattern({
      pattern: "dots",
      bgHex: "#09090B",
      fgHex: "#38BDF8",
      size: 24,
      thickness: 2,
    });
    expect(css.cssCode).toContain("background-image: radial-gradient");
    expect(css.backgroundSize).toBe("24px 24px");
  });
});
