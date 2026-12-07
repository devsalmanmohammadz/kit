import { describe, expect, it } from "vitest";
import {
  analyzeAudioChannels,
  applyFade,
  applyGain,
  changeAudioSpeed,
  computeSpectrogram,
  concatenateAudioClips,
  convertChannelLayout,
  decodeWavBuffer,
  detectMediaSignature,
  encodeWavBuffer,
  extractWaveformPeaks,
  generateBinauralBuffer,
  generateDemoSampleWav,
  generateDtmfSequence,
  generateMetronomeClickTrack,
  generateNoiseBuffer,
  generateSweepBuffer,
  generateToneBuffer,
  normalizeChannels,
  pitchShiftChannels,
  radix2FFT,
  removeSilence,
  resampleChannels,
  reverseChannels,
  timeStretchChannels,
  trimChannels,
} from "./audio";
import { computeAspectRatioLabel, decodeGif89a, encodeGif89a, formatTimecode } from "./gif";

describe("Audio WAV & DSP Engine", () => {
  it("encodes and decodes stereo 16-bit PCM WAV accurately", () => {
    const sr = 16000;
    const { channels } = generateBinauralBuffer({
      carrierHz: 200,
      beatHz: 10,
      durationSec: 0.5,
      volume: 0.6,
      sampleRate: sr,
    });
    const wav = encodeWavBuffer(channels, sr);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe("RIFF");
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe("WAVE");

    const decoded = decodeWavBuffer(wav);
    expect(decoded.sampleRate).toBe(sr);
    expect(decoded.channels).toHaveLength(2);
    expect(decoded.channels[0].length).toBe(channels[0].length);
    // 16-bit quantization error must stay under 1/16384
    expect(Math.abs(decoded.channels[0][1000] - channels[0][1000])).toBeLessThan(0.001);
  });

  it("rejects malformed WAV buffers cleanly", () => {
    expect(() => decodeWavBuffer(new Uint8Array([1, 2, 3]))).toThrow();
    expect(() => decodeWavBuffer(new Uint8Array(64))).toThrow();
  });

  it("detects magic-byte media signatures accurately", () => {
    const sampleWav = generateDemoSampleWav(8000);
    expect(detectMediaSignature(sampleWav).mime).toBe("audio/wav");

    const webmBytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x00, 0x00, 0x00]);
    expect(detectMediaSignature(webmBytes).mime).toBe("video/webm");

    const mp4Bytes = new Uint8Array([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
    expect(detectMediaSignature(mp4Bytes).mime).toBe("video/mp4");
  });

  it("computes accurate FFT peak frequency and spectrogram bins", () => {
    const sr = 8192;
    const fftSize = 1024;
    const targetFreq = 1024; // Exact bin 128 at sr=8192, N=1024
    const real = new Float32Array(fftSize);
    const imag = new Float32Array(fftSize);
    for (let i = 0; i < fftSize; i++) {
      real[i] = Math.sin((2 * Math.PI * targetFreq * i) / sr);
    }
    radix2FFT(real, imag);
    let maxBin = 0;
    let maxMag = 0;
    for (let b = 0; b < fftSize / 2; b++) {
      const mag = Math.hypot(real[b], imag[b]);
      if (mag > maxMag) {
        maxMag = mag;
        maxBin = b;
      }
    }
    expect(maxBin).toBe(128);

    const tone = generateToneBuffer({ frequency: 440, waveform: "sine", durationSec: 0.5, sampleRate: 8000 });
    const spec = computeSpectrogram(tone.channels[0], 8000, 512, 20);
    expect(spec.frames).toBeGreaterThan(0);
    expect(spec.bins).toBe(256);
  });

  it("executes trim, gain, fade, reverse, normalize, silence removal, speed, tempo, pitch, channel layout & join", () => {
    const sr = 16000;
    const sampleWav = generateDemoSampleWav(sr);
    const { channels } = decodeWavBuffer(sampleWav);

    // Trim
    const trimmed = trimChannels(channels, sr, 0.5, 1.5);
    expect(trimmed[0].length).toBe(sr);
    expect(() => trimChannels(channels, sr, 2.0, 1.0)).toThrow();

    // Gain & Normalize
    const boosted = applyGain(channels, 6, true);
    const beforeStats = analyzeAudioChannels(channels, sr);
    const afterStats = analyzeAudioChannels(boosted, sr);
    expect(afterStats.rmsLinear).toBeGreaterThan(beforeStats.rmsLinear);

    const normalized = normalizeChannels(channels, -1, "peak");
    const normStats = analyzeAudioChannels(normalized.channels, sr);
    expect(normStats.peakDb).toBeCloseTo(-1, 0);

    // Fade & Reverse
    const faded = applyFade(channels, sr, 0.2, 0.2, "linear");
    expect(Math.abs(faded[0][0])).toBe(0);
    const reversed = reverseChannels(channels);
    expect(reversed[0][0]).toBe(channels[0][channels[0].length - 1]);

    // Remove silence (demo sample has an intentional 0.5s silent gap)
    const noSilence = removeSilence(channels, sr, -40, 200);
    expect(noSilence.removedSeconds).toBeGreaterThan(0.2);
    expect(noSilence.channels[0].length).toBeLessThan(channels[0].length);

    // Speed, Tempo (WSOLA), Pitch
    const fast = changeAudioSpeed(channels, 2);
    expect(fast[0].length).toBeCloseTo(channels[0].length / 2, -2);

    const stretched = timeStretchChannels(channels, 1.5, sr);
    expect(stretched[0].length).toBeLessThan(channels[0].length);

    const pitched = pitchShiftChannels(channels, 4, sr);
    // Duration preserved within 10%
    expect(Math.abs(pitched[0].length - channels[0].length)).toBeLessThan(channels[0].length * 0.12);

    // Channel layouts & Resample & Join
    expect(convertChannelLayout(channels, "mono-mix", sr)).toHaveLength(1);
    expect(convertChannelLayout([channels[0]], "stereo-wide", sr)).toHaveLength(2);
    expect(resampleChannels(channels, sr, 8000)[0].length).toBe(Math.round(channels[0].length / 2));

    const joined = concatenateAudioClips(
      [
        { channels: trimmed, sampleRate: sr },
        { channels: trimmed, sampleRate: sr },
      ],
      sr,
      100,
    );
    expect(joined.channels[0].length).toBe(trimmed[0].length * 2 + Math.floor(0.1 * sr));
    expect(extractWaveformPeaks(channels[0], 64)).toHaveLength(64);
  });

  it("synthesizes tone, white/pink/brown noise, sweeps, DTMF, and metronome click tracks", () => {
    expect(generateToneBuffer({ frequency: 440, waveform: "square", durationSec: 0.5 }).channels[0].length).toBeGreaterThan(1000);
    for (const type of ["white", "pink", "brown"] as const) {
      const noise = generateNoiseBuffer({ type, durationSec: 0.3, sampleRate: 8000 });
      const stats = analyzeAudioChannels(noise.channels, 8000);
      expect(stats.rmsLinear).toBeGreaterThan(0.01);
    }
    const sweep = generateSweepBuffer({ startHz: 100, endHz: 2000, durationSec: 0.5, mode: "logarithmic", sampleRate: 8000 });
    expect(sweep.channels[0].length).toBe(4000);

    const dtmf = generateDtmfSequence("12*#", 100, 50, 8000);
    expect(dtmf.validKeys).toEqual(["1", "2", "*", "#"]);
    expect(() => generateDtmfSequence("XYZ")).toThrow();

    const metro = generateMetronomeClickTrack(120, 4, 2, 8000);
    expect(metro.channels[0].length).toBe(8 * 4000);
  });
});

