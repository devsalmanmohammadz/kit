"use client";

import { useMemo, useState } from "react";
import JSZip from "jszip";
import { Check, CheckCircle2, Copy, Download, FolderOpen, Lock, ShieldAlert, Unlock, Upload } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  applyBatchRenameRules,
  compareByteArrays,
  decryptFileAesGcm,
  decryptTextAesGcm,
  encryptFileAesGcm,
  encryptTextAesGcm,
  groupDuplicateEntries,
  sha256Hex,
  summarizeFolderEntries,
  type FileHashEntry,
} from "@/lib/engines/security-files";

export const FILES_SECURITY_SLUGS = new Set([
  "batch-rename",
  "duplicate-files",
  "file-compare",
  "folder-inspector",
  "encrypt-file",
  "decrypt-file",
  "encrypt-text",
  "decrypt-text",
]);

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const TEXTAREA_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

function fmtBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      disabled={!text}
      onClick={async () => {
        if (!text) return;
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      }}
      className={`${SECONDARY_BTN} disabled:opacity-40`}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : label}
    </button>
  );
}

export default function FilesSecurityWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "batch-rename":
      return <BatchRenameTool />;
    case "duplicate-files":
      return <DuplicateFilesTool />;
    case "file-compare":
      return <FileCompareTool />;
    case "folder-inspector":
      return <FolderInspectorTool />;
    case "encrypt-file":
      return <FileCryptoTool mode="encrypt" />;
    case "decrypt-file":
      return <FileCryptoTool mode="decrypt" />;
    case "encrypt-text":
      return <TextCryptoTool mode="encrypt" />;
    case "decrypt-text":
      return <TextCryptoTool mode="decrypt" />;
    default:
      return null;
  }
}

