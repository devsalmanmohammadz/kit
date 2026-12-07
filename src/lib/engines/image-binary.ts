// Pure binary image signature detection, real multi-size .ico encoder,
// ASCII art converter, placeholder SVG generator, sprite-sheet atlas packer,
// and deterministic local sample image generators.

import { encodeRgbaToPng } from "./pdf-inspect";
import { clampByte, hexToRgb } from "./image-pixels";

export type DetectedImageFormat =
  | "png"
  | "jpeg"
  | "webp"
  | "gif"
  | "bmp"
  | "avif"
  | "ico"
  | "svg"
  | "unknown";

/**
 * Inspects leading magic bytes so format verification never trusts filenames alone.
 */
export function detectImageSignature(bytes: Uint8Array): DetectedImageFormat {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return "png";
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return "gif";
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return "bmp";
  }
  if (bytes.length >= 4 && bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) {
    return "ico";
  }
  if (bytes.length >= 12) {
    const ftyp = String.fromCharCode(bytes[4], bytes[5], bytes[6], bytes[7]);
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (ftyp === "ftyp" && (brand === "avif" || brand === "avis" || brand === "mif1")) {
      return "avif";
    }
  }
  const headText = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, Math.min(bytes.length, 256)))
    .trimStart();
  if (headText.startsWith("<svg") || (headText.startsWith("<?xml") && headText.includes("<svg"))) {
    return "svg";
  }
  return "unknown";
}

/**
 * Encodes one or more PNG frames into a standards-compliant multi-size Windows .ico binary.
 * Uses PNG-in-ICO payload format (supported natively by Windows, macOS, Linux, and all modern browsers).
 */
export function encodeMultiSizeIco(
  frames: Array<{ size: number; png: Uint8Array }>,
): Uint8Array {
  if (frames.length === 0) {
    throw new Error("At least one PNG icon frame is required to build an ICO file.");
  }

  const headerSize = 6;
  const dirEntrySize = 16;
  const directoryTotal = headerSize + frames.length * dirEntrySize;
  const totalBytes = directoryTotal + frames.reduce((sum, f) => sum + f.png.byteLength, 0);

  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  // ICONDIR header
  view.setUint16(0, 0, true); // Reserved (must be 0)
  view.setUint16(2, 1, true); // Type: 1 = ICO
  view.setUint16(4, frames.length, true); // Image count

  let dataOffset = directoryTotal;
  frames.forEach((frame, idx) => {
    const entryOffset = headerSize + idx * dirEntrySize;
    const dimByte = frame.size >= 256 ? 0 : Math.max(1, Math.min(255, frame.size));
    out[entryOffset + 0] = dimByte; // Width
    out[entryOffset + 1] = dimByte; // Height
    out[entryOffset + 2] = 0; // Color palette
    out[entryOffset + 3] = 0; // Reserved
    view.setUint16(entryOffset + 4, 1, true); // Color planes
    view.setUint16(entryOffset + 6, 32, true); // Bits per pixel
    view.setUint32(entryOffset + 8, frame.png.byteLength, true); // Payload size
    view.setUint32(entryOffset + 12, dataOffset, true); // Offset to PNG bytes

    out.set(frame.png, dataOffset);
    dataOffset += frame.png.byteLength;
  });

  return out;
}

export const FAVICON_EXPORT_SIZES = [16, 32, 48, 64, 180, 192, 512] as const;

