"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  LoaderCircle,
  Music,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import type { Tool } from "@/lib/tools";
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
  generateDemoSampleWav,
  normalizeChannels,
  pitchShiftChannels,
  removeSilence,
  resampleChannels,
  reverseChannels,
  timeStretchChannels,
  trimChannels,
  type AudioAnalysis,
  type ChannelLayoutMode,
  type FadeCurve,
  type MediaSignatureInfo,
} from "@/lib/engines/audio";
import { formatTimecode } from "@/lib/engines/gif";

interface DecodedClip {
  id: string;
  name: string;
  byteSize: number;
  mime: string;
  channels: Float32Array[];
  sampleRate: number;
  analysis: AudioAnalysis;
  signature: MediaSignatureInfo;
  previewUrl: string;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
}

async function decodeAnyAudioFile(file: File): Promise<{ channels: Float32Array[]; sampleRate: number }> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // Fast native WAV decode path (works reliably even when AudioContext is restricted)
  if (
    bytes.length >= 44 &&
    String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) === "RIFF" &&
    String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]) === "WAVE"
  ) {
    try {
      const decoded = decodeWavBuffer(bytes);
      return { channels: decoded.channels, sampleRate: decoded.sampleRate };
    } catch {
      // Fall through to Web Audio decoder for compressed WAV codecs
    }
  }

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuf = await ctx.decodeAudioData(buffer.slice(0));
    const channels: Float32Array[] = [];
    for (let ch = 0; ch < audioBuf.numberOfChannels; ch++) {
      channels.push(new Float32Array(audioBuf.getChannelData(ch)));
    }
    return { channels, sampleRate: audioBuf.sampleRate };
  } finally {
    await ctx.close().catch(() => {});
  }
}

function infernoColor(norm: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, norm));
  if (t < 0.25) {
    const u = t / 0.25;
    return [Math.round(u * 87), Math.round(u * 16), Math.round(u * 110)];
  }
  if (t < 0.5) {
    const u = (t - 0.25) / 0.25;
    return [Math.round(87 + u * 101), Math.round(16 + u * 39), Math.round(110 - u * 26)];
  }
  if (t < 0.75) {
    const u = (t - 0.5) / 0.25;
    return [Math.round(188 + u * 61), Math.round(55 + u * 87), Math.round(84 - u * 75)];
  }
  const u = (t - 0.75) / 0.25;
  return [Math.round(249 + u * 3), Math.round(142 + u * 113), Math.round(9 + u * 155)];
}

