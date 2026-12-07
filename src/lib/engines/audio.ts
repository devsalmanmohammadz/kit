/**
 * Browser-local Audio DSP, Synthesis, FFT Spectrogram & PCM WAV Engine
 * Original implementation using standard TypedArrays and mathematical DSP primitives.
 */

export type WaveformType = "sine" | "square" | "triangle" | "sawtooth";
export type NoiseType = "white" | "pink" | "brown";
export type FadeCurve = "linear" | "exponential" | "equal-power";
export type ChannelLayoutMode =
  | "mono-mix"
  | "mono-left"
  | "mono-right"
  | "stereo-duplicate"
  | "stereo-wide";

export interface AudioAnalysis {
  durationSec: number;
  sampleRate: number;
  channels: number;
  totalSamples: number;
  peakLinear: number;
  peakDb: number;
  rmsLinear: number;
  rmsDb: number;
  dynamicRangeDb: number;
  clippedSamples: number;
  dcOffset: number;
}

export interface MediaSignatureInfo {
  container: string;
  mime: string;
  signatureHex: string;
}

export interface SpectrogramResult {
  frames: number;
  bins: number;
  fftSize: number;
  sampleRate: number;
  durationSec: number;
  magnitudesDb: Float32Array[];
}

export const DTMF_FREQS: Record<string, [number, number]> = {
  "1": [697, 1209],
  "2": [697, 1336],
  "3": [697, 1477],
  A: [697, 1633],
  "4": [770, 1209],
  "5": [770, 1336],
  "6": [770, 1477],
  B: [770, 1633],
  "7": [852, 1209],
  "8": [852, 1336],
  "9": [852, 1477],
  C: [852, 1633],
  "*": [941, 1209],
  "0": [941, 1336],
  "#": [941, 1477],
  D: [941, 1633],
};

export function linearToDb(value: number): number {
  if (value <= 1e-10) return -100;
  return 20 * Math.log10(value);
}

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export function clampSample(sample: number): number {
  if (sample > 1) return 1;
  if (sample < -1) return -1;
  return sample;
}

/**
 * Magic-byte inspection for common audio, video, and image containers.
 */
export function detectMediaSignature(bytes: Uint8Array): MediaSignatureInfo {
  const head = bytes.slice(0, 16);
  const signatureHex = Array.from(head, (b) => b.toString(16).padStart(2, "0"))
    .join(" ")
    .toUpperCase();

  const ascii = (start: number, len: number) =>
    String.fromCharCode(...bytes.slice(start, start + len));

  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WAVE") {
    return { container: "WAV (RIFF WAVE PCM)", mime: "audio/wav", signatureHex };
  }
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "AVI ") {
    return { container: "AVI Video (RIFF AVI)", mime: "video/x-msvideo", signatureHex };
  }
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") {
    return { container: "WebP Image", mime: "image/webp", signatureHex };
  }
  if (bytes.length >= 4 && ascii(0, 4) === "fLaC") {
    return { container: "FLAC Lossless Audio", mime: "audio/flac", signatureHex };
  }
  if (bytes.length >= 4 && ascii(0, 4) === "OggS") {
    return { container: "Ogg Container (Vorbis / Opus)", mime: "audio/ogg", signatureHex };
  }
  if (
    bytes.length >= 3 &&
    (ascii(0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0))
  ) {
    return { container: "MP3 Audio (MPEG Layer III)", mime: "audio/mpeg", signatureHex };
  }
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) {
    return { container: "WebM / Matroska (EBML)", mime: "video/webm", signatureHex };
  }
  if (bytes.length >= 12 && ascii(4, 4) === "ftyp") {
    const brand = ascii(8, 4).trim();
    if (brand.startsWith("M4A")) {
      return { container: `M4A Audio (ISO ftyp:${brand})`, mime: "audio/mp4", signatureHex };
    }
    if (brand === "qt") {
      return { container: "QuickTime MOV (ftyp:qt)", mime: "video/quicktime", signatureHex };
    }
    return { container: `MP4 / ISO Base Media (ftyp:${brand})`, mime: "video/mp4", signatureHex };
  }
  if (bytes.length >= 6 && (ascii(0, 6) === "GIF89a" || ascii(0, 6) === "GIF87a")) {
    return { container: `${ascii(0, 6)} Animated Image`, mime: "image/gif", signatureHex };
  }
  return {
    container: "Unknown or raw media stream",
    mime: "application/octet-stream",
    signatureHex: signatureHex || "(empty)",
  };
}

/**
 * Encodes multi-channel Float32 PCM arrays into a standard 16-bit PCM RIFF/WAVE Uint8Array.
 */