export const APP_ICON_PRESETS: Array<{ folder: string; name: string; size: number; platform: "iOS" | "Android" | "Web" }> = [
  { folder: "ios", name: "icon-20@2x.png", size: 40, platform: "iOS" },
  { folder: "ios", name: "icon-20@3x.png", size: 60, platform: "iOS" },
  { folder: "ios", name: "icon-29@2x.png", size: 58, platform: "iOS" },
  { folder: "ios", name: "icon-29@3x.png", size: 87, platform: "iOS" },
  { folder: "ios", name: "icon-40@2x.png", size: 80, platform: "iOS" },
  { folder: "ios", name: "icon-40@3x.png", size: 120, platform: "iOS" },
  { folder: "ios", name: "icon-60@2x.png", size: 120, platform: "iOS" },
  { folder: "ios", name: "icon-60@3x.png", size: 180, platform: "iOS" },
  { folder: "ios", name: "icon-76@2x.png", size: 152, platform: "iOS" },
  { folder: "ios", name: "icon-83.5@2x.png", size: 167, platform: "iOS" },
  { folder: "ios", name: "AppStore-1024.png", size: 1024, platform: "iOS" },
  { folder: "android/mipmap-mdpi", name: "ic_launcher.png", size: 48, platform: "Android" },
  { folder: "android/mipmap-hdpi", name: "ic_launcher.png", size: 72, platform: "Android" },
  { folder: "android/mipmap-xhdpi", name: "ic_launcher.png", size: 96, platform: "Android" },
  { folder: "android/mipmap-xxhdpi", name: "ic_launcher.png", size: 144, platform: "Android" },
  { folder: "android/mipmap-xxxhdpi", name: "ic_launcher.png", size: 192, platform: "Android" },
  { folder: "android", name: "playstore-512.png", size: 512, platform: "Android" },
  { folder: "web", name: "icon-192.png", size: 192, platform: "Web" },
  { folder: "web", name: "icon-512.png", size: 512, platform: "Web" },
];

/**
 * Converts RGBA pixel data into plain ASCII, Unicode shading blocks, or colored HTML spans.
 */
export function rgbaToAscii(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: {
    cols?: number;
    mode?: "plain" | "blocks" | "html";
    invert?: boolean;
  } = {},
): { text: string; html: string; rows: number; cols: number } {
  const cols = Math.max(16, Math.min(180, Math.round(options.cols ?? 80)));
  // Characters are roughly ~2x taller than wide, so halve vertical sampling
  const rows = Math.max(8, Math.round((height / Math.max(1, width)) * cols * 0.52));
  const ramp =
    options.mode === "blocks"
      ? " ░▒▓█"
      : " .:-=+*#%@";

  const textLines: string[] = [];
  const htmlLines: string[] = [];

  for (let r = 0; r < rows; r++) {
    const sy = Math.min(height - 1, Math.floor((r / rows) * height));
    let line = "";
    let hLine = "";
    for (let c = 0; c < cols; c++) {
      const sx = Math.min(width - 1, Math.floor((c / cols) * width));
      const idx = (sy * width + sx) * 4;
      const red = rgba[idx];
      const green = rgba[idx + 1];
      const blue = rgba[idx + 2];
      const lum = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
      const norm = options.invert ? 1 - lum : lum;
      const charIdx = Math.min(ramp.length - 1, Math.max(0, Math.floor(norm * (ramp.length - 1))));
      const ch = ramp[charIdx];
      line += ch;
      const escaped = ch === " " ? "&nbsp;" : ch;
      hLine += `<span style="color:rgb(${red},${green},${blue})">${escaped}</span>`;
    }
    textLines.push(line);
    htmlLines.push(hLine);
  }

  return {
    text: textLines.join("\n"),
    html: `<pre style="background:#09090b;color:#f4f4f5;padding:16px;font:10px/1.05 monospace;overflow:auto;border-radius:10px;">${htmlLines.join("\n")}</pre>`,
    rows,
    cols,
  };
}

/**
 * Generates clean SVG markup for custom placeholder images.
 */
