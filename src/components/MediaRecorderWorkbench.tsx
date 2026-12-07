"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Camera, Circle, Download, Mic, Monitor, RotateCcw, Square, Video } from "lucide-react";
import type { Tool } from "@/lib/tools";
import { formatTimecode } from "@/lib/engines/gif";

interface SnapshotItem {
  id: string;
  url: string;
  width: number;
  height: number;
  timestamp: string;
}

function pickSupportedMime(kind: "audio" | "video"): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates =
    kind === "audio"
      ? ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]
      : ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

export default function MediaRecorderWorkbench({ tool }: { tool: Tool }) {
  const videoPreviewRef = useRef<HTMLVideoElement>(null);
  const meterCanvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [streamActive, setStreamActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState("");

  // Options
  const [includeAudio, setIncludeAudio] = useState(true);
  const [mirrorCamera, setMirrorCamera] = useState(true);
  const [countdownSec, setCountdownSec] = useState(0);
  const [countdownLeft, setCountdownLeft] = useState(0);
  const [photoFormat, setPhotoFormat] = useState<"image/png" | "image/jpeg">("image/png");

  // Outputs
  const [recordedUrl, setRecordedUrl] = useState("");
  const [recordedMime, setRecordedMime] = useState("");
  const [recordedSize, setRecordedSize] = useState(0);
  const [snapshots, setSnapshots] = useState<SnapshotItem[]>([]);

  const isVoice = tool.slug === "voice-recorder";
  const isWebcamRec = tool.slug === "webcam-recorder";
  const isScreen = tool.slug === "screen-recorder";
  const isWebcamPhoto = tool.slug === "webcam-photo";

  const stopMeter = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  const stopStream = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    stopMeter();
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoPreviewRef.current) {
      videoPreviewRef.current.srcObject = null;
    }
    setRecording(false);
    setStreamActive(false);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      if (audioCtxRef.current) audioCtxRef.current.close().catch(() => {});
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const startVoiceOscilloscope = (stream: MediaStream) => {
    const canvas = meterCanvasRef.current;
    if (!canvas) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    audioCtxRef.current = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);

    const data = new Uint8Array(analyser.frequencyBinCount);
    const draw = () => {
      const c2d = canvas.getContext("2d");
      if (!c2d) return;
      analyser.getByteTimeDomainData(data);
      c2d.fillStyle = "#09090b";
      c2d.fillRect(0, 0, canvas.width, canvas.height);
      c2d.lineWidth = 2;
      c2d.strokeStyle = "#3b82f6";
      c2d.beginPath();
      const slice = canvas.width / data.length;
      for (let i = 0; i < data.length; i++) {
        const y = (data[i] / 128) * (canvas.height / 2);
        if (i === 0) c2d.moveTo(0, y);
        else c2d.lineTo(i * slice, y);
      }
      c2d.stroke();
      rafRef.current = requestAnimationFrame(draw);
    };
    draw();
  };

  const startDevice = async () => {
    setError("");
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      setError("This browser does not expose MediaDevices API (requires HTTPS or localhost).");
      return;
    }
    try {
      let stream: MediaStream;
      if (isScreen) {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: includeAudio,
        });
      } else if (isVoice) {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: isWebcamRec ? includeAudio : false,
        });
      }
      streamRef.current = stream;
      setStreamActive(true);
      if (videoPreviewRef.current && !isVoice) {
        videoPreviewRef.current.srcObject = stream;
        await videoPreviewRef.current.play().catch(() => {});
      }
      if (isVoice) {
        startVoiceOscilloscope(stream);
      }
      stream.getTracks()[0]?.addEventListener("ended", () => {
        stopStream();
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? `Permission or device unavailable: ${err.message}`
          : "Could not access the requested media device.",
      );
    }
  };

  const beginRecording = () => {
    if (!streamRef.current) {
      setError("Enable your device source first.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      setError("MediaRecorder API is not supported in this browser.");
      return;
    }
    setError("");
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedUrl("");
    chunksRef.current = [];

    const mimeType = pickSupportedMime(isVoice ? "audio" : "video");
    const recorder = new MediaRecorder(
      streamRef.current,
      mimeType ? { mimeType } : undefined,
    );

    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      const actualMime = recorder.mimeType || mimeType || (isVoice ? "audio/webm" : "video/webm");
      const blob = new Blob(chunksRef.current, { type: actualMime });
      setRecordedMime(actualMime);
      setRecordedSize(blob.size);
      setRecordedUrl(URL.createObjectURL(blob));
      setRecording(false);
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };

    recorderRef.current = recorder;
    recorder.start(250);
    setElapsedSec(0);
    setRecording(true);
    const startedAt = Date.now();
    timerRef.current = window.setInterval(() => {
      setElapsedSec((Date.now() - startedAt) / 1000);
    }, 100);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
  };

  const capturePhotoNow = () => {
    const video = videoPreviewRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError("Camera feed is not ready yet.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (mirrorCamera) {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL(photoFormat, 0.92);
    setSnapshots((prev) => [
      {
        id: `${Date.now()}`,
        url: dataUrl,
        width: canvas.width,
        height: canvas.height,
        timestamp: new Date().toLocaleTimeString(),
      },
      ...prev,
    ]);
  };

  const handleSnapClick = () => {
    if (countdownSec <= 0) {
      capturePhotoNow();
      return;
    }
    let remaining = countdownSec;
    setCountdownLeft(remaining);
    const id = window.setInterval(() => {
      remaining -= 1;
      setCountdownLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(id);
        capturePhotoNow();
      }
    }, 1000);
  };

  const reset = () => {
    stopStream();
    if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    setRecordedUrl("");
    setSnapshots([]);
    setElapsedSec(0);
    setError("");
  };

  const ext = recordedMime.includes("mp4") ? "mp4" : recordedMime.includes("ogg") ? "ogg" : "webm";

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {isVoice ? <Mic size={16} /> : isScreen ? <Monitor size={16} /> : isWebcamPhoto ? <Camera size={16} /> : <Video size={16} />}
          <span>Local Browser Capture</span>
          {recording && (
            <span className="ml-2 inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 font-mono text-xs font-semibold text-white">
              <Circle size={8} className="fill-white" /> REC {formatTimecode(elapsedSec)}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={reset}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <RotateCcw size={13} /> Reset
        </button>
      </div>

      {/* Live Preview Surface */}
      <div className="relative overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 dark:border-zinc-800">
        {isVoice ? (
          <canvas ref={meterCanvasRef} width={880} height={150} className="block h-40 w-full" />
        ) : (
          <video
            ref={videoPreviewRef}
            muted
            playsInline
            className={`aspect-video w-full object-contain ${isWebcamPhoto && mirrorCamera ? "-scale-x-100" : ""}`}
          />
        )}
        {!streamActive && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-zinc-950/85 p-6 text-center text-white">
            <p className="text-sm font-semibold">
              {isVoice
                ? "Click below to enable your microphone"
                : isScreen
                  ? "Click below to choose a screen, window, or browser tab"
                  : "Click below to enable your webcam"}
            </p>
            <p className="mt-1 text-xs text-zinc-400">
              All recordings stay strictly inside browser memory until you download them.
            </p>
          </div>
        )}
        {countdownLeft > 0 && (
          <div className="absolute inset-0 grid place-items-center bg-black/40 font-mono text-7xl font-bold text-white">
            {countdownLeft}
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {!streamActive ? (
          <button
            type="button"
            onClick={startDevice}
            className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {isVoice ? "Enable Microphone" : isScreen ? "Share Screen" : "Enable Camera"}
          </button>
        ) : isWebcamPhoto ? (
          <>
            <button
              type="button"
              onClick={handleSnapClick}
              className="flex h-10 items-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              <Camera size={15} /> Take Photo
            </button>
            <button
              type="button"
              onClick={stopStream}
              className="h-10 rounded-lg border border-zinc-200 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Stop Camera
            </button>
          </>
        ) : (
          <>
            {!recording ? (
              <button
                type="button"
                onClick={beginRecording}
                className="flex h-10 items-center gap-2 rounded-lg bg-red-600 px-5 text-sm font-semibold text-white transition hover:bg-red-700"
              >
                <Circle size={12} className="fill-white" /> Start Recording
              </button>
            ) : (
              <button
                type="button"
                onClick={stopRecording}
                className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
              >
                <Square size={14} /> Stop Recording
              </button>
            )}
            <button
              type="button"
              onClick={stopStream}
              className="h-10 rounded-lg border border-zinc-200 px-4 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              Disconnect Source
            </button>
          </>
        )}

        {(isScreen || isWebcamRec) && !streamActive && (
          <label className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            <input type="checkbox" checked={includeAudio} onChange={(e) => setIncludeAudio(e.target.checked)} className="size-4 accent-blue-600" />
            Include audio
          </label>
        )}

        {isWebcamPhoto && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400">
              <input type="checkbox" checked={mirrorCamera} onChange={(e) => setMirrorCamera(e.target.checked)} className="size-4 accent-blue-600" />
              Mirror
            </label>
            <select
              value={countdownSec}
              onChange={(e) => setCountdownSec(Number(e.target.value))}
              aria-label="Countdown timer"
              className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
            >
              <option value={0}>Instant</option>
              <option value={3}>3s timer</option>
              <option value={5}>5s timer</option>
            </select>
            <select
              value={photoFormat}
              onChange={(e) => setPhotoFormat(e.target.value as "image/png" | "image/jpeg")}
              aria-label="Photo format"
              className="h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
            >
              <option value="image/png">PNG</option>
              <option value="image/jpeg">JPEG</option>
            </select>
          </div>
        )}
      </div>

      {error && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {/* Recorded Media Result */}
      {recordedUrl && (
        <div className="mt-6 space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            <span>Recording ready ({recordedMime})</span>
            <span className="font-mono tabular-nums">{(recordedSize / 1024).toFixed(1)} KB</span>
          </div>
          {isVoice ? (
            <audio controls src={recordedUrl} className="w-full" />
          ) : (
            <video controls src={recordedUrl} className="max-h-96 w-full rounded-lg bg-black" />
          )}
          <a
            href={recordedUrl}
            download={`allkit-${tool.slug}.${ext}`}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <Download size={15} /> Download .{ext.toUpperCase()}
          </a>
        </div>
      )}

      {/* Photo Gallery */}
      {snapshots.length > 0 && (
        <div className="mt-6">
          <p className="mb-3 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Captured photos ({snapshots.length})
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {snapshots.map((snap) => (
              <div key={snap.id} className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={snap.url} alt={`Captured at ${snap.timestamp}`} className="aspect-video w-full object-cover" />
                <div className="flex items-center justify-between px-3 py-2 text-xs">
                  <span className="font-mono text-zinc-500">{snap.width}×{snap.height}</span>
                  <a
                    href={snap.url}
                    download={`webcam-${snap.id}.${photoFormat === "image/png" ? "png" : "jpg"}`}
                    className="flex items-center gap-1 font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    <Download size={12} /> Download
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
