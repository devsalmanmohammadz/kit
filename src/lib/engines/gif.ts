/**
 * Pure TypeScript GIF89a LZW Encoder & Decoder + Media Formatting Utilities
 * Zero external dependencies — works identically in browser and Node unit tests.
 */

export interface GifFrameInput {
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  delayMs: number;
}

export interface DecodedGif {
  width: number;
  height: number;
  frames: GifFrameInput[];
}

/**
 * Formats seconds into mm:ss.d or hh:mm:ss.d for media timelines.
 */
export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00.0";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  const secStr = secs.toFixed(1).padStart(4, "0");
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${secStr}`;
  }
  return `${String(mins).padStart(2, "0")}:${secStr}`;
}

export function computeAspectRatioLabel(width: number, height: number): string {
  if (!width || !height) return "—";
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const d = gcd(Math.round(width), Math.round(height));
  return `${Math.round(width / d)}:${Math.round(height / d)}`;
}

// ============================================================================
// Pure GIF89a Encoder (256-color Uniform Cube Palette + Standard LZW)
// ============================================================================

/**
 * Builds a deterministic 256-color RGB palette:
 * - Indices 0..215: 6×6×6 web-safe uniform RGB color cube
 * - Indices 216..255: 40-step smooth grayscale ramp
 */
function buildStandard256Palette(): Uint8Array {
  const palette = new Uint8Array(256 * 3);
  let idx = 0;
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        palette[idx++] = Math.round((r * 255) / 5);
        palette[idx++] = Math.round((g * 255) / 5);
        palette[idx++] = Math.round((b * 255) / 5);
      }
    }
  }
  for (let i = 0; i < 40; i++) {
    const v = Math.round((i * 255) / 39);
    palette[idx++] = v;
    palette[idx++] = v;
    palette[idx++] = v;
  }
  return palette;
}

function quantizeRgbaToPalette(rgba: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const pixels = width * height;
  const indexed = new Uint8Array(pixels);
  for (let i = 0; i < pixels; i++) {
    const r = rgba[i * 4];
    const g = rgba[i * 4 + 1];
    const b = rgba[i * 4 + 2];
    const a = rgba[i * 4 + 3];

    // Blend semi-transparent pixels over white background
    const rr = a < 255 ? Math.round((r * a + 255 * (255 - a)) / 255) : r;
    const gg = a < 255 ? Math.round((g * a + 255 * (255 - a)) / 255) : g;
    const bb = a < 255 ? Math.round((b * a + 255 * (255 - a)) / 255) : b;

    // If nearly grayscale, snap to the 40-level grayscale ramp for smoother gradients
    const maxC = Math.max(rr, gg, bb);
    const minC = Math.min(rr, gg, bb);
    if (maxC - minC <= 6) {
      const gray = Math.round((rr + gg + bb) / 3);
      indexed[i] = 216 + Math.round((gray * 39) / 255);
    } else {
      const ri = Math.round((rr * 5) / 255);
      const gi = Math.round((gg * 5) / 255);
      const bi = Math.round((bb * 5) / 255);
      indexed[i] = ri * 36 + gi * 6 + bi;
    }
  }
  return indexed;
}

/**
 * Standard GIF LZW encoder with variable code size (9..12 bits) and clear-code resets.
 */
function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let nextCode = eoiCode + 1;
  let codeSize = minCodeSize + 1;

  const outBytes: number[] = [];
  let bitBuffer = 0;
  let bitCount = 0;

  const emitCode = (code: number) => {
    bitBuffer |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      outBytes.push(bitBuffer & 0xff);
      bitBuffer >>= 8;
      bitCount -= 8;
    }
  };

  // Dictionary maps (prefix << 8) | suffix -> code
  let dict = new Map<number, number>();
  emitCode(clearCode);

  if (indices.length > 0) {
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i];
      const key = (prefix << 8) | k;
      const existing = dict.get(key);
      if (existing !== undefined) {
        prefix = existing;
      } else {
        emitCode(prefix);
        if (nextCode < 4096) {
          dict.set(key, nextCode);
          if (nextCode === 1 << codeSize && codeSize < 12) {
            codeSize++;
          }
          nextCode++;
        } else {
          emitCode(clearCode);
          dict = new Map<number, number>();
          codeSize = minCodeSize + 1;
          nextCode = eoiCode + 1;
        }
        prefix = k;
      }
    }
    emitCode(prefix);
  }

  emitCode(eoiCode);
  if (bitCount > 0) {
    outBytes.push(bitBuffer & 0xff);
  }

  // Package into GIF sub-blocks (max 255 bytes each) + 0x00 terminator
  const blocks: number[] = [minCodeSize];
  for (let i = 0; i < outBytes.length; i += 255) {
    const chunkLen = Math.min(255, outBytes.length - i);
    blocks.push(chunkLen);
    for (let j = 0; j < chunkLen; j++) {
      blocks.push(outBytes[i + j]);
    }
  }
  blocks.push(0x00);
  return new Uint8Array(blocks);
}

/**
 * Encodes one or more RGBA frames into a valid animated GIF89a binary file.
 */
export function encodeGif89a(
  frames: GifFrameInput[],
  options?: { loopCount?: number },
): Uint8Array {
  if (!frames.length) {
    throw new Error("At least one image frame is required to generate a GIF.");
  }

  const width = frames[0].width;
  const height = frames[0].height;
  if (width <= 0 || height <= 0 || width > 4096 || height > 4096) {
    throw new Error("GIF dimensions must be between 1×1 and 4096×4096 pixels.");
  }

  const palette = buildStandard256Palette();
  const loopCount = options?.loopCount ?? 0; // 0 = infinite loop
  const chunks: Uint8Array[] = [];

  // 1. Header + Logical Screen Descriptor
  const header = new Uint8Array(13);
  header.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0); // "GIF89a"
  header[6] = width & 0xff;
  header[7] = (width >> 8) & 0xff;
  header[8] = height & 0xff;
  header[9] = (height >> 8) & 0xff;
  header[10] = 0xf7; // Global Color Table flag (1), color res (7), sort (0), size (7 -> 256 colors)
  header[11] = 0; // Background color index
  header[12] = 0; // Pixel aspect ratio
  chunks.push(header);

  // 2. Global Color Table (256 * 3 bytes)
  chunks.push(palette);

  // 3. NETSCAPE2.0 Looping Application Extension
  if (frames.length > 1) {
    chunks.push(
      new Uint8Array([
        0x21, 0xff, 0x0b,
        0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
        0x03, 0x01,
        loopCount & 0xff, (loopCount >> 8) & 0xff,
        0x00,
      ]),
    );
  }

  // 4. Frames (Graphic Control Extension + Image Descriptor + LZW Data)
  for (const frame of frames) {
    if (frame.width !== width || frame.height !== height) {
      throw new Error("All GIF frames must share the same dimensions.");
    }
    const delayCs = Math.max(2, Math.round(frame.delayMs / 10));
    // GCE
    chunks.push(
      new Uint8Array([
        0x21, 0xf9, 0x04,
        0x04, // Disposal method = do not dispose (overwrite full frame), no transparency
        delayCs & 0xff, (delayCs >> 8) & 0xff,
        0x00,
        0x00,
      ]),
    );

    // Image Descriptor
    chunks.push(
      new Uint8Array([
        0x2c,
        0x00, 0x00, // left
        0x00, 0x00, // top
        width & 0xff, (width >> 8) & 0xff,
        height & 0xff, (height >> 8) & 0xff,
        0x00, // no local color table, not interlaced
      ]),
    );

    const indexed = quantizeRgbaToPalette(frame.rgba, width, height);
    chunks.push(lzwEncode(indexed, 8));
  }

  // 5. Trailer
  chunks.push(new Uint8Array([0x3b]));

  const totalLen = chunks.reduce((sum, c) => sum + c.length, 0);
  const output = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of chunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  return output;
}

// ============================================================================
// Pure GIF87a / GIF89a Frame Decoder
// ============================================================================

function lzwDecode(minCodeSize: number, data: Uint8Array, expectedPixels: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;

  const prefix = new Int32Array(4096);
  const suffix = new Uint8Array(4096);
  const stack = new Uint8Array(4096);

  for (let i = 0; i < clearCode; i++) {
    prefix[i] = -1;
    suffix[i] = i;
  }

  const out = new Uint8Array(expectedPixels);
  let outPos = 0;

  let bitPos = 0;
  const totalBits = data.length * 8;
  const readCode = (): number => {
    if (bitPos + codeSize > totalBits) return eoiCode;
    let code = 0;
    for (let i = 0; i < codeSize; i++) {
      const byteIdx = (bitPos + i) >> 3;
      const bitIdx = (bitPos + i) & 7;
      if ((data[byteIdx] >> bitIdx) & 1) {
        code |= 1 << i;
      }
    }
    bitPos += codeSize;
    return code;
  };

  let prevCode = -1;
  let firstChar = 0;

  while (outPos < expectedPixels) {
    const code = readCode();
    if (code === eoiCode) break;
    if (code === clearCode) {
      codeSize = minCodeSize + 1;
      nextCode = eoiCode + 1;
      prevCode = -1;
      continue;
    }

    let inCode = code;
    let stackPos = 0;
    if (code >= nextCode) {
      if (prevCode === -1) break;
      stack[stackPos++] = firstChar;
      inCode = prevCode;
    }

    while (inCode >= clearCode && stackPos < 4096) {
      stack[stackPos++] = suffix[inCode];
      inCode = prefix[inCode];
    }
    firstChar = suffix[inCode];
    stack[stackPos++] = firstChar;

    for (let i = stackPos - 1; i >= 0 && outPos < expectedPixels; i--) {
      out[outPos++] = stack[i];
    }

    if (prevCode !== -1 && nextCode < 4096) {
      prefix[nextCode] = prevCode;
      suffix[nextCode] = firstChar;
      nextCode++;
      if (nextCode === 1 << codeSize && codeSize < 12) {
        codeSize++;
      }
    }
    prevCode = code;
  }

  return out;
}

/**
 * Decodes a binary GIF87a/GIF89a file into fully composited RGBA frames with per-frame delays.
 */
export function decodeGif89a(bytes: Uint8Array): DecodedGif {
  if (bytes.length < 14) {
    throw new Error("Invalid GIF file: file is too short.");
  }
  const sig = String.fromCharCode(...bytes.slice(0, 6));
  if (sig !== "GIF89a" && sig !== "GIF87a") {
    throw new Error("Invalid GIF file: missing GIF87a/GIF89a header.");
  }

  const width = bytes[6] | (bytes[7] << 8);
  const height = bytes[8] | (bytes[9] << 8);
  const packed = bytes[10];
  const hasGct = (packed & 0x80) !== 0;
  const gctSize = hasGct ? 1 << ((packed & 0x07) + 1) : 0;

  let pos = 13;
  const globalColorTable = hasGct ? bytes.slice(pos, pos + gctSize * 3) : null;
  pos += gctSize * 3;

  const canvas = new Uint8ClampedArray(width * height * 4);
  const frames: GifFrameInput[] = [];

  let delayMs = 100;
  let disposal = 0;
  let hasTransparency = false;
  let transparentIndex = 0;

  const readSubBlocks = (): Uint8Array => {
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (pos < bytes.length) {
      const len = bytes[pos++];
      if (len === 0) break;
      chunks.push(bytes.slice(pos, pos + len));
      total += len;
      pos += len;
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.length;
    }
    return merged;
  };

  while (pos < bytes.length) {
    const introducer = bytes[pos++];
    if (introducer === 0x3b) break; // Trailer

    if (introducer === 0x21) {
      // Extension block
      const label = bytes[pos++];
      if (label === 0xf9) {
        const blockSize = bytes[pos++];
        if (blockSize === 4) {
          const gcePacked = bytes[pos];
          disposal = (gcePacked >> 2) & 0x07;
          hasTransparency = (gcePacked & 0x01) !== 0;
          const delayCs = bytes[pos + 1] | (bytes[pos + 2] << 8);
          delayMs = Math.max(20, delayCs * 10);
          transparentIndex = bytes[pos + 3];
        }
        pos += blockSize;
        if (bytes[pos] === 0) pos++;
      } else {
        readSubBlocks();
      }
      continue;
    }

    if (introducer === 0x2c) {
      const left = bytes[pos] | (bytes[pos + 1] << 8);
      const top = bytes[pos + 2] | (bytes[pos + 3] << 8);
      const fw = bytes[pos + 4] | (bytes[pos + 5] << 8);
      const fh = bytes[pos + 6] | (bytes[pos + 7] << 8);
      const imgPacked = bytes[pos + 8];
      pos += 9;

      const hasLct = (imgPacked & 0x80) !== 0;
      const interlaced = (imgPacked & 0x40) !== 0;
      const lctSize = hasLct ? 1 << ((imgPacked & 0x07) + 1) : 0;
      const colorTable = hasLct ? bytes.slice(pos, pos + lctSize * 3) : globalColorTable;
      pos += lctSize * 3;

      const minCodeSize = bytes[pos++];
      const compressed = readSubBlocks();
      const indices = lzwDecode(minCodeSize, compressed, fw * fh);

      const previousCanvas = disposal === 3 ? new Uint8ClampedArray(canvas) : null;

      // De-interlace row mapping if needed
      const rowMap = new Int32Array(fh);
      if (interlaced) {
        const passes = [
          [0, 8],
          [4, 8],
          [2, 4],
          [1, 2],
        ];
        let srcRow = 0;
        for (const [start, step] of passes) {
          for (let y = start; y < fh; y += step) {
            rowMap[srcRow++] = y;
          }
        }
      } else {
        for (let y = 0; y < fh; y++) rowMap[y] = y;
      }

      if (colorTable) {
        for (let sy = 0; sy < fh; sy++) {
          const dy = top + rowMap[sy];
          if (dy < 0 || dy >= height) continue;
          for (let sx = 0; sx < fw; sx++) {
            const dx = left + sx;
            if (dx < 0 || dx >= width) continue;
            const colorIdx = indices[sy * fw + sx];
            if (hasTransparency && colorIdx === transparentIndex) continue;
            const dst = (dy * width + dx) * 4;
            canvas[dst] = colorTable[colorIdx * 3] ?? 0;
            canvas[dst + 1] = colorTable[colorIdx * 3 + 1] ?? 0;
            canvas[dst + 2] = colorTable[colorIdx * 3 + 2] ?? 0;
            canvas[dst + 3] = 255;
          }
        }
      }

      frames.push({
        width,
        height,
        delayMs,
        rgba: new Uint8ClampedArray(canvas),
      });

      // Apply disposal for next frame
      if (disposal === 2) {
        for (let y = top; y < Math.min(height, top + fh); y++) {
          for (let x = left; x < Math.min(width, left + fw); x++) {
            const dst = (y * width + x) * 4;
            canvas[dst] = 0;
            canvas[dst + 1] = 0;
            canvas[dst + 2] = 0;
            canvas[dst + 3] = 0;
          }
        }
      } else if (disposal === 3 && previousCanvas) {
        canvas.set(previousCanvas);
      }

      // Reset GCE state
      delayMs = 100;
      disposal = 0;
      hasTransparency = false;
      transparentIndex = 0;
      continue;
    }
  }

  if (!frames.length) {
    throw new Error("No image frames were found inside this GIF.");
  }

  return { width, height, frames };
}