export function encodeWavBuffer(channels: Float32Array[], sampleRate: number): Uint8Array {
  if (!channels.length) {
    throw new Error("Cannot encode WAV: at least one audio channel is required.");
  }
  const numChannels = channels.length;
  const numSamples = channels[0].length;
  const bytesPerSample = 2; // 16-bit signed PCM
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numSamples * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, numChannels, true);
  view.setUint32(24, Math.round(sampleRate), true);
  view.setUint32(28, Math.round(byteRate), true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16 bits per sample
  writeString(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = clampSample(channels[ch][i] ?? 0);
      const int16 = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

/**
 * Decodes an uncompressed PCM RIFF/WAVE Uint8Array (8/16/24/32-bit PCM or 32-bit IEEE float).
 */
export function decodeWavBuffer(bytes: Uint8Array): {
  channels: Float32Array[];
  sampleRate: number;
  bitDepth: number;
} {
  if (bytes.length < 44) {
    throw new Error("Invalid WAV file: header is shorter than 44 bytes.");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (offset: number) =>
    String.fromCharCode(bytes[offset], bytes[offset + 1], bytes[offset + 2], bytes[offset + 3]);

  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") {
    throw new Error("Invalid WAV file: missing RIFF/WAVE signature.");
  }

  let audioFormat = 1;
  let numChannels = 1;
  let sampleRate = 44100;
  let bitDepth = 16;
  let dataOffset = -1;
  let dataSize = 0;

  let cursor = 12;
  while (cursor + 8 <= bytes.length) {
    const chunkId = tag(cursor);
    const chunkSize = view.getUint32(cursor + 4, true);
    if (chunkId === "fmt ") {
      audioFormat = view.getUint16(cursor + 8, true);
      numChannels = view.getUint16(cursor + 10, true);
      sampleRate = view.getUint32(cursor + 12, true);
      bitDepth = view.getUint16(cursor + 22, true);
    } else if (chunkId === "data") {
      dataOffset = cursor + 8;
      dataSize = Math.min(chunkSize, bytes.length - dataOffset);
      break;
    }
    cursor += 8 + chunkSize + (chunkSize % 2);
  }

  if (dataOffset < 0 || numChannels < 1) {
    throw new Error("Invalid WAV file: missing data chunk.");
  }
  if (audioFormat !== 1 && audioFormat !== 3) {
    throw new Error(`Unsupported WAV audio format code (${audioFormat}).`);
  }

  const bytesPerSample = bitDepth / 8;
  const frameCount = Math.floor(dataSize / (numChannels * bytesPerSample));
  const channels = Array.from({ length: numChannels }, () => new Float32Array(frameCount));

  let offset = dataOffset;
  for (let i = 0; i < frameCount; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      let val = 0;
      if (audioFormat === 3 && bitDepth === 32) {
        val = view.getFloat32(offset, true);
      } else if (bitDepth === 8) {
        val = (view.getUint8(offset) - 128) / 128;
      } else if (bitDepth === 16) {
        val = view.getInt16(offset, true) / 32768;
      } else if (bitDepth === 24) {
        let int24 = bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
        if (int24 & 0x800000) int24 |= ~0xffffff;
        val = int24 / 8388608;
      } else if (bitDepth === 32) {
        val = view.getInt32(offset, true) / 2147483648;
      }
      channels[ch][i] = clampSample(val);
      offset += bytesPerSample;
    }
  }

  return { channels, sampleRate, bitDepth };
}

/**
 * Computes detailed loudness, peak, clipping, and DC-offset statistics across channels.
 */
export function analyzeAudioChannels(channels: Float32Array[], sampleRate: number): AudioAnalysis {
  if (!channels.length || !channels[0].length) {
    return {
      durationSec: 0,
      sampleRate,
      channels: channels.length,
      totalSamples: 0,
      peakLinear: 0,
      peakDb: -100,
      rmsLinear: 0,
      rmsDb: -100,
      dynamicRangeDb: 0,
      clippedSamples: 0,
      dcOffset: 0,
    };
  }
  const len = channels[0].length;
  let peak = 0;
  let sumSq = 0;
  let sum = 0;
  let clipped = 0;
  const totalCount = len * channels.length;

  for (let ch = 0; ch < channels.length; ch++) {
    const data = channels[ch];
    for (let i = 0; i < data.length; i++) {
      const s = data[i];
      const abs = Math.abs(s);
      if (abs > peak) peak = abs;
      if (abs >= 0.999) clipped++;
      sumSq += s * s;
      sum += s;
    }
  }

  const rms = Math.sqrt(sumSq / Math.max(1, totalCount));
  const peakDb = linearToDb(peak);
  const rmsDb = linearToDb(rms);

  return {
    durationSec: len / sampleRate,
    sampleRate,
    channels: channels.length,
    totalSamples: len,
    peakLinear: peak,
    peakDb,
    rmsLinear: rms,
    rmsDb,
    dynamicRangeDb: Math.max(0, peakDb - rmsDb),
    clippedSamples: clipped,
    dcOffset: sum / Math.max(1, totalCount),
  };
}

/**
 * Downsamples a PCM channel into min/max peak buckets for crisp canvas waveform rendering.
 */
export function extractWaveformPeaks(
  channel: Float32Array,
  bucketCount: number,
): { min: number; max: number }[] {
  const count = Math.max(1, Math.floor(bucketCount));
  const peaks: { min: number; max: number }[] = [];
  if (!channel.length) {
    for (let i = 0; i < count; i++) peaks.push({ min: 0, max: 0 });
    return peaks;
  }
  const step = channel.length / count;
  for (let b = 0; b < count; b++) {
    const start = Math.floor(b * step);
    const end = Math.min(channel.length, Math.max(start + 1, Math.floor((b + 1) * step)));
    let min = 1;
    let max = -1;
    for (let i = start; i < end; i++) {
      const v = channel[i];
      if (v < min) min = v;
      if (v > max) max = v;
    }
    peaks.push({ min, max });
  }
  return peaks;
}

/**
 * Iterative in-place Cooley-Tukey Radix-2 Fast Fourier Transform.
 */
export function radix2FFT(real: Float32Array, imag: Float32Array): void {
  const n = real.length;
  if ((n & (n - 1)) !== 0 || n === 0) {
    throw new Error("FFT length must be a non-zero power of 2.");
  }

  // Bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) {
      j ^= bit;
    }
    j ^= bit;
    if (i < j) {
      const tr = real[i];
      real[i] = real[j];
      real[j] = tr;
      const ti = imag[i];
      imag[i] = imag[j];
      imag[j] = ti;
    }
  }

  // Butterfly passes
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const angle = (-2 * Math.PI) / size;
    const wStepR = Math.cos(angle);
    const wStepI = Math.sin(angle);
    for (let start = 0; start < n; start += size) {
      let wr = 1;
      let wi = 0;
      for (let k = 0; k < half; k++) {
        const even = start + k;
        const odd = even + half;
        const tr = wr * real[odd] - wi * imag[odd];
        const ti = wr * imag[odd] + wi * real[odd];
        real[odd] = real[even] - tr;
        imag[odd] = imag[even] - ti;
        real[even] += tr;
        imag[even] += ti;
        const nextWr = wr * wStepR - wi * wStepI;
        wi = wr * wStepI + wi * wStepR;
        wr = nextWr;
      }
    }
  }
}

