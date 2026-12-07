"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Film,
  LoaderCircle,
  RotateCcw,
  Upload,
} from "lucide-react";
import JSZip from "jszip";
import type { Tool } from "@/lib/tools";
import { detectMediaSignature, type MediaSignatureInfo } from "@/lib/engines/audio";
import { computeAspectRatioLabel, formatTimecode } from "@/lib/engines/gif";

interface VideoMeta {
  name: string;
  size: number;
  mime: string;
  width: number;
  height: number;
  duration: number;
  aspectRatio: string;
  bitrateKbps: number;
  signature: MediaSignatureInfo;
}

interface CapturedFrame {
  index: number;
  timeSec: number;
  url: string;
  blob: Blob;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
}

function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      video.removeEventListener("error", onErr);
      resolve();
    };
    const onErr = () => {
      video.removeEventListener("seeked", onSeeked);
      reject(new Error("Video seek failed."));
    };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onErr, { once: true });
    video.currentTime = Math.max(0, Math.min(video.duration || 0, timeSec));
  });
}

function getSupportedVideoMimeTypes(): { label: string; mime: string; ext: string }[] {
  if (typeof MediaRecorder === "undefined") return [];
  const list = [
    { label: "WebM (VP9 + Opus)", mime: "video/webm;codecs=vp9,opus", ext: "webm" },
    { label: "WebM (VP8 + Opus)", mime: "video/webm;codecs=vp8,opus", ext: "webm" },
    { label: "WebM (Default)", mime: "video/webm", ext: "webm" },
    { label: "MP4 (H.264 / AAC)", mime: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
    { label: "MP4 (Browser default)", mime: "video/mp4", ext: "mp4" },
  ];
  return list.filter((item) => MediaRecorder.isTypeSupported(item.mime));
}

export default function MediaVideoWorkbench({ tool }: { tool: Tool }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);

  const [videoUrl, setVideoUrl] = useState("");
  const [meta, setMeta] = useState<VideoMeta | null>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Frame extraction / Thumbnails
  const [frameCount, setFrameCount] = useState(8);
  const [frameFormat, setFrameFormat] = useState<"image/png" | "image/jpeg">("image/jpeg");
  const [gridCols, setGridCols] = useState(3);
  const [gridRows, setGridRows] = useState(3);
  const [frames, setFrames] = useState<CapturedFrame[]>([]);
  const [sheetUrl, setSheetUrl] = useState("");

  // Processing options
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(5);
  const [cropX, setCropX] = useState(0);
  const [cropY, setCropY] = useState(0);
  const [cropW, setCropW] = useState(640);
  const [cropH, setCropH] = useState(360);
  const [resizeW, setResizeW] = useState(1280);
  const [resizeH, setResizeH] = useState(720);
  const [lockAspect, setLockAspect] = useState(true);
  const [bitrateKbps, setBitrateKbps] = useState(1200);
  const [compressScale, setCompressScale] = useState(1);
  const [rotationDeg, setRotationDeg] = useState<0 | 90 | 180 | 270>(90);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [videoSpeed, setVideoSpeed] = useState(1.5);
  const [selectedCodec, setSelectedCodec] = useState("");

  // Encoded Video Result
  const [outputUrl, setOutputUrl] = useState("");
  const [outputName, setOutputName] = useState("");
  const [outputSize, setOutputSize] = useState(0);
  const [outputSummary, setOutputSummary] = useState("");

  const supportedCodecs = useMemo(() => getSupportedVideoMimeTypes(), []);
  const activeCodecMime = selectedCodec || supportedCodecs[0]?.mime || "video/webm";

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      if (outputUrl) URL.revokeObjectURL(outputUrl);
    };
  }, [outputUrl]);

  useEffect(() => {
    return () => {
      if (sheetUrl) URL.revokeObjectURL(sheetUrl);
    };
  }, [sheetUrl]);

  useEffect(() => {
    return () => {
      frames.forEach((f) => URL.revokeObjectURL(f.url));
    };
  }, [frames]);

  const clearOutputs = () => {
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    if (sheetUrl) URL.revokeObjectURL(sheetUrl);
    frames.forEach((f) => URL.revokeObjectURL(f.url));
    setOutputUrl("");
    setOutputName("");
    setOutputSize(0);
    setOutputSummary("");
    setSheetUrl("");
    setFrames([]);
    setProgress(0);
  };

  const reset = () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl("");
    setMeta(null);
    clearOutputs();
    setError("");
  };

  const handleSelected = async (fileList: FileList | null) => {
    if (!fileList?.length) return;
    const file = fileList[0];
    setError("");
    clearOutputs();

    if (!file.type.startsWith("video/")) {
      setError("Please upload a valid video file (MP4, WebM, MOV, OGG).");
      return;
    }

    const headBuf = await file.slice(0, 32).arrayBuffer();
    const signature = detectMediaSignature(new Uint8Array(headBuf));

    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const url = URL.createObjectURL(file);
    setVideoUrl(url);

    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.src = url;
    probe.onloadedmetadata = () => {
      const w = probe.videoWidth || 640;
      const h = probe.videoHeight || 360;
      const dur = Number.isFinite(probe.duration) ? probe.duration : 0;
      setMeta({
        name: file.name,
        size: file.size,
        mime: file.type || signature.mime,
        width: w,
        height: h,
        duration: dur,
        aspectRatio: computeAspectRatioLabel(w, h),
        bitrateKbps: dur > 0 ? Math.round((file.size * 8) / dur / 1000) : 0,
        signature,
      });
      setTrimStart(0);
      setTrimEnd(Number(dur.toFixed(1)));
      setCropX(0);
      setCropY(0);
      setCropW(w);
      setCropH(h);
      setResizeW(Math.min(1280, w));
      setResizeH(Math.round((h / Math.max(1, w)) * Math.min(1280, w)));
    };
    probe.onerror = () => {
      setError("Browser could not decode metadata for this video container/codec.");
    };
  };

  const extractFramesOrSheet = async () => {
    if (!videoUrl || !meta) return;
    setProcessing(true);
    setError("");
    clearOutputs();
    try {
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.src = videoUrl;
      await new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve();
        video.onerror = () => reject(new Error("Could not load video frames."));
      });

      const isThumbSheet = tool.slug === "video-thumbnails";
      const total = isThumbSheet ? gridCols * gridRows : Math.max(1, Math.min(60, frameCount));
      const extracted: CapturedFrame[] = [];

      const c = document.createElement("canvas");
      c.width = meta.width;
      c.height = meta.height;
      const ctx = c.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable.");

      for (let i = 0; i < total; i++) {
        const ratio = total === 1 ? 0.5 : i / Math.max(1, total - 1);
        const t = Math.min(Math.max(0, meta.duration - 0.05), ratio * Math.max(0.1, meta.duration - 0.05));
        await seekVideoTo(video, t);
        ctx.drawImage(video, 0, 0, c.width, c.height);
        const blob = await new Promise<Blob>((resolve, reject) =>
          c.toBlob((b) => (b ? resolve(b) : reject(new Error("Frame capture failed"))), frameFormat, 0.9),
        );
        extracted.push({
          index: i + 1,
          timeSec: t,
          url: URL.createObjectURL(blob),
          blob,
        });
        setProgress(Math.round(((i + 1) / total) * 100));
      }
      setFrames(extracted);

      if (isThumbSheet) {
        const cellW = 320;
        const cellH = Math.round((meta.height / Math.max(1, meta.width)) * cellW);
        const pad = 10;
        const sheet = document.createElement("canvas");
        sheet.width = gridCols * cellW + (gridCols + 1) * pad;
        sheet.height = gridRows * cellH + (gridRows + 1) * pad;
        const sctx = sheet.getContext("2d");
        if (sctx) {
          sctx.fillStyle = "#09090b";
          sctx.fillRect(0, 0, sheet.width, sheet.height);
          for (let i = 0; i < extracted.length; i++) {
            const img = await new Promise<HTMLImageElement>((resolve) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.src = extracted[i].url;
            });
            const col = i % gridCols;
            const row = Math.floor(i / gridCols);
            const x = pad + col * (cellW + pad);
            const y = pad + row * (cellH + pad);
            sctx.drawImage(img, x, y, cellW, cellH);
            sctx.fillStyle = "rgba(0,0,0,0.72)";
            sctx.fillRect(x + 6, y + cellH - 24, 68, 18);
            sctx.fillStyle = "#ffffff";
            sctx.font = "bold 11px monospace";
            sctx.fillText(formatTimecode(extracted[i].timeSec), x + 10, y + cellH - 11);
          }
          const sheetBlob = await new Promise<Blob | null>((r) => sheet.toBlob(r, "image/png"));
          if (sheetBlob) setSheetUrl(URL.createObjectURL(sheetBlob));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to extract video frames.");
    } finally {
      setProcessing(false);
    }
  };

  /**
   * Real browser-local Canvas + MediaRecorder video re-encoding pipeline.
   * Handles trim, crop, resize, compress, mute, rotate/flip, speed, and format conversion.
   */
  const processVideoPipeline = async () => {
    if (!videoUrl || !meta) return;
    if (typeof MediaRecorder === "undefined") {
      setError("MediaRecorder API is not supported in this browser.");
      return;
    }
    if (tool.slug === "video-trim" && trimEnd <= trimStart) {
      setError("End time must be greater than start time.");
      return;
    }

    setProcessing(true);
    setError("");
    clearOutputs();

    let audioCtx: AudioContext | null = null;
    try {
      const video = document.createElement("video");
      video.src = videoUrl;
      video.playsInline = true;
      video.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve();
        video.onerror = () => reject(new Error("Could not decode video for processing."));
      });

      const keepAudio = tool.slug !== "mute-video" && (tool.slug !== "video-speed" || (videoSpeed >= 0.5 && videoSpeed <= 2));
      const startSec = tool.slug === "video-trim" ? trimStart : 0;
      const endSec = tool.slug === "video-trim" ? Math.min(meta.duration, trimEnd) : meta.duration;
      const rate = tool.slug === "video-speed" ? videoSpeed : 1;

      // Compute output canvas geometry
      let outW = meta.width;
      let outH = meta.height;
      let sx = 0, sy = 0, sw = meta.width, sh = meta.height;

      if (tool.slug === "video-crop") {
        sx = Math.max(0, Math.min(meta.width - 16, cropX));
        sy = Math.max(0, Math.min(meta.height - 16, cropY));
        sw = Math.max(16, Math.min(meta.width - sx, cropW));
        sh = Math.max(16, Math.min(meta.height - sy, cropH));
        outW = sw;
        outH = sh;
      } else if (tool.slug === "video-resize") {
        outW = Math.max(64, Math.min(3840, resizeW));
        outH = Math.max(64, Math.min(2160, resizeH));
      } else if (tool.slug === "video-compress") {
        outW = Math.max(160, Math.round(meta.width * compressScale));
        outH = Math.max(120, Math.round(meta.height * compressScale));
      } else if (tool.slug === "video-rotate" && (rotationDeg === 90 || rotationDeg === 270)) {
        outW = meta.height;
        outH = meta.width;
      }

      // Ensure even dimensions for hardware/VP9 codecs
      outW = Math.max(2, outW - (outW % 2));
      outH = Math.max(2, outH - (outH % 2));

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable.");

      const canvasStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      if (keepAudio) {
        try {
          const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          audioCtx = new AudioCtx();
          const source = audioCtx.createMediaElementSource(video);
          const dest = audioCtx.createMediaStreamDestination();
          source.connect(dest);
          dest.stream.getAudioTracks().forEach((t) => tracks.push(t));
        } catch {
          // Video may have no audio track; continue video-only
        }
      } else {
        video.muted = true;
      }

      const combinedStream = new MediaStream(tracks);
      const chosenMime =
        tool.slug === "video-converter"
          ? activeCodecMime
          : supportedCodecs[0]?.mime || "";

      const recorderOptions: MediaRecorderOptions = {};
      if (chosenMime && MediaRecorder.isTypeSupported(chosenMime)) {
        recorderOptions.mimeType = chosenMime;
      }
      if (tool.slug === "video-compress") {
        recorderOptions.videoBitsPerSecond = bitrateKbps * 1000;
      }

      const recorder = new MediaRecorder(combinedStream, recorderOptions);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: recorder.mimeType || chosenMime || "video/webm" }));
        };
      });

      await seekVideoTo(video, startSec);
      video.playbackRate = rate;
      recorder.start(200);
      await video.play();

      let stopped = false;
      const renderLoop = () => {
        if (stopped) return;
        ctx.save();
        ctx.clearRect(0, 0, outW, outH);
        if (tool.slug === "video-rotate") {
          ctx.translate(outW / 2, outH / 2);
          ctx.rotate((rotationDeg * Math.PI) / 180);
          ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
          const drawW = rotationDeg === 90 || rotationDeg === 270 ? outH : outW;
          const drawH = rotationDeg === 90 || rotationDeg === 270 ? outW : outH;
          ctx.drawImage(video, -drawW / 2, -drawH / 2, drawW, drawH);
        } else {
          ctx.drawImage(video, sx, sy, sw, sh, 0, 0, outW, outH);
        }
        ctx.restore();

        const pct = Math.min(99, Math.round(((video.currentTime - startSec) / Math.max(0.1, endSec - startSec)) * 100));
        setProgress(Math.max(0, pct));

        if (video.ended || video.currentTime >= endSec - 0.03) {
          stopped = true;
          video.pause();
          if (recorder.state !== "inactive") recorder.stop();
          return;
        }
        requestAnimationFrame(renderLoop);
      };
      requestAnimationFrame(renderLoop);

      const blob = await recordingDone;
      tracks.forEach((t) => t.stop());
      const outExt = blob.type.includes("mp4") ? "mp4" : "webm";
      const baseName = meta.name.replace(/\.[^.]+$/, "");
      setOutputUrl(URL.createObjectURL(blob));
      setOutputName(`${baseName}-${tool.slug}.${outExt}`);
      setOutputSize(blob.size);
      setProgress(100);

      const deltaPct = meta.size > 0 ? Math.round(((blob.size - meta.size) / meta.size) * 100) : 0;
      setOutputSummary(
        `Encoded ${outW}×${outH} ${outExt.toUpperCase()} (${formatBytes(blob.size)}, ${deltaPct >= 0 ? `+${deltaPct}%` : `${deltaPct}%`} vs original).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video processing failed.");
    } finally {
      if (audioCtx) await audioCtx.close().catch(() => {});
      setProcessing(false);
    }
  };

  const downloadFramesZip = async () => {
    if (!frames.length) return;
    const zip = new JSZip();
    const ext = frameFormat === "image/png" ? "png" : "jpg";
    frames.forEach((frame) => {
      zip.file(`frame-${String(frame.index).padStart(3, "0")}.${ext}`, frame.blob);
    });
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(meta?.name || "video").replace(/\.[^.]+$/, "")}-frames.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const copyMetadataJson = async () => {
    if (!meta) return;
    await navigator.clipboard.writeText(JSON.stringify(meta, null, 2));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const isInspector = tool.slug === "video-inspector";
  const isFrames = tool.slug === "video-frames" || tool.slug === "video-thumbnails";

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Select a video file</span>
        <button
          type="button"
          onClick={reset}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <RotateCcw size={13} /> Reset
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="video/*,.mp4,.webm,.mov,.ogg"
        onChange={(e) => handleSelected(e.target.files)}
        className="hidden"
      />

      <div
        onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleSelected(e.dataTransfer.files); }}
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
          {processing ? <LoaderCircle className="animate-spin" size={22} /> : meta ? <Film size={22} /> : <Upload size={22} />}
          <span className="mt-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {meta ? `${meta.name} (${meta.width}×${meta.height} · ${formatBytes(meta.size)})` : "Drop a video file here or click to browse"}
          </span>
          <span className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Processed locally in browser memory — never uploaded
          </span>
        </button>
      </div>

      {error && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {meta && videoUrl && (
        <div className="mt-6 space-y-5">
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-black dark:border-zinc-800">
            <video
              ref={previewVideoRef}
              controls
              src={videoUrl}
              className="mx-auto max-h-80 w-full object-contain"
              style={
                tool.slug === "video-rotate"
                  ? { transform: `rotate(${rotationDeg}deg) scale(${flipH ? -1 : 1}, ${flipV ? -1 : 1})` }
                  : undefined
              }
            />
          </div>

          {isInspector && (
            <div className="space-y-4">
              <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  { label: "Filename", value: meta.name },
                  { label: "Container signature", value: meta.signature.container },
                  { label: "Resolution", value: `${meta.width} × ${meta.height} px` },
                  { label: "Aspect ratio", value: meta.aspectRatio },
                  { label: "Duration", value: `${formatTimecode(meta.duration)} (${meta.duration.toFixed(2)}s)` },
                  { label: "File size", value: `${formatBytes(meta.size)} (${meta.size.toLocaleString()} bytes)` },
                  { label: "Estimated bitrate", value: `${meta.bitrateKbps.toLocaleString()} kbps` },
                  { label: "Declared MIME", value: meta.mime },
                  { label: "Magic header hex", value: meta.signature.signatureHex },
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
                {copied ? "Copied JSON" : "Copy metadata JSON"}
              </button>
            </div>
          )}

          {tool.slug === "video-frames" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Number of evenly spaced frames (1–60)
                <input type="number" min={1} max={60} value={frameCount} onChange={(e) => setFrameCount(Math.max(1, Math.min(60, Number(e.target.value) || 8)))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Output image format
                <select value={frameFormat} onChange={(e) => setFrameFormat(e.target.value as "image/png" | "image/jpeg")} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                  <option value="image/jpeg">JPEG (smaller)</option>
                  <option value="image/png">PNG (lossless)</option>
                </select>
              </label>
            </div>
          )}

          {tool.slug === "video-thumbnails" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Columns (2–5)
                <input type="number" min={2} max={5} value={gridCols} onChange={(e) => setGridCols(Math.max(2, Math.min(5, Number(e.target.value) || 3)))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Rows (2–5)
                <input type="number" min={2} max={5} value={gridRows} onChange={(e) => setGridRows(Math.max(2, Math.min(5, Number(e.target.value) || 3)))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
            </div>
          )}

          {tool.slug === "video-trim" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Start time (seconds)
                <input type="number" min={0} max={meta.duration} step={0.1} value={trimStart} onChange={(e) => setTrimStart(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                End time (seconds)
                <input type="number" min={0.2} max={meta.duration} step={0.1} value={trimEnd} onChange={(e) => setTrimEnd(Math.min(meta.duration, Number(e.target.value) || meta.duration))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
            </div>
          )}

          {tool.slug === "video-crop" && (
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Left X (px)
                <input type="number" min={0} max={meta.width - 16} value={cropX} onChange={(e) => setCropX(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Top Y (px)
                <input type="number" min={0} max={meta.height - 16} value={cropY} onChange={(e) => setCropY(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Crop Width (px)
                <input type="number" min={16} max={meta.width} value={cropW} onChange={(e) => setCropW(Math.max(16, Number(e.target.value) || meta.width))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Crop Height (px)
                <input type="number" min={16} max={meta.height} value={cropH} onChange={(e) => setCropH(Math.max(16, Number(e.target.value) || meta.height))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
            </div>
          )}

          {tool.slug === "video-resize" && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {[
                  { label: "1080p", w: 1920 },
                  { label: "720p", w: 1280 },
                  { label: "480p", w: 854 },
                  { label: "360p", w: 640 },
                ].map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setResizeW(p.w);
                      setResizeH(Math.round((meta.height / Math.max(1, meta.width)) * p.w));
                    }}
                    className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Width (px)
                  <input
                    type="number"
                    min={64}
                    max={3840}
                    value={resizeW}
                    onChange={(e) => {
                      const w = Math.max(64, Number(e.target.value) || 640);
                      setResizeW(w);
                      if (lockAspect) setResizeH(Math.round((meta.height / Math.max(1, meta.width)) * w));
                    }}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </label>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Height (px)
                  <input
                    type="number"
                    min={64}
                    max={2160}
                    value={resizeH}
                    onChange={(e) => {
                      const h = Math.max(64, Number(e.target.value) || 360);
                      setResizeH(h);
                      if (lockAspect) setResizeW(Math.round((meta.width / Math.max(1, meta.height)) * h));
                    }}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </label>
                <label className="flex items-center gap-2 self-end pb-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <input type="checkbox" checked={lockAspect} onChange={(e) => setLockAspect(e.target.checked)} className="size-4 accent-blue-600" />
                  Lock aspect ratio
                </label>
              </div>
            </div>
          )}

          {tool.slug === "video-compress" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Target video bitrate: <span className="font-mono text-zinc-950 dark:text-white">{bitrateKbps} kbps</span>
                <input type="range" min={250} max={4000} step={50} value={bitrateKbps} onChange={(e) => setBitrateKbps(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
              </label>
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Resolution scale
                <select value={compressScale} onChange={(e) => setCompressScale(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                  <option value={1}>100% (Original resolution)</option>
                  <option value={0.75}>75% scale</option>
                  <option value={0.5}>50% scale (smallest)</option>
                </select>
              </label>
            </div>
          )}

          {tool.slug === "video-rotate" && (
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex gap-1.5">
                {([0, 90, 180, 270] as const).map((deg) => (
                  <button
                    key={deg}
                    type="button"
                    onClick={() => setRotationDeg(deg)}
                    className={`rounded-lg px-3 py-2 font-mono text-xs font-semibold ${
                      rotationDeg === deg
                        ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                        : "border border-zinc-200 dark:border-zinc-700"
                    }`}
                  >
                    {deg}°
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <input type="checkbox" checked={flipH} onChange={(e) => setFlipH(e.target.checked)} className="size-4 accent-blue-600" />
                Flip horizontal
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                <input type="checkbox" checked={flipV} onChange={(e) => setFlipV(e.target.checked)} className="size-4 accent-blue-600" />
                Flip vertical
              </label>
            </div>
          )}

          {tool.slug === "video-speed" && (
            <label className="block max-w-md text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Playback speed: <span className="font-mono text-zinc-950 dark:text-white">{videoSpeed.toFixed(2)}×</span>
              <input type="range" min={0.25} max={4} step={0.25} value={videoSpeed} onChange={(e) => setVideoSpeed(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
            </label>
          )}

          {tool.slug === "video-converter" && (
            <label className="block max-w-md text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Target browser-supported container / codec
              <select
                value={activeCodecMime}
                onChange={(e) => setSelectedCodec(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                {supportedCodecs.map((c) => (
                  <option key={c.mime} value={c.mime}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}

          {!isInspector && (
            <div className="space-y-2">
              <button
                type="button"
                onClick={isFrames ? extractFramesOrSheet : processVideoPipeline}
                disabled={processing}
                className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950"
              >
                {processing ? <LoaderCircle size={15} className="animate-spin" /> : null}
                {processing
                  ? `Processing (${progress}%)...`
                  : isFrames
                    ? tool.slug === "video-thumbnails"
                      ? "Generate Contact Sheet & Thumbnails"
                      : "Extract Frames"
                    : "Process & Export Video"}
              </button>
              {processing && (
                <div className="h-2 max-w-md overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div className="h-full bg-blue-600 transition-all" style={{ width: `${progress}%` }} />
                </div>
              )}
            </div>
          )}

          {/* Contact Sheet Result */}
          {sheetUrl && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
              <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">Thumbnail contact sheet ready</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={sheetUrl} alt="Video thumbnail contact sheet" className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800" />
              <a
                href={sheetUrl}
                download={`${meta.name.replace(/\.[^.]+$/, "")}-contact-sheet.png`}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                <Download size={15} /> Download Contact Sheet PNG
              </a>
            </div>
          )}

          {/* Extracted Video Frames Grid */}
          {frames.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{frames.length} extracted frames</p>
                <button
                  type="button"
                  onClick={downloadFramesZip}
                  className="flex h-9 items-center gap-2 rounded-lg bg-zinc-950 px-4 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
                >
                  <Download size={13} /> Download All as ZIP
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {frames.map((frame) => (
                  <div key={frame.index} className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={frame.url} alt={`Frame at ${formatTimecode(frame.timeSec)}`} className="aspect-video w-full object-cover" />
                    <div className="flex items-center justify-between px-3 py-2 text-xs">
                      <span className="font-mono text-zinc-500">{formatTimecode(frame.timeSec)}</span>
                      <a
                        href={frame.url}
                        download={`frame-${String(frame.index).padStart(3, "0")}.${frameFormat === "image/png" ? "png" : "jpg"}`}
                        className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Download
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Encoded Video Output */}
          {outputUrl && (
            <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                <span>{outputSummary}</span>
                <span className="font-mono tabular-nums">{formatBytes(outputSize)}</span>
              </div>
              <video controls src={outputUrl} className="max-h-80 w-full rounded-lg bg-black" />
              <a
                href={outputUrl}
                download={outputName}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                <Download size={15} /> Download {outputName}
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
