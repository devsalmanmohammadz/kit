"use client";

import { useState } from "react";
import Link from "next/link";
import { FileUp, X } from "lucide-react";
import { readyTools, type Tool } from "@/lib/tools";

type Detection = { label: string; filename: string; matches: Tool[] };

function detectFile(file: File): Detection {
  const name = file.name.toLowerCase();
  if (file.type === "image/gif" || name.endsWith(".gif")) {
    return {
      label: "Animated GIF",
      filename: file.name,
      matches: readyTools.filter((t) => ["gif-frames", "gif-maker", "image-compress", "image-resize"].includes(t.slug)),
    };
  }
  if (file.type.startsWith("audio/") || /\.(wav|mp3|ogg|flac|m4a|aac|opus)$/i.test(name)) {
    return {
      label: "Audio",
      filename: file.name,
      matches: readyTools.filter((t) =>
        ["audio-trimmer", "audio-inspector", "audio-waveform", "audio-spectrogram", "normalize-audio", "audio-converter"].includes(t.slug),
      ),
    };
  }
  if (file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv|avi|ogv)$/i.test(name)) {
    return {
      label: "Video",
      filename: file.name,
      matches: readyTools.filter((t) =>
        ["video-inspector", "video-trim", "video-frames", "video-to-gif", "extract-audio", "video-compress"].includes(t.slug),
      ),
    };
  }
  if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|avif|svg|bmp|ico)$/i.test(name)) {
    return { label: "Image", filename: file.name, matches: readyTools.filter((t) => t.workbench === "image").slice(0, 6) };
  }
  if (file.type === "application/pdf" || name.endsWith(".pdf")) {
    return { label: "PDF", filename: file.name, matches: readyTools.filter((t) => t.workbench === "pdf").slice(0, 6) };
  }
  if (file.type.includes("zip") || name.endsWith(".zip")) {
    return { label: "ZIP Archive", filename: file.name, matches: readyTools.filter((t) => t.workbench === "file").slice(0, 6) };
  }
  if (name.endsWith(".csv") || name.endsWith(".tsv")) {
    return {
      label: "CSV / Tabular",
      filename: file.name,
      matches: readyTools.filter((t) => ["csv-to-json", "csv-analyzer", "csv-cleaner", "csv-to-sql", "csv-to-tsv"].includes(t.slug)),
    };
  }
  if (name.endsWith(".json")) {
    return {
      label: "JSON",
      filename: file.name,
      matches: readyTools.filter((t) => ["json-formatter", "json-validator", "json-minifier", "json-to-csv", "json-to-typescript"].includes(t.slug)),
    };
  }
  return { label: "File", filename: file.name, matches: readyTools.filter((t) => t.workbench === "file").slice(0, 6) };
}

export default function UniversalDrop() {
  const [detection, setDetection] = useState<Detection | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files?.length) return;
    setDetection(detectFile(files[0]));
  };

  return (
    <div
      onDragEnter={(event) => { event.preventDefault(); setDragging(true); }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => { event.preventDefault(); setDragging(false); handleFiles(event.dataTransfer.files); }}
      className={`mx-auto mt-5 max-w-xl rounded-xl border border-dashed p-4 text-left transition ${
        dragging
          ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
          : "border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-900"
      }`}
    >
      <label className="flex cursor-pointer items-center gap-3">
        <input type="file" className="hidden" onChange={(event) => handleFiles(event.target.files)} />
        <div className="grid size-9 place-items-center rounded-lg bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
          <FileUp size={17} />
        </div>
        <div>
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">Drop a file or browse for matching tools</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">Detected locally in your browser; never uploaded</p>
        </div>
      </label>
      {detection && (
        <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="truncate text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              {detection.label} · {detection.filename}
            </p>
            <button type="button" onClick={() => setDetection(null)} className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200" aria-label="Clear file detection">
              <X size={14} />
            </button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {detection.matches.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 transition hover:border-zinc-400 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
              >
                {tool.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