/**
 * Computes a Hann-windowed STFT spectrogram matrix in dBFS.
 */
export function computeSpectrogram(
  channel: Float32Array,
  sampleRate: number,
  fftSize = 1024,
  maxFrames = 240,
): SpectrogramResult {
  const bins = fftSize >> 1;
  const totalSamples = channel.length;
  if (totalSamples < fftSize) {
    const padded = new Float32Array(fftSize);
    padded.set(channel);
    const real = new Float32Array(fftSize);
    const imag = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
      const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
      real[i] = padded[i] * w;
    }
    radix2FFT(real, imag);
    const mags = new Float32Array(bins);
    for (let b = 0; b < bins; b++) {
      const mag = Math.hypot(real[b], imag[b]) / (fftSize * 0.5);
      mags[b] = linearToDb(mag);
    }
    return {
      frames: 1,
      bins,
      fftSize,
      sampleRate,
      durationSec: totalSamples / sampleRate,
      magnitudesDb: [mags],
    };
  }

  const hopSize = Math.max(1, Math.floor((totalSamples - fftSize) / Math.max(1, maxFrames - 1)));
  const frameCount = Math.min(maxFrames, Math.floor((totalSamples - fftSize) / hopSize) + 1);
  const window = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    window[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const real = new Float32Array(fftSize);
  const imag = new Float32Array(fftSize);
  const magnitudesDb: Float32Array[] = [];

  for (let f = 0; f < frameCount; f++) {
    const offset = f * hopSize;
    for (let i = 0; i < fftSize; i++) {
      real[i] = channel[offset + i] * window[i];
      imag[i] = 0;
    }
    radix2FFT(real, imag);
    const mags = new Float32Array(bins);
    for (let b = 0; b < bins; b++) {
      const mag = Math.hypot(real[b], imag[b]) / (fftSize * 0.5);
      mags[b] = linearToDb(mag);
    }
    magnitudesDb.push(mags);
  }

  return {
    frames: magnitudesDb.length,
    bins,
    fftSize,
    sampleRate,
    durationSec: totalSamples / sampleRate,
    magnitudesDb,
  };
}

// ============================================================================
// DSP Processors
// ============================================================================

