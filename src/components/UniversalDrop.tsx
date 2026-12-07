"use client";

import { useState } from "react";
import Link from "next/link";
import { FileUp, X } from "lucide-react";
import { tools } from "@/lib/tools";

type Detection = { label: string; matches: typeof tools };

function detectFile(file: File): Detection {
  const name = file.name.toLowerCase();
  if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|avif|svg|bmp|ico)$/i.test(name)) {
    return { label: "Image", matches: tools.filter((tool) => tool.category === "Images").slice(0, 6) };
  }
  if (file.type === "application/pdf" || name.endsWith(".pdf")) {
    return { label: "PDF", matches: tools.filter((tool) => tool.category === "PDF").slice(0, 6) };
  }
  if (file.type.includes("zip") || name.endsWith(".zip")) {
    return { label: "ZIP", matches: tools.filter((tool) => tool.category === "Files").slice(0, 6) };
  }
  if (name.endsWith(".csv")) {
    return { label: "CSV", matches: tools.filter((tool) => ["csv-studio", "csv-analyzer", "csv-cleaner", "csv-to-json"].includes(tool.slug)).slice(0, 6) };
  }
  if (name.endsWith(".json")) {
    return { label: "JSON", matches: tools.filter((tool) => ["json-studio", "json-formatter", "json-validator"].includes(tool.slug)).slice(0, 6) };
  }
  if (file.type.startsWith("audio/") || /\.(wav|mp3|m4a|ogg|flac)$/i.test(name)) {
    return { label: "Audio", matches: tools.filter((tool) => tool.category === "Media").slice(0, 6) };
  }
  if (file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv)$/i.test(name)) {
    return { label: "Video", matches: tools.filter((tool) => tool.category === "Media").slice(0, 6) };
  }
  return { label: "File", matches: tools.filter((tool) => tool.category === "Files").slice(0, 6) };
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
      className={`mx-auto mt-5 max-w-xl rounded-xl border border-dashed p-4 text-left transition ${dragging ? "border-blue-500 bg-blue-50" : "border-zinc-300 bg-white"}`}
    >
      <label className="flex cursor-pointer items-center gap-3">
        <input type="file" className="hidden" onChange={(event) => handleFiles(event.target.files)} />
        <div className="grid size-9 place-items-center rounded-lg bg-zinc-100"><FileUp size={17} /></div>
        <div><p className="text-sm font-semibold text-zinc-700">Drop a file or browse</p><p className="text-xs text-zinc-400">Detected locally; never uploaded</p></div>
      </label>
      {detection && (
        <div className="mt-3 border-t border-zinc-100 pt-3">
          <div className="mb-2 flex items-center"><p className="text-xs font-semibold text-zinc-500">{detection.label} tools</p><button onClick={() => setDetection(null)} className="ml-auto text-zinc-400" aria-label="Clear detection"><X size={14} /></button></div>
          <div className="grid gap-2 sm:grid-cols-2">{detection.matches.map((tool) => <Link key={tool.id} href={`/tools/${tool.slug}`} className="rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold text-zinc-700 hover:border-zinc-300">{tool.name}</Link>)}</div>
        </div>
      )}
    </div>
  );
}