export default function MediaAudioWorkbench({ tool }: { tool: Tool }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [clips, setClips] = useState<DecodedClip[]>([]);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Output state
  const [resultUrl, setResultUrl] = useState("");
  const [resultName, setResultName] = useState("");
  const [resultBytes, setResultBytes] = useState(0);
  const [resultSummary, setResultSummary] = useState("");

  // Tool parameters
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(2);
  const [gainDb, setGainDb] = useState(6);
  const [softClip, setSoftClip] = useState(true);
  const [fadeInSec, setFadeInSec] = useState(0.5);
  const [fadeOutSec, setFadeOutSec] = useState(0.8);
  const [fadeCurve, setFadeCurve] = useState<FadeCurve>("equal-power");
  const [speedFactor, setSpeedFactor] = useState(1.25);
  const [tempoFactor, setTempoFactor] = useState(1.2);
  const [semitones, setSemitones] = useState(2);
  const [normTargetDb, setNormTargetDb] = useState(-1);
  const [normMode, setNormMode] = useState<"peak" | "rms">("peak");
  const [silenceThreshDb, setSilenceThreshDb] = useState(-36);
  const [minSilenceMs, setMinSilenceMs] = useState(250);
  const [channelMode, setChannelMode] = useState<ChannelLayoutMode>("mono-mix");
  const [targetRate, setTargetRate] = useState(44100);
  const [targetChannels, setTargetChannels] = useState<"keep" | "mono" | "stereo">("keep");
  const [joinGapMs, setJoinGapMs] = useState(150);
  const [waveColor, setWaveColor] = useState("#2563eb");
  const [waveBg, setWaveBg] = useState("#09090b");
  const [fftSize, setFftSize] = useState(1024);

  const primaryClip = clips[0] ?? null;
  const isJoiner = tool.slug === "audio-joiner";
  const isExtractFromVideo = tool.slug === "extract-audio";
  const isInspector = tool.slug === "audio-inspector";
  const isWaveform = tool.slug === "audio-waveform";
  const isSpectrogram = tool.slug === "audio-spectrogram";

  useEffect(() => {
    return () => {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [resultUrl]);

  // Render waveform or spectrogram canvas whenever clip or styling changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !primaryClip) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    if (isSpectrogram) {
      const mono = primaryClip.channels[0];
      const spec = computeSpectrogram(mono, primaryClip.sampleRate, fftSize, Math.min(360, width));
      const imgData = ctx.createImageData(width, height);
      for (let x = 0; x < width; x++) {
        const fIdx = Math.min(spec.frames - 1, Math.floor((x / width) * spec.frames));
        const frame = spec.magnitudesDb[fIdx];
        for (let y = 0; y < height; y++) {
          const bin = Math.min(spec.bins - 1, Math.floor(((height - 1 - y) / height) * spec.bins));
          const db = frame[bin];
          const norm = (db + 90) / 90; // -90 dB..0 dB
          const [r, g, b] = infernoColor(norm);
          const off = (y * width + x) * 4;
          imgData.data[off] = r;
          imgData.data[off + 1] = g;
          imgData.data[off + 2] = b;
          imgData.data[off + 3] = 255;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      return;
    }

    // Waveform preview (used by audio-waveform, audio-trimmer, and all DSP tools)
    ctx.fillStyle = waveBg;
    ctx.fillRect(0, 0, width, height);

    const peaks = extractWaveformPeaks(primaryClip.channels[0], Math.floor(width / 2));
    const midY = height / 2;

    // Highlight selected trim region if audio-trimmer
    if (tool.slug === "audio-trimmer" && primaryClip.analysis.durationSec > 0) {
      const x1 = (trimStart / primaryClip.analysis.durationSec) * width;
      const x2 = (trimEnd / primaryClip.analysis.durationSec) * width;
      ctx.fillStyle = "rgba(37, 99, 235, 0.25)";
      ctx.fillRect(x1, 0, Math.max(2, x2 - x1), height);
    }

    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(width, midY);
    ctx.stroke();

    ctx.fillStyle = waveColor;
    const barW = width / peaks.length;
    for (let i = 0; i < peaks.length; i++) {
      const { min, max } = peaks[i];
      const top = midY - max * (height * 0.44);
      const bottom = midY - min * (height * 0.44);
      ctx.fillRect(i * barW, top, Math.max(1, barW - 0.5), Math.max(1, bottom - top));
    }
  }, [primaryClip, isSpectrogram, waveBg, waveColor, fftSize, tool.slug, trimStart, trimEnd]);

  const clearResult = () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
    setResultUrl("");
    setResultName("");
    setResultBytes(0);
    setResultSummary("");
  };

  const reset = () => {
    clips.forEach((c) => URL.revokeObjectURL(c.previewUrl));
    setClips([]);
    clearResult();
    setError("");
  };

  const loadFiles = async (fileList: File[] | FileList | null) => {
    if (!fileList || !fileList.length) return;
    const picked = Array.from(fileList);
    setError("");
    clearResult();
    setLoading(true);
    try {
      const decodedClips: DecodedClip[] = [];
      for (const file of picked) {
        const headerBuf = await file.slice(0, 32).arrayBuffer();
        const sig = detectMediaSignature(new Uint8Array(headerBuf));
        const { channels, sampleRate } = await decodeAnyAudioFile(file);
        const analysis = analyzeAudioChannels(channels, sampleRate);
        decodedClips.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          byteSize: file.size,
          mime: file.type || sig.mime,
          channels,
          sampleRate,
          analysis,
          signature: sig,
          previewUrl: URL.createObjectURL(file),
        });
      }

      if (isJoiner) {
        setClips((prev) => [...prev, ...decodedClips]);
      } else {
        clips.forEach((c) => URL.revokeObjectURL(c.previewUrl));
        setClips([decodedClips[0]]);
        const dur = decodedClips[0].analysis.durationSec;
        setTrimStart(0);
        setTrimEnd(Number(dur.toFixed(2)));
        setTargetRate(decodedClips[0].sampleRate);
      }
    } catch {
      setError(
        isExtractFromVideo
          ? "Could not decode an audio track from this file. Ensure the video has an audio stream in a browser-supported codec (MP4/WebM/MOV)."
          : "Could not decode this audio file. Upload a valid WAV, MP3, OGG, FLAC, M4A, or WebM audio file.",
      );
    } finally {
      setLoading(false);
    }
  };

  const loadSampleAudio = async () => {
    const wavBytes = generateDemoSampleWav(22050);
    const file = new File([wavBytes.buffer as ArrayBuffer], "allkit-sample-arpeggio.wav", {
      type: "audio/wav",
    });
    await loadFiles([file]);
  };

  const runDspProcessing = async () => {
    if (!primaryClip) {
      setError("Load an audio file first.");
      return;
    }
    setProcessing(true);
    setError("");
    clearResult();
    try {
      let outChannels = primaryClip.channels;
      let outRate = primaryClip.sampleRate;
      let summary = "";
      const baseName = primaryClip.name.replace(/\.[^.]+$/, "");

      switch (tool.slug) {
        case "audio-trimmer": {
          outChannels = trimChannels(primaryClip.channels, outRate, trimStart, trimEnd);
          summary = `Trimmed from ${formatTimecode(trimStart)} to ${formatTimecode(trimEnd)} (${(outChannels[0].length / outRate).toFixed(2)}s).`;
          break;
        }
        case "audio-volume": {
          outChannels = applyGain(primaryClip.channels, gainDb, softClip);
          const after = analyzeAudioChannels(outChannels, outRate);
          summary = `Applied ${gainDb >= 0 ? "+" : ""}${gainDb} dB gain. New peak: ${after.peakDb.toFixed(1)} dBFS.`;
          break;
        }
        case "audio-fade": {
          outChannels = applyFade(primaryClip.channels, outRate, fadeInSec, fadeOutSec, fadeCurve);
          summary = `Applied ${fadeInSec}s fade-in and ${fadeOutSec}s fade-out (${fadeCurve}).`;
          break;
        }
        case "audio-speed": {
          outChannels = changeAudioSpeed(primaryClip.channels, speedFactor);
          summary = `Speed adjusted to ${speedFactor.toFixed(2)}× (${(outChannels[0].length / outRate).toFixed(2)}s).`;
          break;
        }
        case "audio-tempo": {
          outChannels = timeStretchChannels(primaryClip.channels, tempoFactor, outRate);
          summary = `Tempo scaled to ${tempoFactor.toFixed(2)}× while preserving pitch (${(outChannels[0].length / outRate).toFixed(2)}s).`;
          break;
        }
        case "audio-pitch": {
          outChannels = pitchShiftChannels(primaryClip.channels, semitones, outRate);
          summary = `Pitch shifted by ${semitones > 0 ? "+" : ""}${semitones} semitones while maintaining duration.`;
          break;
        }
        case "reverse-audio": {
          outChannels = reverseChannels(primaryClip.channels);
          summary = `Reversed ${primaryClip.analysis.durationSec.toFixed(2)}s across ${outChannels.length} channel(s).`;
          break;
        }
        case "normalize-audio": {
          const res = normalizeChannels(primaryClip.channels, normTargetDb, normMode);
          outChannels = res.channels;
          summary = `Normalized (${normMode.toUpperCase()}) to ${normTargetDb} dBFS (gain applied: ${res.gainAppliedDb >= 0 ? "+" : ""}${res.gainAppliedDb.toFixed(2)} dB).`;
          break;
        }
        case "remove-silence": {
          const res = removeSilence(primaryClip.channels, outRate, silenceThreshDb, minSilenceMs);
          outChannels = res.channels;
          summary = `Removed ${res.removedSeconds.toFixed(2)}s of silence below ${silenceThreshDb} dBFS. New length: ${(outChannels[0].length / outRate).toFixed(2)}s.`;
          break;
        }
        case "stereo-to-mono": {
          outChannels = convertChannelLayout(primaryClip.channels, channelMode, outRate);
          summary = `Converted layout (${channelMode}) → ${outChannels.length === 1 ? "Mono (1 ch)" : "Stereo (2 ch)"}.`;
          break;
        }
        case "audio-converter": {
          let chs = primaryClip.channels;
          if (targetChannels === "mono") chs = convertChannelLayout(chs, "mono-mix", outRate);
          if (targetChannels === "stereo" && chs.length === 1) chs = convertChannelLayout(chs, "stereo-duplicate", outRate);
          outChannels = resampleChannels(chs, outRate, targetRate);
          outRate = targetRate;
          summary = `Converted to 16-bit PCM WAV (${outRate.toLocaleString()} Hz, ${outChannels.length === 1 ? "Mono" : "Stereo"}).`;
          break;
        }
        case "audio-joiner": {
          const joined = concatenateAudioClips(
            clips.map((c) => ({ channels: c.channels, sampleRate: c.sampleRate })),
            targetRate,
            joinGapMs,
          );
          outChannels = joined.channels;
          outRate = joined.sampleRate;
          summary = `Joined ${clips.length} audio clips (${(outChannels[0].length / outRate).toFixed(2)}s total, ${joinGapMs}ms gap).`;
          break;
        }
        case "extract-audio": {
          summary = `Extracted ${primaryClip.analysis.durationSec.toFixed(2)}s audio track (${outRate.toLocaleString()} Hz, ${outChannels.length} ch) as WAV.`;
          break;
        }
        default:
          break;
      }

      const wavBytes = encodeWavBuffer(outChannels, outRate);
      const blob = new Blob([wavBytes.buffer as ArrayBuffer], { type: "audio/wav" });
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      setResultBytes(wavBytes.byteLength);
      setResultName(`${baseName}-${tool.slug}.wav`);
      setResultSummary(summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Audio processing failed.");
    } finally {
      setProcessing(false);
    }
  };

  const downloadCanvasPng = () => {
    const canvas = canvasRef.current;
    if (!canvas || !primaryClip) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${primaryClip.name.replace(/\.[^.]+$/, "")}-${tool.slug}.png`;
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");
  };

  const copyMetadataJson = async () => {
    if (!primaryClip) return;
    const payload = {
      filename: primaryClip.name,
      bytes: primaryClip.byteSize,
      container: primaryClip.signature.container,
      mime: primaryClip.mime,
      ...primaryClip.analysis,
    };
    await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const moveClip = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= clips.length) return;
    const copy = [...clips];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setClips(copy);
  };

  const removeClip = (id: string) => {
    setClips((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((c) => c.id !== id);
    });
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {isExtractFromVideo ? "Select a video file" : isJoiner ? "Select audio clips to join" : "Select an audio file"}
        </span>
        <div className="flex items-center gap-2">
          {!isExtractFromVideo && (
            <button
              type="button"
              onClick={loadSampleAudio}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Sparkles size={13} /> Load sample audio
            </button>
          )}
          <button
            type="button"
            onClick={reset}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <RotateCcw size={13} /> Reset
          </button>
        </div>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={isExtractFromVideo ? "video/*,audio/*" : "audio/*,.wav,.mp3,.ogg,.flac,.m4a,.webm"}
        multiple={isJoiner}
        onChange={(e) => loadFiles(e.target.files)}
        className="hidden"
      />

      <div
        onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); loadFiles(e.dataTransfer.files); }}
      >
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={`flex h-32 w-full flex-col items-center justify-center rounded-xl border border-dashed transition ${
            dragging
              ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300"
              : "border-zinc-300 bg-zinc-50 text-zinc-600 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600"
          }`}
        >
          {loading ? <LoaderCircle className="animate-spin" size={22} /> : clips.length ? <Music size={22} /> : <Upload size={22} />}
          <span className="mt-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {clips.length
              ? isJoiner
                ? `${clips.length} clip${clips.length > 1 ? "s" : ""} loaded — click or drop to add more`
                : `${primaryClip.name} (${formatBytes(primaryClip.byteSize)})`
              : isExtractFromVideo
                ? "Drop a video file here or click to browse"
                : "Drop audio files here or click to browse"}
          </span>
          <span className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Decoded & processed locally via Web Audio PCM DSP
          </span>
        </button>
      </div>

      {error && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {primaryClip && (
        <div className="mt-6 space-y-5">
          {/* Canvas Waveform / Spectrogram */}
          <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
            <canvas
              ref={canvasRef}
              width={880}
              height={isSpectrogram ? 260 : 140}
              data-testid="audio-canvas"
              className="block w-full"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <div className="flex flex-wrap gap-4 font-mono tabular-nums text-zinc-700 dark:text-zinc-300">
              <span>Duration: <strong>{formatTimecode(primaryClip.analysis.durationSec)}</strong></span>
              <span>Rate: <strong>{primaryClip.sampleRate.toLocaleString()} Hz</strong></span>
              <span>Channels: <strong>{primaryClip.channels.length === 1 ? "Mono" : `${primaryClip.channels.length} ch`}</strong></span>
              <span>Peak: <strong>{primaryClip.analysis.peakDb.toFixed(1)} dBFS</strong></span>
              <span>RMS: <strong>{primaryClip.analysis.rmsDb.toFixed(1)} dBFS</strong></span>
            </div>
            <audio controls src={primaryClip.previewUrl} className="h-8 max-w-full" />
          </div>

          {/* Inspector Details */}
          {isInspector && (
            <div className="space-y-4">
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { label: "Container signature", value: primaryClip.signature.container },
                  { label: "Declared MIME", value: primaryClip.mime },
                  { label: "Duration", value: `${primaryClip.analysis.durationSec.toFixed(3)} sec` },
                  { label: "Sample rate", value: `${primaryClip.sampleRate.toLocaleString()} Hz` },
                  { label: "Total PCM frames", value: primaryClip.analysis.totalSamples.toLocaleString() },
                  { label: "Estimated bitrate", value: `${Math.round((primaryClip.byteSize * 8) / Math.max(0.01, primaryClip.analysis.durationSec) / 1000)} kbps` },
                  { label: "Peak level", value: `${primaryClip.analysis.peakDb.toFixed(2)} dBFS` },
                  { label: "RMS loudness", value: `${primaryClip.analysis.rmsDb.toFixed(2)} dBFS` },
                  { label: "Dynamic range (crest)", value: `${primaryClip.analysis.dynamicRangeDb.toFixed(2)} dB` },
                  { label: "Clipped samples", value: `${primaryClip.analysis.clippedSamples}` },
                  { label: "DC offset", value: primaryClip.analysis.dcOffset.toFixed(5) },
                  { label: "Magic bytes", value: primaryClip.signature.signatureHex },
                ].map((row) => (
                  <div key={row.label} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                    <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{row.label}</dt>
                    <dd className="mt-1 break-all font-mono text-xs text-zinc-900 dark:text-zinc-100">{row.value}</dd>
                  </div>
                ))}
              </dl>
              <button
                type="button"
                onClick={copyMetadataJson}
                className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? "Copied JSON" : "Copy inspection JSON"}
              </button>
            </div>
          )}

          {/* Waveform / Spectrogram Controls */}
          {isWaveform && (
            <div className="flex flex-wrap items-end gap-4">
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Wave color
                <input type="color" value={waveColor} onChange={(e) => setWaveColor(e.target.value)} className="mt-1 block h-10 w-16 cursor-pointer rounded border border-zinc-200 dark:border-zinc-700" />
              </label>
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Background
                <input type="color" value={waveBg} onChange={(e) => setWaveBg(e.target.value)} className="mt-1 block h-10 w-16 cursor-pointer rounded border border-zinc-200 dark:border-zinc-700" />
              </label>
              <button
                type="button"
                onClick={downloadCanvasPng}
                className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
              >
                <Download size={14} /> Download Waveform PNG
              </button>
            </div>
          )}

          {isSpectrogram && (
            <div className="flex flex-wrap items-end gap-4">
              <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                FFT window size
                <select
                  value={fftSize}
                  onChange={(e) => setFftSize(Number(e.target.value))}
                  className="mt-1 block h-10 rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value={512}>512 (higher time precision)</option>
                  <option value={1024}>1024 (balanced)</option>
                  <option value={2048}>2048 (higher frequency detail)</option>
                </select>
              </label>
              <button
                type="button"
                onClick={downloadCanvasPng}
                className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
              >
                <Download size={14} /> Download Spectrogram PNG
              </button>
            </div>
          )}

          {/* Tool-specific DSP Controls */}
          {tool.slug === "audio-trimmer" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Start time (seconds)
                <input
                  type="number"
                  min={0}
                  max={primaryClip.analysis.durationSec}
                  step={0.05}
                  value={trimStart}
                  onChange={(e) => setTrimStart(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                End time (seconds)
                <input
                  type="number"
                  min={0.05}
                  max={primaryClip.analysis.durationSec}
                  step={0.05}
                  value={trimEnd}
                  onChange={(e) => setTrimEnd(Math.min(primaryClip.analysis.durationSec, Number(e.target.value) || primaryClip.analysis.durationSec))}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            </div>
          )}

          {tool.slug === "audio-volume" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Gain: <span className="font-mono text-zinc-950 dark:text-white">{gainDb >= 0 ? `+${gainDb}` : gainDb} dB</span>
                <input type="range" min={-24} max={24} step={0.5} value={gainDb} onChange={(e) => setGainDb(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
              </label>
              <label className="flex items-center gap-2 self-end pb-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <input type="checkbox" checked={softClip} onChange={(e) => setSoftClip(e.target.checked)} className="size-4 accent-blue-600" />
                Apply soft limiter (prevents harsh digital clipping)
              </label>
            </div>
          )}

          {tool.slug === "audio-fade" && (
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Fade-in (s)
                <input type="number" min={0} max={primaryClip.analysis.durationSec} step={0.1} value={fadeInSec} onChange={(e) => setFadeInSec(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Fade-out (s)
                <input type="number" min={0} max={primaryClip.analysis.durationSec} step={0.1} value={fadeOutSec} onChange={(e) => setFadeOutSec(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Fade curve
                <select value={fadeCurve} onChange={(e) => setFadeCurve(e.target.value as FadeCurve)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                  <option value="equal-power">Equal-power (smooth)</option>
                  <option value="linear">Linear</option>
                  <option value="exponential">Exponential</option>
                </select>
              </label>
            </div>
          )}

          {tool.slug === "audio-speed" && (
            <label className="block max-w-md text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Playback speed (changes tempo & pitch): <span className="font-mono text-zinc-950 dark:text-white">{speedFactor.toFixed(2)}×</span>
              <input type="range" min={0.25} max={3} step={0.05} value={speedFactor} onChange={(e) => setSpeedFactor(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
            </label>
          )}

          {tool.slug === "audio-tempo" && (
            <label className="block max-w-md text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Tempo factor (WSOLA pitch-preserved): <span className="font-mono text-zinc-950 dark:text-white">{tempoFactor.toFixed(2)}×</span>
              <input type="range" min={0.5} max={2} step={0.05} value={tempoFactor} onChange={(e) => setTempoFactor(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
            </label>
          )}

          {tool.slug === "audio-pitch" && (
            <label className="block max-w-md text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Pitch shift (duration preserved): <span className="font-mono text-zinc-950 dark:text-white">{semitones > 0 ? `+${semitones}` : semitones} semitones</span>
              <input type="range" min={-12} max={12} step={1} value={semitones} onChange={(e) => setSemitones(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
            </label>
          )}

          {tool.slug === "normalize-audio" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Target level: <span className="font-mono text-zinc-950 dark:text-white">{normTargetDb} dBFS</span>
                <input type="range" min={-18} max={0} step={0.5} value={normTargetDb} onChange={(e) => setNormTargetDb(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Normalization mode
                <select value={normMode} onChange={(e) => setNormMode(e.target.value as "peak" | "rms")} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                  <option value="peak">Peak normalization</option>
                  <option value="rms">RMS loudness normalization</option>
                </select>
              </label>
            </div>
          )}

          {tool.slug === "remove-silence" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Silence threshold: <span className="font-mono text-zinc-950 dark:text-white">{silenceThreshDb} dBFS</span>
                <input type="range" min={-65} max={-10} step={1} value={silenceThreshDb} onChange={(e) => setSilenceThreshDb(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Minimum silence duration (ms)
                <input type="number" min={60} max={5000} step={20} value={minSilenceMs} onChange={(e) => setMinSilenceMs(Math.max(60, Number(e.target.value) || 250))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
            </div>
          )}

          {tool.slug === "stereo-to-mono" && (
            <label className="block max-w-md text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Target channel layout
              <select value={channelMode} onChange={(e) => setChannelMode(e.target.value as ChannelLayoutMode)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                <option value="mono-mix">Stereo → Mono (Downmix L+R average)</option>
                <option value="mono-left">Stereo → Mono (Left channel only)</option>
                <option value="mono-right">Stereo → Mono (Right channel only)</option>
                <option value="stereo-duplicate">Mono → Stereo (Dual mono)</option>
                <option value="stereo-wide">Mono → Stereo (Haas stereo width)</option>
              </select>
            </label>
          )}

          {tool.slug === "audio-converter" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Target sample rate
                <select value={targetRate} onChange={(e) => setTargetRate(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                  <option value={8000}>8,000 Hz (Telephony)</option>
                  <option value={16000}>16,000 Hz (Speech / ASR)</option>
                  <option value={22050}>22,050 Hz (Compact)</option>
                  <option value={44100}>44,100 Hz (CD quality)</option>
                  <option value={48000}>48,000 Hz (Studio / Video)</option>
                </select>
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Channels
                <select value={targetChannels} onChange={(e) => setTargetChannels(e.target.value as "keep" | "mono" | "stereo")} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                  <option value="keep">Keep original ({primaryClip.channels.length} ch)</option>
                  <option value="mono">Mono (1 channel)</option>
                  <option value="stereo">Stereo (2 channels)</option>
                </select>
              </label>
            </div>
          )}

          {isJoiner && (
            <div className="space-y-3">
              <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {clips.map((clip, idx) => (
                  <div key={clip.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                    <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                      {idx + 1}. {clip.name} ({formatTimecode(clip.analysis.durationSec)})
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      <button type="button" onClick={() => moveClip(idx, -1)} aria-label="Move up" className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"><ArrowUp size={13} /></button>
                      <button type="button" onClick={() => moveClip(idx, 1)} aria-label="Move down" className="rounded p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800"><ArrowDown size={13} /></button>
                      <button type="button" onClick={() => removeClip(clip.id)} aria-label="Remove clip" className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"><Trash2 size={13} /></button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Silence gap between clips (ms)
                  <input type="number" min={0} max={5000} step={50} value={joinGapMs} onChange={(e) => setJoinGapMs(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
                </label>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Output sample rate
                  <select value={targetRate} onChange={(e) => setTargetRate(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                    <option value={22050}>22,050 Hz</option>
                    <option value={44100}>44,100 Hz</option>
                    <option value={48000}>48,000 Hz</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {!isInspector && !isWaveform && !isSpectrogram && (
            <button
              type="button"
              onClick={runDspProcessing}
              disabled={processing}
              className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {processing ? <LoaderCircle size={15} className="animate-spin" /> : null}
              {processing ? "Processing audio..." : "Process & Generate WAV"}
            </button>
          )}

          {resultUrl && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">{resultSummary}</p>
                <span className="font-mono text-xs tabular-nums text-emerald-700 dark:text-emerald-400">{formatBytes(resultBytes)}</span>
              </div>
              <audio controls src={resultUrl} className="w-full" />
              <a
                href={resultUrl}
                download={resultName}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                <Download size={15} /> Download {resultName}
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