export function trimChannels(
  channels: Float32Array[],
  sampleRate: number,
  startSec: number,
  endSec: number,
): Float32Array[] {
  const len = channels[0]?.length ?? 0;
  const startIdx = Math.max(0, Math.min(len, Math.floor(startSec * sampleRate)));
  const endIdx = Math.max(startIdx, Math.min(len, Math.floor(endSec * sampleRate)));
  if (endIdx <= startIdx) {
    throw new Error("End time must be greater than start time.");
  }
  return channels.map((ch) => ch.slice(startIdx, endIdx));
}

export function applyGain(
  channels: Float32Array[],
  gainDb: number,
  softClip = true,
): Float32Array[] {
  const multiplier = dbToLinear(gainDb);
  return channels.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      const v = ch[i] * multiplier;
      out[i] = softClip ? Math.tanh(v) : clampSample(v);
    }
    return out;
  });
}

export function applyFade(
  channels: Float32Array[],
  sampleRate: number,
  fadeInSec: number,
  fadeOutSec: number,
  curve: FadeCurve = "equal-power",
): Float32Array[] {
  const len = channels[0]?.length ?? 0;
  const fadeInSamples = Math.min(len, Math.max(0, Math.floor(fadeInSec * sampleRate)));
  const fadeOutSamples = Math.min(len, Math.max(0, Math.floor(fadeOutSec * sampleRate)));

  const shape = (t: number) => {
    if (curve === "exponential") return t * t;
    if (curve === "equal-power") return Math.sin(t * Math.PI * 0.5);
    return t;
  };

  return channels.map((ch) => {
    const out = new Float32Array(ch);
    for (let i = 0; i < fadeInSamples; i++) {
      const t = fadeInSamples > 1 ? i / (fadeInSamples - 1) : 1;
      out[i] *= shape(t);
    }
    const outStart = len - fadeOutSamples;
    for (let i = 0; i < fadeOutSamples; i++) {
      const t = fadeOutSamples > 1 ? 1 - i / (fadeOutSamples - 1) : 0;
      out[outStart + i] *= shape(t);
    }
    return out;
  });
}

export function reverseChannels(channels: Float32Array[]): Float32Array[] {
  return channels.map((ch) => {
    const out = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      out[i] = ch[ch.length - 1 - i];
    }
    return out;
  });
}

export function normalizeChannels(
  channels: Float32Array[],
  targetDb = -1,
  mode: "peak" | "rms" = "peak",
): { channels: Float32Array[]; gainAppliedDb: number } {
  const stats = analyzeAudioChannels(channels, 44100);
  const currentLinear = mode === "peak" ? stats.peakLinear : stats.rmsLinear;
  if (currentLinear <= 1e-9) {
    return { channels: channels.map((ch) => new Float32Array(ch)), gainAppliedDb: 0 };
  }
  const targetLinear = dbToLinear(Math.min(0, targetDb));
  const ratio = targetLinear / currentLinear;
  const gainAppliedDb = linearToDb(ratio);
  const out = channels.map((ch) => {
    const arr = new Float32Array(ch.length);
    for (let i = 0; i < ch.length; i++) {
      arr[i] = clampSample(ch[i] * ratio);
    }
    return arr;
  });
  return { channels: out, gainAppliedDb };
}

/**
 * Removes silent segments below thresholdDb lasting at least minSilenceMs, preserving paddingMs.
 */
