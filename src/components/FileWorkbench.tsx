"use client";

import { useRef, useState } from "react";
import { AlertCircle, Check, Copy, Download, FileArchive, LoaderCircle, RotateCcw, Upload } from "lucide-react";
import JSZip from "jszip";
import type { Tool } from "@/lib/tools";
import { copyToClipboard } from "@/lib/clipboard";

type ZipEntryInfo = { name: string; dir: boolean; size: number; compressed: number };
type FileInspection = {
  name: string;
  size: number;
  mime: string;
  lastModified: string;
  magicSignature: string;
  detectedType: string;
  sha256: string;
  hashes?: Record<string, string>;
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(2)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function detectMagicType(bytes: Uint8Array): { sig: string; type: string } {
  const hex = Array.from(bytes.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join(" ").toUpperCase();
  if (hex.startsWith("89 50 4E 47")) return { sig: hex, type: "PNG Image (image/png)" };
  if (hex.startsWith("FF D8 FF")) return { sig: hex, type: "JPEG Image (image/jpeg)" };
  if (hex.startsWith("47 49 46 38")) return { sig: hex, type: "GIF Image (image/gif)" };
  if (hex.startsWith("52 49 46 46") && hex.includes("57 45 42 50")) return { sig: hex, type: "WebP Image (image/webp)" };
  if (hex.startsWith("25 50 44 46")) return { sig: hex, type: "PDF Document (application/pdf)" };
  if (hex.startsWith("50 4B 03 04")) return { sig: hex, type: "ZIP / Office Archive (application/zip)" };
  if (hex.startsWith("1F 8B")) return { sig: hex, type: "GZIP Archive (application/gzip)" };
  if (hex.startsWith("49 44 33") || hex.startsWith("FF FB")) return { sig: hex, type: "MP3 Audio (audio/mpeg)" };
  if (hex.startsWith("00 00 00") && hex.includes("66 74 79 70")) return { sig: hex, type: "MP4 / ISO Base Media" };
  return { sig: hex || "(empty)", type: "Plain text or unrecognized binary signature" };
}

async function hashBuffer(buffer: ArrayBuffer, alg: "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512") {
  const digest = await crypto.subtle.digest(alg, buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function FileWorkbench({ tool }: { tool: Tool }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [zipEntries, setZipEntries] = useState<ZipEntryInfo[]>([]);
  const [loadedZip, setLoadedZip] = useState<JSZip | null>(null);
  const [archiveName, setArchiveName] = useState("allkit-archive.zip");
  const [inspection, setInspection] = useState<FileInspection | null>(null);

  const isZipInspect = tool.slug === "zip-tool" || tool.slug === "zip-browser";
  const isZipCreate = tool.slug === "zip-create";
  const isSizeAnalyzer = tool.slug === "file-size-analyzer";
  const isHash = tool.slug === "file-hash";

  const copyValue = async (key: string, value: string) => {
    await copyToClipboard(value);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(""), 1500);
  };

  const reset = () => {
    setFiles([]);
    setZipEntries([]);
    setLoadedZip(null);
    setInspection(null);
    setError("");
  };

  const handleSelected = async (list: FileList | null) => {
    if (!list?.length) return;
    const picked = Array.from(list);
    setError("");
    setFiles(picked);
    setZipEntries([]);
    setLoadedZip(null);
    setInspection(null);

    if (isZipInspect) {
      setLoading(true);
      try {
        const zip = await JSZip.loadAsync(picked[0]);
        const entries: ZipEntryInfo[] = [];
        zip.forEach((relPath, entry) => {
          const internal = entry as unknown as { _data?: { uncompressedSize?: number; compressedSize?: number } };
          entries.push({
            name: relPath,
            dir: entry.dir,
            size: internal._data?.uncompressedSize ?? 0,
            compressed: internal._data?.compressedSize ?? 0,
          });
        });
        setLoadedZip(zip);
        setZipEntries(entries);
      } catch {
        setError("Could not read this file as a valid ZIP archive.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!isZipCreate && !isSizeAnalyzer) {
      setLoading(true);
      try {
        const file = picked[0];
        const buffer = await file.arrayBuffer();
        const magic = detectMagicType(new Uint8Array(buffer.slice(0, 16)));
        const sha256 = await hashBuffer(buffer, "SHA-256");
        const hashes: Record<string, string> = { "SHA-256": sha256 };
        if (isHash) {
          hashes["SHA-1"] = await hashBuffer(buffer, "SHA-1");
          hashes["SHA-384"] = await hashBuffer(buffer, "SHA-384");
          hashes["SHA-512"] = await hashBuffer(buffer, "SHA-512");
        }
        setInspection({
          name: file.name,
          size: file.size,
          mime: file.type || "application/octet-stream",
          lastModified: new Date(file.lastModified).toISOString(),
          magicSignature: magic.sig,
          detectedType: magic.type,
          sha256,
          hashes,
        });
      } catch {
        setError("Failed to inspect file locally.");
      } finally {
        setLoading(false);
      }
    }
  };

  const createZipArchive = async () => {
    if (!files.length) {
      setError("Add one or more files first.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const zip = new JSZip();
      files.forEach((file) => zip.file(file.name, file));
      const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      triggerDownload(blob, archiveName.endsWith(".zip") ? archiveName : `${archiveName}.zip`);
    } catch {
      setError("Could not build ZIP archive.");
    } finally {
      setLoading(false);
    }
  };

  const extractSingleEntry = async (entryName: string) => {
    if (!loadedZip) return;
    const entry = loadedZip.file(entryName);
    if (!entry) return;
    const blob = await entry.async("blob");
    const baseName = entryName.split("/").pop() || entryName;
    triggerDownload(blob, baseName);
  };

  const totalSize = files.reduce((sum, f) => sum + f.size, 0);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
          {isZipInspect ? "Select ZIP archive" : isZipCreate || isSizeAnalyzer ? "Select files" : "Select a file"}
        </span>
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
        accept={isZipInspect ? ".zip,application/zip" : undefined}
        multiple={isZipCreate || isSizeAnalyzer}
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
          className={`flex h-36 w-full flex-col items-center justify-center rounded-xl border border-dashed transition ${
            dragging
              ? "border-blue-500 bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300"
              : "border-zinc-300 bg-zinc-50 text-zinc-600 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:border-zinc-600"
          }`}
        >
          {loading ? <LoaderCircle className="animate-spin" size={22} /> : isZipInspect || isZipCreate ? <FileArchive size={22} /> : <Upload size={22} />}
          <span className="mt-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {files.length ? `${files.length} file${files.length > 1 ? "s" : ""} loaded (${formatBytes(totalSize)})` : "Drop files here or click to browse"}
          </span>
          <span className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Processed locally inside your browser</span>
        </button>
      </div>

      {error && (
        <p className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}

      {isZipCreate && files.length > 0 && (
        <div className="mt-5 space-y-4">
          <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {files.map((file, idx) => (
              <div key={`${file.name}-${idx}`} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">{file.name}</span>
                <span className="ml-4 shrink-0 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">{formatBytes(file.size)}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="flex-1 text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Archive filename
              <input
                value={archiveName}
                onChange={(e) => setArchiveName(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            </label>
            <button
              type="button"
              onClick={createZipArchive}
              disabled={loading}
              className="flex h-10 items-center justify-center gap-2 self-end rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <Download size={15} /> Build & Download ZIP
            </button>
          </div>
        </div>
      )}

      {isZipInspect && zipEntries.length > 0 && (
        <div className="mt-5">
          <p className="mb-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
            {zipEntries.filter((e) => !e.dir).length} files in archive
          </p>
          <div className="max-h-96 overflow-y-auto divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {zipEntries.map((entry) => (
              <div key={entry.name} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                <span className="truncate font-mono text-xs text-zinc-800 dark:text-zinc-200">{entry.name}</span>
                <div className="flex shrink-0 items-center gap-3">
                  {!entry.dir && (
                    <>
                      <span className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">{formatBytes(entry.size)}</span>
                      <button
                        type="button"
                        onClick={() => extractSingleEntry(entry.name)}
                        className="flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        <Download size={12} /> Extract
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {isSizeAnalyzer && files.length > 0 && (
        <div className="mt-5 space-y-3">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold text-zinc-800 dark:text-zinc-200">Total across {files.length} files</span>
            <span className="font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-100">{formatBytes(totalSize)}</span>
          </div>
          <div className="space-y-2.5">
            {[...files].sort((a, b) => b.size - a.size).map((file, idx) => {
              const pct = totalSize > 0 ? (file.size / totalSize) * 100 : 0;
              return (
                <div key={`${file.name}-${idx}`} className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">{file.name}</span>
                    <span className="ml-3 shrink-0 font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {formatBytes(file.size)} ({pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.max(2, pct)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {inspection && (
        <div className="mt-5 space-y-4">
          <dl className="grid gap-3 sm:grid-cols-2">
            {[
              { label: "Filename", value: inspection.name },
              { label: "File size", value: `${formatBytes(inspection.size)} (${inspection.size.toLocaleString()} bytes)` },
              { label: "Declared MIME", value: inspection.mime },
              { label: "Magic-byte detection", value: inspection.detectedType },
              { label: "Header hex bytes", value: inspection.magicSignature },
              { label: "Last modified", value: inspection.lastModified },
            ].map((row) => (
              <div key={row.label} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{row.label}</dt>
                <dd className="mt-1 break-all font-mono text-xs text-zinc-900 dark:text-zinc-100">{row.value}</dd>
              </div>
            ))}
          </dl>

          {inspection.hashes && (
            <div className="space-y-2">
              {Object.entries(inspection.hashes).map(([alg, digest]) => (
                <div key={alg} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">{alg}</p>
                    <p className="mt-0.5 break-all font-mono text-xs text-zinc-900 dark:text-zinc-100">{digest}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyValue(alg, digest)}
                    className="flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    {copiedKey === alg ? <Check size={13} /> : <Copy size={13} />} {copiedKey === alg ? "Copied" : "Copy"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
