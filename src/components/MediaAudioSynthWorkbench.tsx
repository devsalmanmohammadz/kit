"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Play, RotateCcw, Square, Volume2 } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  DTMF_FREQS,
  encodeWavBuffer,
  generateBinauralBuffer,
  generateDtmfSequence,
  generateMetronomeClickTrack,
  generateNoiseBuffer,
  generateSweepBuffer,
  generateToneBuffer,
  type NoiseType,
  type WaveformType,
} from "@/lib/engines/audio";

function downloadWav(channels: Float32Array[], sampleRate: number, filename: string) {
  const bytes = encodeWavBuffer(channels, sampleRate);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "audio/wav" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const NOTE_PRESETS = [
  { label: "C4 (261.6 Hz)", freq: 261.63 },
  { label: "A4 (440 Hz)", freq: 440 },
  { label: "C5 (523.3 Hz)", freq: 523.25 },
  { label: "1 kHz Test", freq: 1000 },
];

const BINAURAL_PRESETS = [
  { label: "Delta (2 Hz · Deep sleep)", carrier: 180, beat: 2 },
  { label: "Theta (6 Hz · Meditation)", carrier: 200, beat: 6 },
  { label: "Alpha (10 Hz · Calm focus)", carrier: 220, beat: 10 },
  { label: "Beta (18 Hz · Alertness)", carrier: 250, beat: 18 },
  { label: "Gamma (40 Hz · High focus)", carrier: 300, beat: 40 },
];

const DTMF_PAD = [
  ["1", "2", "3", "A"],
  ["4", "5", "6", "B"],
  ["7", "8", "9", "C"],
  ["*", "0", "#", "D"],
];

export default function MediaAudioSynthWorkbench({ tool }: { tool: Tool }) {
  const ctxRef = useRef<AudioContext | null>(null);
  const activeNodesRef = useRef<AudioNode[]>([]);
  const timerRef = useRef<number | null>(null);
  const tapTimesRef = useRef<number[]>([]);

  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const [exportStatus, setExportStatus] = useState("");

  // Tone Generator
  const [frequency, setFrequency] = useState(440);
  const [waveform, setWaveform] = useState<WaveformType>("sine");
  const [volume, setVolume] = useState(0.4);
  const [durationSec, setDurationSec] = useState(3);

  // Noise Generator
  const [noiseType, setNoiseType] = useState<NoiseType>("pink");

  // Frequency Sweep
  const [startHz, setStartHz] = useState(100);
  const [endHz, setEndHz] = useState(4000);
  const [sweepMode, setSweepMode] = useState<"linear" | "logarithmic">("logarithmic");

  // Binaural Beats
  const [carrierHz, setCarrierHz] = useState(220);
  const [beatHz, setBeatHz] = useState(10);

  // DTMF
  const [dtmfSequence, setDtmfSequence] = useState("1234567890");
  const [dtmfToneMs, setDtmfToneMs] = useState(160);
  const [dtmfGapMs, setDtmfGapMs] = useState(80);
  const [activeKey, setActiveKey] = useState("");

  // Metronome
  const [bpm, setBpm] = useState(120);
  const [beatsPerBar, setBeatsPerBar] = useState(4);
  const [currentBeat, setCurrentBeat] = useState(-1);
  const [exportBars, setExportBars] = useState(4);

  const stopAudio = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    for (const node of activeNodesRef.current) {
      try {
        if ("stop" in node && typeof (node as OscillatorNode).stop === "function") {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // already stopped
      }
    }
    activeNodesRef.current = [];
    setPlaying(false);
    setCurrentBeat(-1);
    setActiveKey("");
  };

  useEffect(() => {
    return () => {
      stopAudio();
      if (ctxRef.current) {
        ctxRef.current.close().catch(() => {});
      }
    };
  }, []);

  const ensureContext = async (): Promise<AudioContext> => {
    if (!ctxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctxRef.current = new AudioCtx();
    }
    if (ctxRef.current.state === "suspended") {
      await ctxRef.current.resume();
    }
    return ctxRef.current;
  };

  const playBufferOnce = async (channels: Float32Array[], sampleRate: number) => {
    stopAudio();
    setError("");
    const ctx = await ensureContext();
    const audioBuf = ctx.createBuffer(channels.length, channels[0].length, sampleRate);
    channels.forEach((ch, idx) => audioBuf.copyToChannel(new Float32Array(ch), idx));
    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    src.connect(ctx.destination);
    src.onended = () => setPlaying(false);
    src.start();
    activeNodesRef.current = [src];
    setPlaying(true);
  };

  const handleTogglePlay = async () => {
    if (playing) {
      stopAudio();
      return;
    }
    setError("");
    try {
      const ctx = await ensureContext();

      if (tool.slug === "tone-generator") {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = waveform;
        osc.frequency.setValueAtTime(frequency, ctx.currentTime);
        gain.gain.setValueAtTime(volume, ctx.currentTime);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        activeNodesRef.current = [osc, gain];
        setPlaying(true);
        return;
      }

      if (tool.slug === "noise-generator") {
        const { channels, sampleRate } = generateNoiseBuffer({
          type: noiseType,
          durationSec: 4,
          volume,
          sampleRate: ctx.sampleRate,
        });
        const buf = ctx.createBuffer(1, channels[0].length, sampleRate);
        buf.copyToChannel(new Float32Array(channels[0]), 0);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.connect(ctx.destination);
        src.start();
        activeNodesRef.current = [src];
        setPlaying(true);
        return;
      }

      if (tool.slug === "frequency-sweep") {
        const { channels, sampleRate } = generateSweepBuffer({
          startHz,
          endHz,
          durationSec,
          mode: sweepMode,
          volume,
          sampleRate: ctx.sampleRate,
        });
        await playBufferOnce(channels, sampleRate);
        return;
      }

      if (tool.slug === "binaural-beats") {
        const oscL = ctx.createOscillator();
        const oscR = ctx.createOscillator();
        const merger = ctx.createChannelMerger(2);
        const gain = ctx.createGain();
        oscL.frequency.setValueAtTime(carrierHz, ctx.currentTime);
        oscR.frequency.setValueAtTime(carrierHz + beatHz, ctx.currentTime);
        gain.gain.setValueAtTime(volume, ctx.currentTime);
        oscL.connect(merger, 0, 0);
        oscR.connect(merger, 0, 1);
        merger.connect(gain).connect(ctx.destination);
        oscL.start();
        oscR.start();
        activeNodesRef.current = [oscL, oscR, merger, gain];
        setPlaying(true);
        return;
      }

      if (tool.slug === "dtmf-generator") {
        const { channels, sampleRate } = generateDtmfSequence(
          dtmfSequence,
          dtmfToneMs,
          dtmfGapMs,
          ctx.sampleRate,
        );
        await playBufferOnce(channels, sampleRate);
        return;
      }

      if (tool.slug === "metronome") {
        let beat = 0;
        const triggerClick = (beatIndex: number) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const isAccent = beatIndex % beatsPerBar === 0;
          osc.frequency.setValueAtTime(isAccent ? 1200 : 800, ctx.currentTime);
          gain.gain.setValueAtTime(isAccent ? volume : volume * 0.65, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.045);
          osc.connect(gain).connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.05);
          setCurrentBeat(beatIndex % beatsPerBar);
        };
        triggerClick(beat++);
        setPlaying(true);
        timerRef.current = window.setInterval(() => {
          triggerClick(beat++);
        }, Math.round((60 / bpm) * 1000));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not initialize Web Audio playback.");
      setPlaying(false);
    }
  };

  const playSingleDtmfKey = async (key: string) => {
    setDtmfSequence((prev) => `${prev}${key}`);
    setActiveKey(key);
    try {
      const ctx = await ensureContext();
      const [f1, f2] = DTMF_FREQS[key];
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();
      osc1.frequency.setValueAtTime(f1, ctx.currentTime);
      osc2.frequency.setValueAtTime(f2, ctx.currentTime);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);
      osc1.start();
      osc2.start();
      osc1.stop(ctx.currentTime + dtmfToneMs / 1000);
      osc2.stop(ctx.currentTime + dtmfToneMs / 1000);
    } catch {
      // Ignore autoplay errors in headless environments
    }
    window.setTimeout(() => setActiveKey(""), 180);
  };

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2500);
    recent.push(now);
    tapTimesRef.current = recent.slice(-6);
    if (recent.length >= 2) {
      const diffs = [];
      for (let i = 1; i < recent.length; i++) diffs.push(recent[i] - recent[i - 1]);
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const estimated = Math.max(30, Math.min(240, Math.round(60000 / avgMs)));
      setBpm(estimated);
    }
  };

  const handleExportWav = () => {
    setError("");
    setExportStatus("");
    try {
      if (tool.slug === "tone-generator") {
        const { channels, sampleRate } = generateToneBuffer({ frequency, waveform, durationSec, volume });
        downloadWav(channels, sampleRate, `tone-${Math.round(frequency)}hz-${waveform}.wav`);
        setExportStatus(`Exported ${durationSec}s ${Math.round(frequency)} Hz ${waveform} WAV.`);
      } else if (tool.slug === "noise-generator") {
        const { channels, sampleRate } = generateNoiseBuffer({ type: noiseType, durationSec, volume });
        downloadWav(channels, sampleRate, `${noiseType}-noise-${durationSec}s.wav`);
        setExportStatus(`Exported ${durationSec}s ${noiseType} noise WAV.`);
      } else if (tool.slug === "frequency-sweep") {
        const { channels, sampleRate } = generateSweepBuffer({
          startHz,
          endHz,
          durationSec,
          mode: sweepMode,
          volume,
        });
        downloadWav(channels, sampleRate, `sweep-${startHz}hz-to-${endHz}hz.wav`);
        setExportStatus(`Exported ${durationSec}s ${sweepMode} sweep WAV.`);
      } else if (tool.slug === "binaural-beats") {
        const { channels, sampleRate } = generateBinauralBuffer({
          carrierHz,
          beatHz,
          durationSec,
          volume,
        });
        downloadWav(channels, sampleRate, `binaural-${carrierHz}hz-${beatHz}hz.wav`);
        setExportStatus(`Exported ${durationSec}s stereo binaural WAV (${carrierHz} Hz / ${carrierHz + beatHz} Hz).`);
      } else if (tool.slug === "dtmf-generator") {
        const { channels, sampleRate, validKeys } = generateDtmfSequence(dtmfSequence, dtmfToneMs, dtmfGapMs);
        downloadWav(channels, sampleRate, `dtmf-${validKeys.join("")}.wav`);
        setExportStatus(`Exported DTMF sequence (${validKeys.length} tones) as WAV.`);
      } else if (tool.slug === "metronome") {
        const { channels, sampleRate } = generateMetronomeClickTrack(bpm, beatsPerBar, exportBars);
        downloadWav(channels, sampleRate, `metronome-${bpm}bpm-${beatsPerBar}of4.wav`);
        setExportStatus(`Exported ${exportBars} bars at ${bpm} BPM (${beatsPerBar}/4) click track WAV.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to synthesize WAV file.");
    }
  };

  const reset = () => {
    stopAudio();
    setError("");
    setExportStatus("");
    setFrequency(440);
    setWaveform("sine");
    setVolume(0.4);
    setDurationSec(3);
    setNoiseType("pink");
    setStartHz(100);
    setEndHz(4000);
    setSweepMode("logarithmic");
    setCarrierHz(220);
    setBeatHz(10);
    setDtmfSequence("1234567890");
    setBpm(120);
    setBeatsPerBar(4);
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          <Volume2 size={16} className="text-blue-600 dark:text-blue-400" />
          <span>Web Audio Synthesizer</span>
        </div>
        <button
          type="button"
          onClick={reset}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <RotateCcw size={13} /> Reset
        </button>
      </div>

      {tool.slug === "tone-generator" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Frequency: <span className="font-mono text-zinc-950 dark:text-white">{frequency.toFixed(1)} Hz</span>
              <input
                type="range"
                min={20}
                max={4000}
                step={0.5}
                value={frequency}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setFrequency(next);
                  if (playing && activeNodesRef.current[0] && "frequency" in activeNodesRef.current[0]) {
                    (activeNodesRef.current[0] as OscillatorNode).frequency.value = next;
                  }
                }}
                className="mt-2 w-full accent-blue-600"
              />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Exact Hz (20–20,000)
              <input
                type="number"
                min={20}
                max={20000}
                value={frequency}
                onChange={(e) => setFrequency(Math.max(20, Math.min(20000, Number(e.target.value) || 440)))}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            {NOTE_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setFrequency(preset.freq)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-zinc-600 dark:text-zinc-400">Waveform</p>
              <div className="grid grid-cols-2 gap-1.5">
                {(["sine", "square", "triangle", "sawtooth"] as WaveformType[]).map((wf) => (
                  <button
                    key={wf}
                    type="button"
                    onClick={() => setWaveform(wf)}
                    className={`rounded-lg px-2.5 py-2 text-xs font-semibold capitalize transition ${
                      waveform === wf
                        ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                        : "border border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {wf}
                  </button>
                ))}
              </div>
            </div>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Volume: <span className="font-mono text-zinc-950 dark:text-white">{Math.round(volume * 100)}%</span>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                className="mt-2 w-full accent-blue-600"
              />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              WAV export duration (s)
              <input
                type="number"
                min={0.5}
                max={30}
                step={0.5}
                value={durationSec}
                onChange={(e) => setDurationSec(Math.max(0.5, Math.min(30, Number(e.target.value) || 3)))}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
          </div>
        </div>
      )}

      {tool.slug === "noise-generator" && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            {([
              { id: "white", title: "White Noise", desc: "Flat power spectrum across all frequencies." },
              { id: "pink", title: "Pink Noise", desc: "-3 dB/octave roll-off, balanced & natural." },
              { id: "brown", title: "Brown Noise", desc: "-6 dB/octave deep rumble for focus & sleep." },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setNoiseType(item.id);
                  if (playing) stopAudio();
                }}
                className={`rounded-xl border p-4 text-left transition ${
                  noiseType === item.id
                    ? "border-blue-600 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30"
                    : "border-zinc-200 hover:border-zinc-300 dark:border-zinc-800 dark:hover:border-zinc-700"
                }`}
              >
                <p className="text-sm font-bold text-zinc-950 dark:text-white">{item.title}</p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{item.desc}</p>
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Volume: <span className="font-mono text-zinc-950 dark:text-white">{Math.round(volume * 100)}%</span>
              <input type="range" min={0.05} max={1} step={0.05} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Export WAV duration (seconds)
              <input
                type="number"
                min={1}
                max={30}
                value={durationSec}
                onChange={(e) => setDurationSec(Math.max(1, Math.min(30, Number(e.target.value) || 5)))}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
          </div>
        </div>
      )}

      {tool.slug === "frequency-sweep" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Start Hz
            <input
              type="number"
              min={20}
              max={20000}
              value={startHz}
              onChange={(e) => setStartHz(Math.max(20, Math.min(20000, Number(e.target.value) || 100)))}
              className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </label>
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            End Hz
            <input
              type="number"
              min={20}
              max={20000}
              value={endHz}
              onChange={(e) => setEndHz(Math.max(20, Math.min(20000, Number(e.target.value) || 4000)))}
              className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </label>
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Duration (s)
            <input
              type="number"
              min={0.5}
              max={30}
              step={0.5}
              value={durationSec}
              onChange={(e) => setDurationSec(Math.max(0.5, Math.min(30, Number(e.target.value) || 3)))}
              className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </label>
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Sweep curve
            <select
              value={sweepMode}
              onChange={(e) => setSweepMode(e.target.value as "linear" | "logarithmic")}
              className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            >
              <option value="logarithmic">Logarithmic (musical)</option>
              <option value="linear">Linear</option>
            </select>
          </label>
        </div>
      )}

      {tool.slug === "binaural-beats" && (
        <div className="space-y-5">
          <p className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-300">
            Use stereo headphones: Left ear plays <strong>{carrierHz} Hz</strong> and Right ear plays{" "}
            <strong>{(carrierHz + beatHz).toFixed(1)} Hz</strong> (perceived beat: <strong>{beatHz} Hz</strong>).
          </p>
          <div className="flex flex-wrap gap-2">
            {BINAURAL_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setCarrierHz(preset.carrier);
                  setBeatHz(preset.beat);
                  if (playing) stopAudio();
                }}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Carrier frequency: <span className="font-mono text-zinc-950 dark:text-white">{carrierHz} Hz</span>
              <input type="range" min={80} max={600} value={carrierHz} onChange={(e) => setCarrierHz(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Beat difference: <span className="font-mono text-zinc-950 dark:text-white">{beatHz} Hz</span>
              <input type="range" min={1} max={45} step={0.5} value={beatHz} onChange={(e) => setBeatHz(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Export WAV duration (s)
              <input
                type="number"
                min={1}
                max={60}
                value={durationSec}
                onChange={(e) => setDurationSec(Math.max(1, Math.min(60, Number(e.target.value) || 5)))}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
          </div>
        </div>
      )}

      {tool.slug === "dtmf-generator" && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="grid grid-cols-4 gap-2">
            {DTMF_PAD.flat().map((key) => {
              const [f1, f2] = DTMF_FREQS[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => playSingleDtmfKey(key)}
                  className={`flex flex-col items-center justify-center rounded-xl border py-3 transition ${
                    activeKey === key
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-zinc-200 bg-zinc-50 text-zinc-900 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                  }`}
                >
                  <span className="font-mono text-lg font-bold">{key}</span>
                  <span className="mt-0.5 font-mono text-[10px] opacity-70">{f1}+{f2}</span>
                </button>
              );
            })}
          </div>
          <div className="space-y-4">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Dial sequence (0–9, *, #, A–D)
              <input
                value={dtmfSequence}
                onChange={(e) => setDtmfSequence(e.target.value.toUpperCase())}
                placeholder="e.g. 5550199#"
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm tracking-widest text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Tone length (ms)
                <input
                  type="number"
                  min={50}
                  max={600}
                  value={dtmfToneMs}
                  onChange={(e) => setDtmfToneMs(Math.max(50, Math.min(600, Number(e.target.value) || 160)))}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Pause gap (ms)
                <input
                  type="number"
                  min={30}
                  max={400}
                  value={dtmfGapMs}
                  onChange={(e) => setDtmfGapMs(Math.max(30, Math.min(400, Number(e.target.value) || 80)))}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => setDtmfSequence("")}
              className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Clear sequence
            </button>
          </div>
        </div>
      )}

      {tool.slug === "metronome" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Tempo</p>
              <p className="font-mono text-4xl font-bold tabular-nums text-zinc-950 dark:text-white">
                {bpm} <span className="text-base font-medium text-zinc-500">BPM</span>
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              {Array.from({ length: beatsPerBar }, (_, idx) => (
                <div
                  key={idx}
                  className={`grid size-10 place-items-center rounded-full font-mono text-sm font-bold transition ${
                    currentBeat === idx
                      ? idx === 0
                        ? "scale-110 bg-blue-600 text-white"
                        : "scale-110 bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                      : "border border-zinc-300 bg-white text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400"
                  }`}
                >
                  {idx + 1}
                </div>
              ))}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              BPM (30–240)
              <input
                type="range"
                min={30}
                max={240}
                value={bpm}
                onChange={(e) => {
                  setBpm(Number(e.target.value));
                  if (playing) stopAudio();
                }}
                className="mt-2 w-full accent-blue-600"
              />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Time signature
              <select
                value={beatsPerBar}
                onChange={(e) => {
                  setBeatsPerBar(Number(e.target.value));
                  if (playing) stopAudio();
                }}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value={2}>2 / 4</option>
                <option value={3}>3 / 4</option>
                <option value={4}>4 / 4</option>
                <option value={6}>6 / 8</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              WAV export bars
              <input
                type="number"
                min={1}
                max={16}
                value={exportBars}
                onChange={(e) => setExportBars(Math.max(1, Math.min(16, Number(e.target.value) || 4)))}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={handleTapTempo}
            className="rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Tap Tempo
          </button>
        </div>
      )}

      {error && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </p>
      )}
      {exportStatus && (
        <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
          {exportStatus}
        </p>
      )}

      <div className="mt-6 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleTogglePlay}
          className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
        >
          {playing ? <Square size={14} /> : <Play size={14} />}
          {playing ? "Stop playback" : "Play live"}
        </button>
        <button
          type="button"
          onClick={handleExportWav}
          className="flex h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-5 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <Download size={14} /> Download WAV
        </button>
      </div>
    </div>
  );
}