export function removeSilence(
  channels: Float32Array[],
  sampleRate: number,
  thresholdDb = -40,
  minSilenceMs = 300,
  paddingMs = 40,
): { channels: Float32Array[]; removedSeconds: number } {
  const len = channels[0]?.length ?? 0;
  if (!len) return { channels, removedSeconds: 0 };

  const threshold = dbToLinear(thresholdDb);
  const frameSize = Math.max(64, Math.floor(sampleRate * 0.02)); // 20 ms analysis windows
  const numFrames = Math.ceil(len / frameSize);
  const isSilent = new Uint8Array(numFrames);

  for (let f = 0; f < numFrames; f++) {
    const start = f * frameSize;
    const end = Math.min(len, start + frameSize);
    let sumSq = 0;
    let count = 0;
    for (let ch = 0; ch < channels.length; ch++) {
      const data = channels[ch];
      for (let i = start; i < end; i++) {
        sumSq += data[i] * data[i];
        count++;
      }
    }
    const rms = Math.sqrt(sumSq / Math.max(1, count));
    isSilent[f] = rms < threshold ? 1 : 0;
  }

  const minSilentFrames = Math.max(1, Math.floor(minSilenceMs / 20));
  const padFrames = Math.max(0, Math.floor(paddingMs / 20));
  const keepFrame = new Uint8Array(numFrames).fill(1);

  let runStart = -1;
  for (let f = 0; f <= numFrames; f++) {
    if (f < numFrames && isSilent[f] === 1) {
      if (runStart === -1) runStart = f;
    } else if (runStart !== -1) {
      const runLen = f - runStart;
      if (runLen >= minSilentFrames) {
        const cutStart = Math.min(f, runStart + padFrames);
        const cutEnd = Math.max(cutStart, f - padFrames);
        for (let k = cutStart; k < cutEnd; k++) {
          keepFrame[k] = 0;
        }
      }
      runStart = -1;
    }
  }

  let keptSamples = 0;
  for (let f = 0; f < numFrames; f++) {
    if (keepFrame[f]) {
      keptSamples += Math.min(frameSize, len - f * frameSize);
    }
  }

  if (keptSamples === 0) {
    throw new Error("All audio fell below the silence threshold. Try lowering the threshold (e.g. -50 dB).");
  }

  const out = channels.map(() => new Float32Array(keptSamples));
  const fadeLen = Math.min(64, Math.floor(sampleRate * 0.004));
  let writeIdx = 0;

  for (let f = 0; f < numFrames; f++) {
    if (!keepFrame[f]) continue;
    const start = f * frameSize;
    const count = Math.min(frameSize, len - start);
    const prevDropped = f > 0 && !keepFrame[f - 1];
    const nextDropped = f + 1 < numFrames && !keepFrame[f + 1];

    for (let ch = 0; ch < channels.length; ch++) {
      const src = channels[ch];
      const dst = out[ch];
      for (let i = 0; i < count; i++) {
        let s = src[start + i];
        if (prevDropped && i < fadeLen) s *= i / fadeLen;
        if (nextDropped && i >= count - fadeLen) s *= (count - i) / fadeLen;
        dst[writeIdx + i] = s;
      }
    }
    writeIdx += count;
  }

  return {
    channels: out,
    removedSeconds: Math.max(0, (len - keptSamples) / sampleRate),
  };
}

export function convertChannelLayout(
  channels: Float32Array[],
  mode: ChannelLayoutMode,
  sampleRate = 44100,
): Float32Array[] {
  const len = channels[0]?.length ?? 0;
  const left = channels[0] ?? new Float32Array(len);
  const right = channels[1] ?? left;

  if (mode === "mono-left") return [new Float32Array(left)];
  if (mode === "mono-right") return [new Float32Array(right)];
  if (mode === "mono-mix") {
    const mono = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      let sum = 0;
      for (let ch = 0; ch < channels.length; ch++) sum += channels[ch][i];
      mono[i] = sum / channels.length;
    }
    return [mono];
  }
  if (mode === "stereo-duplicate") {
    const base = channels.length === 1 ? left : convertChannelLayout(channels, "mono-mix", sampleRate)[0];
    return [new Float32Array(base), new Float32Array(base)];
  }
  // stereo-wide: subtle 12ms Haas delay on right channel for natural stereo expansion
  const base = channels.length === 1 ? left : convertChannelLayout(channels, "mono-mix", sampleRate)[0];
  const delaySamples = Math.floor(sampleRate * 0.012);
  const rWide = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    rWide[i] = i >= delaySamples ? base[i - delaySamples] * 0.92 : 0;
  }
  return [new Float32Array(base), rWide];
}

export function resampleChannels(
  channels: Float32Array[],
  fromRate: number,
  toRate: number,
): Float32Array[] {
  if (fromRate === toRate) return channels.map((ch) => new Float32Array(ch));
  const ratio = toRate / fromRate;
  return channels.map((ch) => {
    const outLen = Math.max(1, Math.round(ch.length * ratio));
    const out = new Float32Array(outLen);
    const invRatio = 1 / ratio;
    for (let i = 0; i < outLen; i++) {
      const pos = i * invRatio;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = ch[idx] ?? 0;
      const s1 = ch[Math.min(ch.length - 1, idx + 1)] ?? s0;
      out[i] = s0 + (s1 - s0) * frac;
    }
    return out;
  });
}

export function changeAudioSpeed(channels: Float32Array[], speedFactor: number): Float32Array[] {
  const clamped = Math.max(0.25, Math.min(4.0, speedFactor));
  if (Math.abs(clamped - 1) < 1e-4) return channels.map((ch) => new Float32Array(ch));
  return channels.map((ch) => {
    const outLen = Math.max(1, Math.round(ch.length / clamped));
    const out = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const pos = i * clamped;
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = ch[Math.min(ch.length - 1, idx)] ?? 0;
      const s1 = ch[Math.min(ch.length - 1, idx + 1)] ?? s0;
      out[i] = s0 + (s1 - s0) * frac;
    }
    return out;
  });
}

/**
 * Overlap-Add (WSOLA-style cross-correlated) time-stretching: changes tempo while preserving pitch.
 * tempoFactor > 1 speeds up (shorter output); tempoFactor < 1 slows down (longer output).
 */
