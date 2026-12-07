"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Download,
  Film,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import JSZip from "jszip";
import type { Tool } from "@/lib/tools";
import { decodeGif89a, encodeGif89a, formatTimecode, type GifFrameInput } from "@/lib/engines/gif";

interface ImageFrameItem {
  id: string;
  name: string;
  url: string;
  width: number;
  height: number;
}

interface ExtractedFrameItem {
  index: number;
  delayMs: number;
  url: string;
  blob: Blob;
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
}

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load image."));
    img.src = url;
  });
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("Failed to seek video frame."));
    };
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.currentTime = Math.max(0, Math.min(video.duration || 0, timeSec));
  });
}

export default function MediaGifWorkbench({ tool }: { tool: Tool }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  // Images -> GIF state
  const [imageFrames, setImageFrames] = useState<ImageFrameItem[]>([]);
  const [frameDelayMs, setFrameDelayMs] = useState(250);
  const [outputWidth, setOutputWidth] = useState(400);
  const [loopCount, setLoopCount] = useState(0);

  // GIF -> Frames state
  const [gifMeta, setGifMeta] = useState<{ name: string; width: number; height: number; size: number } | null>(null);
  const [extractedFrames, setExtractedFrames] = useState<ExtractedFrameItem[]>([]);

  // Video -> GIF state
  const [videoUrl, setVideoUrl] = useState("");
  const [videoName, setVideoName] = useState("");
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoStart, setVideoStart] = useState(0);
  const [videoEnd, setVideoEnd] = useState(4);
  const [videoFps, setVideoFps] = useState(8);

  // Encoded GIF output
  const [gifResultUrl, setGifResultUrl] = useState("");
  const [gifResultBytes, setGifResultBytes] = useState(0);
  const [gifResultFrames, setGifResultFrames] = useState(0);

  const isGifFrames = tool.slug === "gif-frames";
  const isVideoToGif = tool.slug === "video-to-gif";
  const isGifMaker = !isGifFrames && !isVideoToGif;

  useEffect(() => {
    return () => {
      if (gifResultUrl) URL.revokeObjectURL(gifResultUrl);
    };
  }, [gifResultUrl]);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  useEffect(() => {
    return () => {
      imageFrames.forEach((f) => URL.revokeObjectURL(f.url));
    };
  }, [imageFrames]);

  useEffect(() => {
    return () => {
      extractedFrames.forEach((f) => URL.revokeObjectURL(f.url));
    };
  }, [extractedFrames]);

  const clearOutput = () => {
    if (gifResultUrl) URL.revokeObjectURL(gifResultUrl);
    setGifResultUrl("");
    setGifResultBytes(0);
    setGifResultFrames(0);
    setProgress(0);
  };

  const reset = () => {
    imageFrames.forEach((f) => URL.revokeObjectURL(f.url));
    extractedFrames.forEach((f) => URL.revokeObjectURL(f.url));
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setImageFrames([]);
    setExtractedFrames([]);
    setGifMeta(null);
    setVideoUrl("");
    setVideoName("");
    setVideoDuration(0);
    clearOutput();
    setError("");
  };

  const handleFiles = async (fileList: File[] | FileList | null) => {
    if (!fileList || !fileList.length) return;
    const picked = Array.from(fileList);
    setError("");
    clearOutput();

    if (isGifMaker) {
      const next: ImageFrameItem[] = [];
      for (const file of picked) {
        if (!file.type.startsWith("image/")) {
          setError("Please select valid image files (PNG, JPEG, WebP, GIF).");
          continue;
        }
        const url = URL.createObjectURL(file);
        try {
          const img = await loadImg(url);
          next.push({
            id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            url,
            width: img.naturalWidth,
            height: img.naturalHeight,
          });
        } catch {
          URL.revokeObjectURL(url);
        }
      }
      if (next.length) setImageFrames((prev) => [...prev, ...next]);
      return;
    }

    if (isGifFrames) {
      const file = picked[0];
      setProcessing(true);
      extractedFrames.forEach((f) => URL.revokeObjectURL(f.url));
      setExtractedFrames([]);
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const decoded = decodeGif89a(bytes);
        setGifMeta({ name: file.name, width: decoded.width, height: decoded.height, size: file.size });
        const canvas = document.createElement("canvas");
        canvas.width = decoded.width;
        canvas.height = decoded.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas context unavailable.");

        const outFrames: ExtractedFrameItem[] = [];
        for (let i = 0; i < decoded.frames.length; i++) {
          const frame = decoded.frames[i];
          const imgData = new ImageData(
            new Uint8ClampedArray(frame.rgba),
            frame.width,
            frame.height,
          );
          ctx.putImageData(imgData, 0, 0);
          const blob = await new Promise<Blob>((resolve, reject) =>
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encode failed"))), "image/png"),
          );
          outFrames.push({
            index: i + 1,
            delayMs: frame.delayMs,
            url: URL.createObjectURL(blob),
            blob,
          });
        }
        setExtractedFrames(outFrames);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not decode this GIF file.");
      } finally {
        setProcessing(false);
      }
      return;
    }

    if (isVideoToGif) {
      const file = picked[0];
      if (!file.type.startsWith("video/")) {
        setError("Select a valid video file (MP4, WebM, MOV).");
        return;
      }
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      const url = URL.createObjectURL(file);
      setVideoUrl(url);
      setVideoName(file.name);
      const probe = document.createElement("video");
      probe.preload = "metadata";
      probe.src = url;
      probe.onloadedmetadata = () => {
        const dur = Number.isFinite(probe.duration) ? probe.duration : 4;
        setVideoDuration(dur);
        setVideoStart(0);
        setVideoEnd(Number(Math.min(dur, 4).toFixed(1)));
      };
      probe.onerror = () => {
        setError("Could not read metadata from this video file.");
      };
    }
  };

  const loadSampleFrames = async () => {
    setError("");
    clearOutput();
    if (isGifFrames) {
      // Synthesize a genuine 4-frame animated GIF in memory and decode it
      const w = 160;
      const h = 100;
      const colors = [
        [37, 99, 235],
        [16, 185, 129],
        [245, 158, 11],
        [239, 68, 68],
      ];
      const frames: GifFrameInput[] = colors.map((rgb, idx) => {
        const rgba = new Uint8ClampedArray(w * h * 4);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const off = (y * w + x) * 4;
            const inBox = x > 20 + idx * 25 && x < 60 + idx * 25 && y > 25 && y < 75;
            rgba[off] = inBox ? 255 : rgb[0];
            rgba[off + 1] = inBox ? 255 : rgb[1];
            rgba[off + 2] = inBox ? 255 : rgb[2];
            rgba[off + 3] = 255;
          }
        }
        return { width: w, height: h, rgba, delayMs: 250 };
      });
      const gifBytes = encodeGif89a(frames);
      const file = new File([gifBytes.buffer as ArrayBuffer], "allkit-sample.gif", { type: "image/gif" });
      await handleFiles([file]);
      return;
    }

    // Create 4 crisp sample PNG frames on Canvas
    const palette = [
      { bg: "#1d4ed8", label: "Frame 1" },
      { bg: "#047857", label: "Frame 2" },
      { bg: "#b45309", label: "Frame 3" },
      { bg: "#7c3aed", label: "Frame 4" },
    ];
    const generated: File[] = [];
    for (let i = 0; i < palette.length; i++) {
      const c = document.createElement("canvas");
      c.width = 360;
      c.height = 220;
      const ctx = c.getContext("2d");
      if (!ctx) continue;
      ctx.fillStyle = palette[i].bg;
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(70 + i * 72, 110, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "bold 24px sans-serif";
      ctx.fillText(palette[i].label, 24, 42);
      const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, "image/png"));
      if (blob) {
        generated.push(new File([blob], `sample-frame-${i + 1}.png`, { type: "image/png" }));
      }
    }
    await handleFiles(generated);
  };

  const buildGifFromImages = async () => {
    if (imageFrames.length < 1) {
      setError("Add at least one image frame.");
      return;
    }
    setProcessing(true);
    setError("");
    clearOutput();
    try {
      const first = await loadImg(imageFrames[0].url);
      const targetW = Math.max(40, Math.min(800, outputWidth));
      const targetH = Math.max(40, Math.round((first.naturalHeight / first.naturalWidth) * targetW));
      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas context unavailable.");

      const gifFrames: GifFrameInput[] = [];
      for (let i = 0; i < imageFrames.length; i++) {
        const img = await loadImg(imageFrames[i].url);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, targetW, targetH);
        const scale = Math.min(targetW / img.naturalWidth, targetH / img.naturalHeight);
        const dw = img.naturalWidth * scale;
        const dh = img.naturalHeight * scale;
        ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        gifFrames.push({
          width: targetW,
          height: targetH,
          rgba: imgData.data,
          delayMs: frameDelayMs,
        });
        setProgress(Math.round(((i + 1) / imageFrames.length) * 85));
      }

      const bytes = encodeGif89a(gifFrames, { loopCount });
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "image/gif" });
      setGifResultUrl(URL.createObjectURL(blob));
      setGifResultBytes(bytes.byteLength);
      setGifResultFrames(gifFrames.length);
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to encode GIF.");
    } finally {
      setProcessing(false);
    }
  };

  const convertVideoToGif = async () => {
    if (!videoUrl) {
      setError("Upload a video first.");
      return;
    }
    if (videoEnd <= videoStart) {
      setError("End time must be greater than start time.");
      return;
    }
    setProcessing(true);
    setError("");
    clearOutput();
    try {
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.src = videoUrl;
      await new Promise<void>((resolve, reject) => {
        video.onloadeddata = () => resolve();
        video.onerror = () => reject(new Error("Could not load video for frame capture."));
      });

      const span = Math.min(15, videoEnd - videoStart);
      const totalFrames = Math.max(2, Math.min(120, Math.round(span * videoFps)));
      const targetW = Math.max(120, Math.min(640, outputWidth));
      const targetH = Math.max(80, Math.round((video.videoHeight / Math.max(1, video.videoWidth)) * targetW));

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) throw new Error("Canvas context unavailable.");

      const delayMs = Math.round(1000 / videoFps);
      const frames: GifFrameInput[] = [];

      for (let i = 0; i < totalFrames; i++) {
        const t = videoStart + (i / totalFrames) * span;
        await seekVideo(video, t);
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const data = ctx.getImageData(0, 0, targetW, targetH);
        frames.push({ width: targetW, height: targetH, rgba: data.data, delayMs });
        setProgress(Math.round(((i + 1) / totalFrames) * 85));
      }

      const bytes = encodeGif89a(frames, { loopCount: 0 });
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "image/gif" });
      setGifResultUrl(URL.createObjectURL(blob));
      setGifResultBytes(bytes.byteLength);
      setGifResultFrames(frames.length);
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to convert video to GIF.");
    } finally {
      setProcessing(false);
    }
  };

  const downloadAllFramesZip = async () => {
    if (!extractedFrames.length) return;
    const zip = new JSZip();
    extractedFrames.forEach((frame) => {
      zip.file(`frame-${String(frame.index).padStart(3, "0")}.png`, frame.blob);
    });
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(gifMeta?.name || "gif").replace(/\.[^.]+$/, "")}-frames.zip`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const moveFrame = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= imageFrames.length) return;
    const copy = [...imageFrames];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    setImageFrames(copy);
  };

  const removeFrame = (id: string) => {
    setImageFrames((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((f) => f.id !== id);
    });
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {isGifFrames
            ? "Select an animated GIF"
            : isVideoToGif
              ? "Select a video file"
              : "Select images for GIF frames"}
        </span>
        <div className="flex items-center gap-2">
          {!isVideoToGif && (
            <button
              type="button"
              onClick={loadSampleFrames}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <Sparkles size={13} /> {isGifFrames ? "Load sample GIF" : "Load sample frames"}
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
        accept={isGifFrames ? ".gif,image/gif" : isVideoToGif ? "video/*" : "image/*"}
        multiple={isGifMaker}
        onChange={(e) => handleFiles(e.target.files)}
        className="hidden"
      />

      <div
        onDragEnter={(e) => { e.preventDefault(); setDragging(true); }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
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
          {processing ? <LoaderCircle className="animate-spin" size={22} /> : isVideoToGif ? <Film size={22} /> : <Upload size={22} />}
          <span className="mt-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {isGifMaker && imageFrames.length
              ? `${imageFrames.length} frame${imageFrames.length > 1 ? "s" : ""} loaded — drop more or click to add`
              : isGifFrames && gifMeta
                ? `${gifMeta.name} (${gifMeta.width}×${gifMeta.height} · ${formatBytes(gifMeta.size)})`
                : isVideoToGif && videoName
                  ? `${videoName} (${formatTimecode(videoDuration)})`
                  : "Drop files here or click to browse"}
          </span>
          <span className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Pure browser-local GIF89a LZW encoding & decoding
          </span>
        </button>
      </div>

      {error && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {/* Images -> GIF Controls */}
      {isGifMaker && imageFrames.length > 0 && (
        <div className="mt-5 space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {imageFrames.map((frame, idx) => (
              <div key={frame.id} className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={frame.url} alt={frame.name} className="h-32 w-full bg-zinc-100 object-contain dark:bg-zinc-900" />
                <div className="flex items-center justify-between px-2.5 py-2 text-xs">
                  <span className="truncate font-mono text-zinc-600 dark:text-zinc-400">#{idx + 1}</span>
                  <div className="flex items-center gap-0.5">
                    <button type="button" onClick={() => moveFrame(idx, -1)} aria-label="Move earlier" className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"><ArrowUp size={12} /></button>
                    <button type="button" onClick={() => moveFrame(idx, 1)} aria-label="Move later" className="rounded p-1 hover:bg-zinc-200 dark:hover:bg-zinc-800"><ArrowDown size={12} /></button>
                    <button type="button" onClick={() => removeFrame(frame.id)} aria-label="Remove frame" className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"><Trash2 size={12} /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Frame delay (ms)
              <input type="number" min={40} max={5000} step={20} value={frameDelayMs} onChange={(e) => setFrameDelayMs(Math.max(40, Number(e.target.value) || 250))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Output width (px)
              <input type="number" min={64} max={800} step={16} value={outputWidth} onChange={(e) => setOutputWidth(Math.max(64, Math.min(800, Number(e.target.value) || 400)))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Looping
              <select value={loopCount} onChange={(e) => setLoopCount(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                <option value={0}>Loop forever</option>
                <option value={1}>Play once</option>
                <option value={3}>Loop 3 times</option>
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={buildGifFromImages}
            disabled={processing}
            className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950"
          >
            {processing ? <LoaderCircle size={15} className="animate-spin" /> : null}
            {processing ? `Encoding GIF (${progress}%)...` : "Generate Animated GIF"}
          </button>
        </div>
      )}

      {/* Video -> GIF Controls */}
      {isVideoToGif && videoUrl && (
        <div className="mt-5 space-y-5">
          <video controls src={videoUrl} className="max-h-72 w-full rounded-xl bg-black" />
          <div className="grid gap-4 sm:grid-cols-4">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Start (s)
              <input type="number" min={0} max={videoDuration} step={0.1} value={videoStart} onChange={(e) => setVideoStart(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              End (s, max 15s clip)
              <input type="number" min={0.2} max={videoDuration} step={0.1} value={videoEnd} onChange={(e) => setVideoEnd(Math.min(videoDuration, Number(e.target.value) || videoDuration))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              FPS (2–15)
              <input type="number" min={2} max={15} value={videoFps} onChange={(e) => setVideoFps(Math.max(2, Math.min(15, Number(e.target.value) || 8)))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Width (px)
              <input type="number" min={160} max={640} step={20} value={outputWidth} onChange={(e) => setOutputWidth(Math.max(160, Math.min(640, Number(e.target.value) || 360)))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
          </div>
          <button
            type="button"
            onClick={convertVideoToGif}
            disabled={processing}
            className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950"
          >
            {processing ? <LoaderCircle size={15} className="animate-spin" /> : null}
            {processing ? `Capturing & encoding (${progress}%)...` : "Convert Video to GIF"}
          </button>
        </div>
      )}

      {/* Encoded GIF Output */}
      {gifResultUrl && (
        <div className="mt-6 space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            <span>Animated GIF generated ({gifResultFrames} frames)</span>
            <span className="font-mono tabular-nums">{formatBytes(gifResultBytes)}</span>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={gifResultUrl} alt="Generated animated GIF" data-testid="gif-output-preview" className="max-h-80 rounded-lg border border-zinc-200 bg-white dark:border-zinc-800" />
          <a
            href={gifResultUrl}
            download={`allkit-${tool.slug}.gif`}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-5 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <Download size={15} /> Download .GIF
          </a>
        </div>
      )}

      {/* Extracted GIF Frames Grid */}
      {isGifFrames && extractedFrames.length > 0 && (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Extracted {extractedFrames.length} frames
            </p>
            <button
              type="button"
              onClick={downloadAllFramesZip}
              className="flex h-9 items-center gap-2 rounded-lg bg-zinc-950 px-4 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
            >
              <Download size={13} /> Download All as ZIP
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {extractedFrames.map((frame) => (
              <div key={frame.index} className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={frame.url} alt={`Frame ${frame.index}`} className="h-32 w-full object-contain bg-zinc-100 dark:bg-zinc-900" />
                <div className="flex items-center justify-between px-3 py-2 text-xs">
                  <span className="font-mono text-zinc-500">#{frame.index} ({frame.delayMs}ms)</span>
                  <a
                    href={frame.url}
                    download={`frame-${String(frame.index).padStart(3, "0")}.png`}
                    className="font-semibold text-blue-600 hover:underline dark:text-blue-400"
                  >
                    PNG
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