function BatchRenameTool() {
  const [files, setFiles] = useState<File[]>([]);
  const [prefix, setPrefix] = useState("2026_");
  const [suffix, setSuffix] = useState("");
  const [find, setFind] = useState(" ");
  const [replace, setReplace] = useState("-");
  const [caseMode, setCaseMode] = useState<"keep" | "lower" | "upper" | "slug">("lower");
  const [addIndex, setAddIndex] = useState(true);
  const [busy, setBusy] = useState(false);

  const sampleNames = ["IMG 001.jpg", "IMG 002.jpg", "Quarterly Report Final.pdf"];
  const activeNames = files.length > 0 ? files.map((f) => f.name) : sampleNames;
  const renamed = useMemo(
    () => applyBatchRenameRules(activeNames, { prefix, suffix, find, replace, caseMode, addIndex }),
    [activeNames, prefix, suffix, find, replace, caseMode, addIndex],
  );

  const exportZip = async () => {
    if (files.length === 0) return;
    setBusy(true);
    const zip = new JSZip();
    for (let i = 0; i < files.length; i++) {
      zip.file(renamed[i], await files[i].arrayBuffer());
    }
    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(blob, "renamed-files.zip");
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className={`${PRIMARY_BTN} cursor-pointer`}>
          <Upload className="h-4 w-4" /> Select Multiple Files ({files.length})
          <input
            type="file"
            multiple
            className="hidden"
            onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
          />
        </label>
        <button type="button" disabled={files.length === 0 || busy} onClick={exportZip} className={`${PRIMARY_BTN} disabled:opacity-40`}>
          <Download className="h-4 w-4" /> {busy ? "Packing ZIP..." : "Download Renamed ZIP"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <input type="text" value={prefix} onChange={(e) => setPrefix(e.target.value)} placeholder="Prefix" className={`${INPUT_CLS} font-mono text-xs`} />
        <input type="text" value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="Suffix" className={`${INPUT_CLS} font-mono text-xs`} />
        <input type="text" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find text" className={`${INPUT_CLS} font-mono text-xs`} />
        <input type="text" value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="Replace with" className={`${INPUT_CLS} font-mono text-xs`} />
        <select value={caseMode} onChange={(e) => setCaseMode(e.target.value as typeof caseMode)} className={`${INPUT_CLS} text-xs`}>
          <option value="keep">Keep case</option>
          <option value="lower">lowercase</option>
          <option value="upper">UPPERCASE</option>
          <option value="slug">url-slug</option>
        </select>
        <label className="flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 text-xs dark:border-zinc-700">
          <input type="checkbox" checked={addIndex} onChange={(e) => setAddIndex(e.target.checked)} /> Numbering
        </label>
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2">Original {files.length === 0 ? "(Preview)" : ""}</th>
              <th className="px-3 py-2">New Filename</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
            {activeNames.map((orig, i) => (
              <tr key={i} className="bg-white dark:bg-zinc-950">
                <td className="px-3 py-2 text-zinc-500">{orig}</td>
                <td className="px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-400">{renamed[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DuplicateFilesTool() {
  const [entries, setEntries] = useState<FileHashEntry[]>([]);
  const [scanning, setScanning] = useState(false);

  const scanFiles = async (fileList: File[]) => {
    setScanning(true);
    const results: FileHashEntry[] = [];
    for (const f of fileList) {
      const hash = await sha256Hex(new Uint8Array(await f.arrayBuffer()));
      results.push({ name: f.webkitRelativePath || f.name, size: f.size, hash });
    }
    setEntries(results);
    setScanning(false);
  };

  const report = useMemo(() => groupDuplicateEntries(entries), [entries]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className={`${PRIMARY_BTN} cursor-pointer`}>
          <Upload className="h-4 w-4" /> {scanning ? "Hashing with SHA-256..." : "Select Files to Scan"}
          <input type="file" multiple className="hidden" onChange={(e) => scanFiles(Array.from(e.target.files ?? []))} />
        </label>
        <span className="font-mono text-xs text-zinc-500">
          Scanned: {entries.length} · Duplicate groups: {report.groups.length} · Recoverable: {fmtBytes(report.wastedBytes)}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-xs text-zinc-500 dark:border-zinc-700">
          Select multiple files to compute local Web Crypto SHA-256 hashes and identify byte-identical duplicates.
        </div>
      ) : report.groups.length === 0 ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" /> All {entries.length} files have unique SHA-256 hashes — zero duplicates found.
        </div>
      ) : (
        <div className="space-y-3">
          {report.groups.map((g) => (
            <div key={g.hash} className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold">{g.files.length} identical copies ({fmtBytes(g.size)} each)</span>
                <span className="font-mono text-[11px] text-zinc-500">SHA-256: {g.hash.slice(0, 20)}…</span>
              </div>
              <ul className="mt-2 space-y-1 font-mono text-xs">
                {g.files.map((f, i) => <li key={i}>{f.name}</li>)}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function FileCompareTool() {
  const [fileA, setFileA] = useState<File | null>(null);
  const [fileB, setFileB] = useState<File | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof compareByteArrays>> | null>(null);

  const runCompare = async (a: File | null, b: File | null) => {
    if (!a || !b) return;
    const [bufA, bufB] = await Promise.all([a.arrayBuffer(), b.arrayBuffer()]);
    setResult(await compareByteArrays(new Uint8Array(bufA), new Uint8Array(bufB)));
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50/60 p-6 text-center hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950">
          <Upload className="h-5 w-5 text-zinc-400" />
          <span className="mt-2 text-xs font-semibold">{fileA ? `${fileA.name} (${fmtBytes(fileA.size)})` : "Select File A"}</span>
          <input
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFileA(f);
              runCompare(f, fileB);
            }}
          />
        </label>
        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50/60 p-6 text-center hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950">
          <Upload className="h-5 w-5 text-zinc-400" />
          <span className="mt-2 text-xs font-semibold">{fileB ? `${fileB.name} (${fmtBytes(fileB.size)})` : "Select File B"}</span>
          <input
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              setFileB(f);
              runCompare(fileA, f);
            }}
          />
        </label>
      </div>

      {result && (
        <div className={`space-y-3 rounded-xl border p-4 ${result.identical ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/30" : "border-amber-200 bg-amber-50 dark:border-amber-900/50 dark:bg-amber-950/30"}`}>
          <div className="flex items-center gap-2 text-sm font-bold">
            {result.identical ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <ShieldAlert className="h-4 w-4 text-amber-600" />}
            {result.identical ? "Byte-for-Byte Identical" : `Files Differ (${result.diffByteCount.toLocaleString()} differing bytes)`}
          </div>
          <div className="grid gap-2 font-mono text-xs sm:grid-cols-2">
            <div className="break-all">File A SHA-256: {result.hashA}</div>
            <div className="break-all">File B SHA-256: {result.hashB}</div>
            {result.firstDiffOffset !== null && (
              <div>First mismatch offset: 0x{result.firstDiffOffset.toString(16).toUpperCase()} (byte {result.firstDiffOffset})</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function FolderInspectorTool() {
  const [items, setItems] = useState<Array<{ path: string; size: number }>>([]);
  const summary = useMemo(() => summarizeFolderEntries(items), [items]);

  const onFiles = (fileList: FileList | null) => {
    if (!fileList) return;
    setItems(Array.from(fileList).map((f) => ({ path: f.webkitRelativePath || f.name, size: f.size })));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${PRIMARY_BTN} cursor-pointer`}>
          <FolderOpen className="h-4 w-4" /> Inspect Folder
          <input
            type="file"
            multiple
            webkitdirectory=""
            className="hidden"
            onChange={(e) => onFiles(e.target.files)}
          />
        </label>
        <label className={`${SECONDARY_BTN} cursor-pointer`}>
          <Upload className="h-3.5 w-3.5" /> Or Select Multiple Files
          <input type="file" multiple className="hidden" onChange={(e) => onFiles(e.target.files)} />
        </label>
        <span className="ml-auto font-mono text-xs text-zinc-500">
          {summary.totalFiles} files · {fmtBytes(summary.totalBytes)}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-xs text-zinc-500 dark:border-zinc-700">
          Choose a local folder to break down file counts, extension distribution, and largest files — zero uploads.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
                <tr>
                  <th className="px-3 py-2">Extension</th>
                  <th className="px-3 py-2">Files</th>
                  <th className="px-3 py-2">Total Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
                {summary.byExtension.map((row) => (
                  <tr key={row.ext} className="bg-white dark:bg-zinc-950">
                    <td className="px-3 py-1.5 font-semibold">{row.ext}</td>
                    <td className="px-3 py-1.5">{row.count}</td>
                    <td className="px-3 py-1.5">{fmtBytes(row.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="min-w-0 space-y-1.5 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-xs font-semibold">Largest Files</div>
            {summary.largestFiles.map((f, i) => (
              <div key={i} className="flex items-center justify-between gap-2 border-b border-zinc-100 py-1 font-mono text-xs dark:border-zinc-800">
                <span className="truncate">{f.path}</span>
                <span className="shrink-0 text-zinc-500">{fmtBytes(f.size)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function FileCryptoTool({ mode }: { mode: "encrypt" | "decrypt" }) {
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const run = async () => {
    if (!file) {
      setError("Select a file first.");
      return;
    }
    setBusy(true);
    setError("");
    setStatus("");
    const raw = new Uint8Array(await file.arrayBuffer());
    if (mode === "encrypt") {
      const res = await encryptFileAesGcm(raw, { name: file.name, type: file.type }, password);
      if (res.error || !res.bytes) setError(res.error || "Encryption failed.");
      else {
        downloadBlob(new Blob([res.bytes as unknown as BlobPart], { type: "application/octet-stream" }), `${file.name}.enc`);
        setStatus(`Encrypted ${file.name} (${fmtBytes(res.bytes.length)}) with AES-256-GCM + PBKDF2-SHA256.`);
      }
    } else {
      const res = await decryptFileAesGcm(raw, password);
      if (res.error || !res.bytes) setError(res.error || "Decryption failed.");
      else {
        downloadBlob(new Blob([res.bytes as unknown as BlobPart], { type: res.type || "application/octet-stream" }), res.name || "decrypted.bin");
        setStatus(`Restored ${res.name} (${fmtBytes(res.bytes.length)}) and verified GCM authentication tag.`);
      }
    }
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
        Uses browser-native <strong className="text-zinc-900 dark:text-zinc-100">Web Crypto AES-256-GCM</strong> with PBKDF2-SHA256 (250,000 iterations), random 128-bit salt, and 96-bit nonce. Passwords and files never leave your device.
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className={`${SECONDARY_BTN} cursor-pointer py-2`}>
          <Upload className="h-4 w-4" /> {file ? `${file.name} (${fmtBytes(file.size)})` : mode === "encrypt" ? "Choose File to Encrypt" : "Choose .enc File"}
          <input type="file" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Encryption password"
          className={`${INPUT_CLS} flex-1`}
        />
        <button type="button" onClick={run} disabled={busy} className={PRIMARY_BTN}>
          {mode === "encrypt" ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
          {busy ? "Processing..." : mode === "encrypt" ? "Encrypt & Download .enc" : "Decrypt & Restore File"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}
      {status && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" /> {status}
        </div>
      )}
    </div>
  );
}

function TextCryptoTool({ mode }: { mode: "encrypt" | "decrypt" }) {
  const [input, setInput] = useState(mode === "encrypt" ? "Meet at 14:00 UTC — bring the deployment keys." : "");
  const [password, setPassword] = useState("allkit-passphrase");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    setError("");
    const res = mode === "encrypt" ? await encryptTextAesGcm(input, password) : await decryptTextAesGcm(input, password);
    if (res.error) {
      setError(res.error);
      setOutput("");
    } else {
      setOutput(res.output);
    }
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Passphrase"
          className={`${INPUT_CLS} flex-1`}
        />
        <button type="button" onClick={run} disabled={busy} className={PRIMARY_BTN}>
          {mode === "encrypt" ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
          {busy ? "Working..." : mode === "encrypt" ? "Encrypt (AES-256-GCM)" : "Decrypt Message"}
        </button>
        <CopyButton text={output} label="Copy Output" />
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">
            {mode === "encrypt" ? "Plaintext Message" : "Encrypted Payload (ALLKIT1....)"}
          </label>
          <textarea rows={9} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">
            {mode === "encrypt" ? "Authenticated Ciphertext (Base64)" : "Decrypted Plaintext"}
          </label>
          <pre className={`${TEXTAREA_CLS} min-h-[14rem] max-w-full overflow-x-auto whitespace-pre-wrap break-all`}>
            {output || "—"}
          </pre>
        </div>
      </div>
    </div>
  );
}