export function timeStretchChannel(
  input: Float32Array,
  tempoFactor: number,
  sampleRate: number,
): Float32Array {
  const tempo = Math.max(0.5, Math.min(2.0, tempoFactor));
  if (Math.abs(tempo - 1) < 1e-3 || input.length < 2048) {
    return new Float32Array(input);
  }

  const winSize = Math.min(2048, Math.max(512, Math.floor(sampleRate * 0.04)));
  const synthHop = Math.floor(winSize / 2);
  const analysisHop = Math.max(1, Math.round(synthHop * tempo));
  const searchRadius = Math.floor(winSize / 8);

  const outLen = Math.max(winSize, Math.round(input.length / tempo));
  const out = new Float32Array(outLen);
  const norm = new Float32Array(outLen);

  // Hann window
  const hann = new Float32Array(winSize);
  for (let i = 0; i < winSize; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
  }

  let readPos = 0;
  let writePos = 0;

  while (writePos + winSize <= outLen && readPos + winSize <= input.length) {
    let bestOffset = 0;
    if (writePos > 0) {
      let bestCorr = -Infinity;
      const minDelta = Math.max(-searchRadius, -readPos);
      const maxDelta = Math.min(searchRadius, input.length - winSize - readPos);
      for (let d = minDelta; d <= maxDelta; d += 4) {
        let corr = 0;
        for (let k = 0; k < synthHop; k += 4) {
          corr += out[writePos + k] * input[readPos + d + k];
        }
        if (corr > bestCorr) {
          bestCorr = corr;
          bestOffset = d;
        }
      }
    }

    const srcStart = Math.max(0, Math.min(input.length - winSize, readPos + bestOffset));
    for (let i = 0; i < winSize; i++) {
      const w = hann[i];
      out[writePos + i] += input[srcStart + i] * w;
      norm[writePos + i] += w;
    }

    readPos += analysisHop;
    writePos += synthHop;
  }

  for (let i = 0; i < outLen; i++) {
    if (norm[i] > 1e-4) {
      out[i] = clampSample(out[i] / norm[i]);
    }
  }
  return out;
}

export function timeStretchChannels(
  channels: Float32Array[],
  tempoFactor: number,
  sampleRate: number,
): Float32Array[] {
  return channels.map((ch) => timeStretchChannel(ch, tempoFactor, sampleRate));
}

/**
 * Pitch shifts audio by semitones (-12 to +12) while keeping original duration.
 */
export function pitchShiftChannels(
  channels: Float32Array[],
  semitones: number,
  sampleRate: number,
): Float32Array[] {
  const clamped = Math.max(-12, Math.min(12, semitones));
  if (Math.abs(clamped) < 0.01) return channels.map((ch) => new Float32Array(ch));
  const pitchRatio = Math.pow(2, clamped / 12);
  // Step 1: Time-stretch by 1/pitchRatio so after resampling by pitchRatio duration matches original
  const stretched = timeStretchChannels(channels, 1 / pitchRatio, sampleRate);
  // Step 2: Resample at pitchRatio to shift pitch and restore duration
  return changeAudioSpeed(stretched, pitchRatio);
}

/**
 * Joins multiple audio clips into a single consistent channel array at targetRate.
 */
export function concatenateAudioClips(
  clips: { channels: Float32Array[]; sampleRate: number }[],
  targetRate = 44100,
  gapMs = 0,
): { channels: Float32Array[]; sampleRate: number } {
  if (!clips.length) {
    throw new Error("Add at least one audio clip to join.");
  }
  const maxCh = Math.min(2, Math.max(...clips.map((c) => c.channels.length)));
  const gapSamples = Math.max(0, Math.floor((gapMs / 1000) * targetRate));

  const normalizedClips = clips.map((clip) => {
    const resampled = resampleChannels(clip.channels, clip.sampleRate, targetRate);
    if (maxCh === 2 && resampled.length === 1) {
      return [resampled[0], new Float32Array(resampled[0])];
    }
    return resampled.slice(0, maxCh);
  });

  const totalLength =
    normalizedClips.reduce((sum, c) => sum + c[0].length, 0) +
    gapSamples * Math.max(0, normalizedClips.length - 1);

  const output = Array.from({ length: maxCh }, () => new Float32Array(totalLength));
  let offset = 0;

  normalizedClips.forEach((clip, idx) => {
    for (let ch = 0; ch < maxCh; ch++) {
      output[ch].set(clip[ch], offset);
    }
    offset += clip[0].length;
    if (idx < normalizedClips.length - 1) offset += gapSamples;
  });

  return { channels: output, sampleRate: targetRate };
}

// ============================================================================
// Pure Synthesis Generators
// ============================================================================