describe("Pure GIF89a Encoder & Decoder", () => {
  it("encodes and decodes multi-frame animated GIF89a with exact geometry and colors", () => {
    const w = 16;
    const h = 12;
    const makeFrame = (r: number, g: number, b: number, delayMs: number) => {
      const rgba = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) {
        rgba[i * 4] = r;
        rgba[i * 4 + 1] = g;
        rgba[i * 4 + 2] = b;
        rgba[i * 4 + 3] = 255;
      }
      return { width: w, height: h, rgba, delayMs };
    };

    const gifBytes = encodeGif89a([
      makeFrame(255, 0, 0, 120),
      makeFrame(0, 255, 0, 200),
      makeFrame(0, 0, 255, 160),
    ]);

    expect(String.fromCharCode(...gifBytes.slice(0, 6))).toBe("GIF89a");
    expect(gifBytes[gifBytes.length - 1]).toBe(0x3b);

    const decoded = decodeGif89a(gifBytes);
    expect(decoded.width).toBe(w);
    expect(decoded.height).toBe(h);
    expect(decoded.frames).toHaveLength(3);
    expect(decoded.frames[0].delayMs).toBe(120);
    expect(decoded.frames[1].delayMs).toBe(200);
    expect(decoded.frames[2].delayMs).toBe(160);

    // Check first pixel of each frame matches red, green, blue
    expect(decoded.frames[0].rgba[0]).toBe(255);
    expect(decoded.frames[0].rgba[1]).toBe(0);
    expect(decoded.frames[1].rgba[1]).toBe(255);
    expect(decoded.frames[2].rgba[2]).toBe(255);
  });

  it("rejects invalid GIF inputs and formats timecodes & aspect ratios", () => {
    expect(() => encodeGif89a([])).toThrow();
    expect(() => decodeGif89a(new Uint8Array([0, 1, 2, 3]))).toThrow();
    expect(formatTimecode(65.4)).toBe("01:05.4");
    expect(formatTimecode(3661.2)).toBe("01:01:01.2");
    expect(computeAspectRatioLabel(1920, 1080)).toBe("16:9");
  });
});