export function buildPlaceholderSvg(options: {
  width: number;
  height: number;
  bgHex: string;
  textHex: string;
  label?: string;
}): string {
  const w = Math.max(16, Math.min(4096, Math.round(options.width)));
  const h = Math.max(16, Math.min(4096, Math.round(options.height)));
  const safeLabel = (options.label?.trim() || `${w} × ${h}`)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const fontSize = Math.max(12, Math.min(96, Math.round(Math.min(w, h) * 0.14)));

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="100%" height="100%" fill="${options.bgHex}" />
  <rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" fill="none" stroke="${options.textHex}" stroke-opacity="0.18" />
  <text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="${options.textHex}" font-family="system-ui, -apple-system, sans-serif" font-weight="600" font-size="${fontSize}">${safeLabel}</text>
</svg>`;
}

export interface SpriteFrameInput {
  name: string;
  width: number;
  height: number;
}

export interface SpritePlacement {
  name: string;
  className: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SpriteSheetLayout {
  sheetWidth: number;
  sheetHeight: number;
  placements: SpritePlacement[];
  css: string;
  json: string;
}

/**
 * Packs variable-size sprites cleanly into rows with padding and generates CSS + JSON atlas.
 */
export function buildSpriteSheetLayout(
  items: SpriteFrameInput[],
  options: { columns?: number; padding?: number; prefix?: string } = {},
): SpriteSheetLayout {
  const pad = Math.max(0, Math.min(64, Math.round(options.padding ?? 4)));
  const cols = Math.max(1, Math.min(32, Math.round(options.columns ?? Math.ceil(Math.sqrt(items.length || 1)))));
  const prefix = (options.prefix || "sprite").replace(/[^a-zA-Z0-9_-]/g, "");

  const placements: SpritePlacement[] = [];
  let cursorX = pad;
  let cursorY = pad;
  let rowHeight = 0;
  let sheetWidth = pad;

  items.forEach((item, idx) => {
    if (idx > 0 && idx % cols === 0) {
      cursorX = pad;
      cursorY += rowHeight + pad;
      rowHeight = 0;
    }
    const baseName = item.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_-]+/g, "-").toLowerCase() || `frame-${idx + 1}`;
    placements.push({
      name: item.name,
      className: `${prefix}-${baseName}`,
      x: cursorX,
      y: cursorY,
      width: item.width,
      height: item.height,
    });
    cursorX += item.width + pad;
    rowHeight = Math.max(rowHeight, item.height);
    sheetWidth = Math.max(sheetWidth, cursorX);
  });

  const sheetHeight = Math.max(1, cursorY + rowHeight + pad);
  const cssLines = [
    `.${prefix} { background-image: url("sprite-sheet.png"); background-repeat: no-repeat; display: inline-block; }`,
    ...placements.map(
      (p) => `.${p.className} { width: ${p.width}px; height: ${p.height}px; background-position: -${p.x}px -${p.y}px; }`,
    ),
  ];

  const atlas = {
    meta: { image: "sprite-sheet.png", size: { w: sheetWidth, h: sheetHeight }, count: placements.length },
    frames: Object.fromEntries(
      placements.map((p) => [p.name, { x: p.x, y: p.y, w: p.width, h: p.height, className: p.className }]),
    ),
  };

  return {
    sheetWidth,
    sheetHeight,
    placements,
    css: cssLines.join("\n"),
    json: JSON.stringify(atlas, null, 2),
  };
}

/**
 * Encodes a valid 24-bit uncompressed Windows BMP binary for testing BMP-to-PNG conversion.
 */
export function encodeRgbaToBmp(width: number, height: number, rgba: Uint8ClampedArray): Uint8Array {
  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelArraySize = rowStride * height;
  const fileSize = 54 + pixelArraySize;
  const bmp = new Uint8Array(fileSize);
  const view = new DataView(bmp.buffer);

  // BITMAPFILEHEADER
  bmp[0] = 0x42; // 'B'
  bmp[1] = 0x4d; // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true); // bottom-up
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelArraySize, true);

  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y;
    const rowOff = 54 + y * rowStride;
    for (let x = 0; x < width; x++) {
      const sIdx = (srcY * width + x) * 4;
      bmp[rowOff + x * 3 + 0] = rgba[sIdx + 2]; // B
      bmp[rowOff + x * 3 + 1] = rgba[sIdx + 1]; // G
      bmp[rowOff + x * 3 + 2] = rgba[sIdx + 0]; // R
    }
  }
  return bmp;
}

/**
 * Generates deterministic high-contrast local sample images (photo, white-bg logo,
 * green-screen portrait, and revised comparison variant) as pure PNG/BMP bytes.
 */
export function createSamplePngBytes(
  variant: "photo" | "photo-revised" | "white-logo" | "green-screen" = "photo",
  width = 320,
  height = 220,
): Uint8Array {
  const rgba = new Uint8ClampedArray(width * height * 4);
  const [accentR, accentG, accentB] =
    variant === "photo-revised" ? hexToRgb("#EA580C") : hexToRgb("#0284C7");

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const nx = x / width;
      const ny = y / height;

      if (variant === "white-logo") {
        // Crisp geometric ring + inner diamond on pure white background
        const dx = (x - width / 2) / (height * 0.36);
        const dy = (y - height / 2) / (height * 0.36);
        const dist = Math.hypot(dx, dy);
        if (dist < 1 && dist > 0.55) {
          rgba[idx] = 17;
          rgba[idx + 1] = 24;
          rgba[idx + 2] = 39;
          rgba[idx + 3] = 255;
        } else if (Math.abs(dx) + Math.abs(dy) < 0.35) {
          rgba[idx] = 14;
          rgba[idx + 1] = 165;
          rgba[idx + 2] = 233;
          rgba[idx + 3] = 255;
        } else {
          rgba[idx] = 255;
          rgba[idx + 1] = 255;
          rgba[idx + 2] = 255;
          rgba[idx + 3] = 255;
        }
      } else if (variant === "green-screen") {
        // Vibrant chroma-key green backdrop (#00B140) with centered subject silhouette
        const dx = (x - width / 2) / (width * 0.24);
        const dy = (y - height * 0.62) / (height * 0.38);
        const headDist = Math.hypot((x - width / 2) / (height * 0.16), (y - height * 0.3) / (height * 0.16));
        if (headDist < 1 || (Math.hypot(dx, dy) < 1 && y > height * 0.42)) {
          rgba[idx] = headDist < 1 ? 232 : 30;
          rgba[idx + 1] = headDist < 1 ? 186 : 41;
          rgba[idx + 2] = headDist < 1 ? 150 : 59;
          rgba[idx + 3] = 255;
        } else {
          rgba[idx] = 0;
          rgba[idx + 1] = 177;
          rgba[idx + 2] = 64;
          rgba[idx + 3] = 255;
        }
      } else {
        // Scenic sunset/ocean mountain sample with high-contrast shapes for filters & comparison
        const skyR = clampByte(24 + (1 - ny) * 20 + nx * 165);
        const skyG = clampByte(75 + (1 - ny) * 95 + (variant === "photo-revised" ? 28 : 0));
        const skyB = clampByte(150 + (1 - ny) * 85 - nx * 45);
        const sunDist = Math.hypot(x - width * 0.72, y - height * 0.32);
        const mountainY = height * (0.64 - 0.18 * Math.sin(nx * Math.PI * 2.1) - 0.08 * Math.cos(nx * Math.PI * 5));

        if (y > mountainY) {
          const ridge = (y - mountainY) / Math.max(1, height - mountainY);
          rgba[idx] = clampByte(22 + ridge * 26);
          rgba[idx + 1] = clampByte(34 + ridge * 38);
          rgba[idx + 2] = clampByte(56 + ridge * 44);
          rgba[idx + 3] = 255;
        } else if (sunDist < height * 0.14) {
          rgba[idx] = 253;
          rgba[idx + 1] = 224;
          rgba[idx + 2] = 71;
          rgba[idx + 3] = 255;
        } else if (x > 22 && x < 126 && y > 22 && y < 62) {
          // Badge block (changes color between photo & photo-revised for compare testing)
          rgba[idx] = accentR;
          rgba[idx + 1] = accentG;
          rgba[idx + 2] = accentB;
          rgba[idx + 3] = 255;
        } else {
          rgba[idx] = skyR;
          rgba[idx + 1] = skyG;
          rgba[idx + 2] = skyB;
          rgba[idx + 3] = 255;
        }
      }
    }
  }

  return encodeRgbaToPng(width, height, new Uint8Array(rgba.buffer, rgba.byteOffset, rgba.byteLength));
}