function oscSample(waveform: WaveformType, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (waveform) {
    case "square":
      return p < 0.5 ? 1 : -1;
    case "triangle":
      return 4 * Math.abs(p - 0.5) - 1;
    case "sawtooth":
      return 2 * p - 1;
    case "sine":
    default:
      return Math.sin(2 * Math.PI * p);
  }
}

export function generateToneBuffer(options: {
  frequency: number;
  waveform: WaveformType;
  durationSec: number;
  volume?: number;
  sampleRate?: number;
}): { channels: Float32Array[]; sampleRate: number } {
  const sampleRate = options.sampleRate ?? 44100;
  const freq = Math.max(20, Math.min(20000, options.frequency));
  const duration = Math.max(0.1, Math.min(60, options.durationSec));
  const vol = Math.max(0, Math.min(1, options.volume ?? 0.5));
  const len = Math.floor(sampleRate * duration);
  const ch = new Float32Array(len);
  const fade = Math.min(Math.floor(sampleRate * 0.01), Math.floor(len / 4));

  for (let i = 0; i < len; i++) {
    let env = 1;
    if (i < fade) env = i / fade;
    else if (i > len - fade) env = (len - i) / fade;
    ch[i] = oscSample(options.waveform, (i * freq) / sampleRate) * vol * env;
  }

  return { channels: [ch], sampleRate };
}

export function generateNoiseBuffer(options: {
  type: NoiseType;
  durationSec: number;
  volume?: number;
  sampleRate?: number;
}): { channels: Float32Array[]; sampleRate: number } {
  const sampleRate = options.sampleRate ?? 44100;
  const duration = Math.max(0.1, Math.min(60, options.durationSec));
  const vol = Math.max(0, Math.min(1, options.volume ?? 0.4));
  const len = Math.floor(sampleRate * duration);
  const ch = new Float32Array(len);

  // Deterministic LCG fallback mixed with Math.random for fast audio generation
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  let lastBrown = 0;

  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    if (options.type === "white") {
      ch[i] = white * vol;
    } else if (options.type === "pink") {
      // Paul Kellet's refined pink noise filter
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      ch[i] = clampSample(pink * vol);
    } else {
      lastBrown = (lastBrown + 0.02 * white) / 1.02;
      ch[i] = clampSample(lastBrown * 3.5 * vol);
    }
  }

  return { channels: [ch], sampleRate };
}

export function generateSweepBuffer(options: {
  startHz: number;
  endHz: number;
  durationSec: number;
  mode: "linear" | "logarithmic";
  volume?: number;
  sampleRate?: number;
}): { channels: Float32Array[]; sampleRate: number } {
  const sampleRate = options.sampleRate ?? 44100;
  const f0 = Math.max(20, Math.min(20000, options.startHz));
  const f1 = Math.max(20, Math.min(20000, options.endHz));
  const duration = Math.max(0.2, Math.min(60, options.durationSec));
  const vol = Math.max(0, Math.min(1, options.volume ?? 0.5));
  const len = Math.floor(sampleRate * duration);
  const ch = new Float32Array(len);
  const fade = Math.min(Math.floor(sampleRate * 0.01), Math.floor(len / 8));

  for (let i = 0; i < len; i++) {
    const t = i / sampleRate;
    let phaseRad: number;
    if (options.mode === "logarithmic" && Math.abs(f1 - f0) > 0.1) {
      const k = Math.pow(f1 / f0, 1 / duration);
      phaseRad = (2 * Math.PI * f0 * (Math.pow(k, t) - 1)) / Math.log(k);
    } else {
      const rate = (f1 - f0) / duration;
      phaseRad = 2 * Math.PI * (f0 * t + 0.5 * rate * t * t);
    }
    let env = 1;
    if (i < fade) env = i / fade;
    else if (i > len - fade) env = (len - i) / fade;
    ch[i] = Math.sin(phaseRad) * vol * env;
  }

  return { channels: [ch], sampleRate };
}

export function generateBinauralBuffer(options: {
  carrierHz: number;
  beatHz: number;
  durationSec: number;
  volume?: number;
  sampleRate?: number;
}): { channels: Float32Array[]; sampleRate: number } {
  const sampleRate = options.sampleRate ?? 44100;
  const carrier = Math.max(50, Math.min(1000, options.carrierHz));
  const beat = Math.max(0.5, Math.min(60, options.beatHz));
  const duration = Math.max(0.5, Math.min(120, options.durationSec));
  const vol = Math.max(0, Math.min(1, options.volume ?? 0.4));
  const len = Math.floor(sampleRate * duration);
  const left = new Float32Array(len);
  const right = new Float32Array(len);
  const fade = Math.min(Math.floor(sampleRate * 0.05), Math.floor(len / 4));

  const leftFreq = carrier;
  const rightFreq = carrier + beat;

  for (let i = 0; i < len; i++) {
    let env = 1;
    if (i < fade) env = i / fade;
    else if (i > len - fade) env = (len - i) / fade;
    const t = i / sampleRate;
    left[i] = Math.sin(2 * Math.PI * leftFreq * t) * vol * env;
    right[i] = Math.sin(2 * Math.PI * rightFreq * t) * vol * env;
  }

  return { channels: [left, right], sampleRate };
}

export function generateDtmfSequence(
  sequence: string,
  toneMs = 160,
  gapMs = 80,
  sampleRate = 44100,
): { channels: Float32Array[]; sampleRate: number; validKeys: string[] } {
  const validKeys = sequence
    .toUpperCase()
    .split("")
    .filter((ch) => ch in DTMF_FREQS);

  if (!validKeys.length) {
    throw new Error("Enter at least one valid DTMF key (0–9, *, #, A–D).");
  }

  const toneSamples = Math.max(200, Math.floor((toneMs / 1000) * sampleRate));
  const gapSamples = Math.max(100, Math.floor((gapMs / 1000) * sampleRate));
  const totalSamples = validKeys.length * toneSamples + (validKeys.length - 1) * gapSamples;
  const out = new Float32Array(totalSamples);
  const fade = Math.min(120, Math.floor(toneSamples / 6));

  let offset = 0;
  for (let k = 0; k < validKeys.length; k++) {
    const [f1, f2] = DTMF_FREQS[validKeys[k]];
    for (let i = 0; i < toneSamples; i++) {
      let env = 1;
      if (i < fade) env = i / fade;
      else if (i > toneSamples - fade) env = (toneSamples - i) / fade;
      const t = i / sampleRate;
      out[offset + i] = 0.35 * (Math.sin(2 * Math.PI * f1 * t) + Math.sin(2 * Math.PI * f2 * t)) * env;
    }
    offset += toneSamples + gapSamples;
  }

  return { channels: [out], sampleRate, validKeys };
}

export function generateMetronomeClickTrack(
  bpm: number,
  beatsPerBar = 4,
  bars = 4,
  sampleRate = 44100,
): { channels: Float32Array[]; sampleRate: number } {
  const safeBpm = Math.max(30, Math.min(240, bpm));
  const totalBeats = Math.max(1, Math.min(64, beatsPerBar * bars));
  const beatSamples = Math.floor((60 / safeBpm) * sampleRate);
  const totalSamples = totalBeats * beatSamples;
  const out = new Float32Array(totalSamples);
  const clickLen = Math.floor(sampleRate * 0.035);

  for (let b = 0; b < totalBeats; b++) {
    const start = b * beatSamples;
    const isAccent = b % beatsPerBar === 0;
    const freq = isAccent ? 1200 : 800;
    const amp = isAccent ? 0.75 : 0.48;
    for (let i = 0; i < clickLen && start + i < totalSamples; i++) {
      const t = i / sampleRate;
      const decay = Math.exp(-t * 95);
      out[start + i] = Math.sin(2 * Math.PI * freq * t) * amp * decay;
    }
  }

  return { channels: [out], sampleRate };
}

/**
 * Generates a realistic 3.2-second stereo demo WAV (arpeggio + brief pause)
 * for instant local testing of all audio DSP tools without requiring an external file.
 */
export function generateDemoSampleWav(sampleRate = 22050): Uint8Array {
  const durationSec = 3.2;
  const len = Math.floor(sampleRate * durationSec);
  const left = new Float32Array(len);
  const right = new Float32Array(len);
  const notes = [
    { start: 0.05, end: 0.75, freq: 261.63 }, // C4
    { start: 0.80, end: 1.40, freq: 329.63 }, // E4
    // Intentional 0.5s silence from 1.40s to 1.90s so Remove Silence has real silence to cut
    { start: 1.90, end: 2.50, freq: 392.00 }, // G4
    { start: 2.55, end: 3.15, freq: 523.25 }, // C5
  ];

  for (const note of notes) {
    const sIdx = Math.floor(note.start * sampleRate);
    const eIdx = Math.min(len, Math.floor(note.end * sampleRate));
    const nLen = Math.max(1, eIdx - sIdx);
    for (let i = sIdx; i < eIdx; i++) {
      const local = (i - sIdx) / nLen;
      const env = Math.min(1, local * 12) * Math.exp(-local * 2.2);
      const t = i / sampleRate;
      const fundamental = Math.sin(2 * Math.PI * note.freq * t);
      const harmonic = 0.25 * Math.sin(2 * Math.PI * note.freq * 2 * t);
      left[i] += (fundamental + harmonic) * 0.45 * env;
      right[i] += (Math.sin(2 * Math.PI * (note.freq * 1.003) * t) + harmonic) * 0.42 * env;
    }
  }

  return encodeWavBuffer([left, right], sampleRate);
}
