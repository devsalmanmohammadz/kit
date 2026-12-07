"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Check, Copy, Keyboard, RotateCcw, Search, Upload } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  ASCII_TABLE,
  asciiCodesToText,
  codePointsToText,
  decodeBase32,
  encodeBase32,
  inspectUnicodeCharacters,
  octalToText,
  textToAsciiCodes,
  textToCodePoints,
  textToOctal,
  textToUnicodeEscapes,
  unicodeEscapesToText,
} from "@/lib/engines/dev-code";
import { buildHexDump, inspectBytesAtOffset } from "@/lib/engines/dev-network";

export const DEV_ENCODING_INSPECT_SLUGS = new Set([
  "ascii-converter",
  "octal-converter",
  "unicode-converter",
  "code-point-converter",
  "base32-encoder",
  "unicode-inspector",
  "ascii-table",
  "hex-viewer",
  "browser-info",
  "keyboard-tester",
]);

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const TEXTAREA_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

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

export default function DevEncodingAndInspectWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "ascii-converter":
      return (
        <BidirectionalConverter
          samplePlain="ALLKIT 2026!"
          encodeLabel="Text → Decimal ASCII"
          decodeLabel="Decimal ASCII → Text"
          encode={(s) => ({ output: textToAsciiCodes(s) })}
          decode={asciiCodesToText}
        />
      );
    case "octal-converter":
      return (
        <BidirectionalConverter
          samplePlain="Hello Octal"
          encodeLabel="Text → Octal"
          decodeLabel="Octal → Text"
          encode={(s) => ({ output: textToOctal(s) })}
          decode={octalToText}
        />
      );
    case "unicode-converter":
      return <UnicodeEscapeTool />;
    case "code-point-converter":
      return (
        <BidirectionalConverter
          samplePlain="ALLKIT 🚀 café"
          encodeLabel="Text → Code Points (U+XXXX)"
          decodeLabel="Code Points → Text"
          encode={(s) => ({ output: textToCodePoints(s) })}
          decode={codePointsToText}
        />
      );
    case "base32-encoder":
      return <Base32Tool />;
    case "unicode-inspector":
      return <UnicodeInspectorTool />;
    case "ascii-table":
      return <AsciiTableTool />;
    case "hex-viewer":
      return <HexViewerTool />;
    case "browser-info":
      return <BrowserInfoTool />;
    case "keyboard-tester":
      return <KeyboardTesterTool />;
    default:
      return null;
  }
}

function BidirectionalConverter({
  samplePlain,
  encodeLabel,
  decodeLabel,
  encode,
  decode,
}: {
  samplePlain: string;
  encodeLabel: string;
  decodeLabel: string;
  encode: (s: string) => { output: string; error?: string };
  decode: (s: string) => { output: string; error?: string };
}) {
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [input, setInput] = useState(samplePlain);

  const result = useMemo(
    () => (mode === "encode" ? encode(input) : decode(input)),
    [mode, input, encode, decode],
  );

  const swap = () => {
    const next = mode === "encode" ? "decode" : "encode";
    setMode(next);
    if (result.output && !result.error) setInput(result.output);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button type="button" onClick={swap} className={PRIMARY_BTN}>
          <ArrowLeftRight className="h-4 w-4" />
          {mode === "encode" ? encodeLabel : decodeLabel}
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setMode("encode");
              setInput(samplePlain);
            }}
            className={SECONDARY_BTN}
          >
            Sample
          </button>
          <button type="button" onClick={() => setInput("")} className={SECONDARY_BTN}>
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
          <CopyButton text={result.output} />
        </div>
      </div>

      {result.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Input</label>
          <textarea rows={9} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Output</label>
          <pre className={`${TEXTAREA_CLS} min-h-[14rem] max-w-full overflow-x-auto whitespace-pre-wrap break-all`}>
            {result.output || "—"}
          </pre>
        </div>
      </div>
    </div>
  );
}

function UnicodeEscapeTool() {
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [format, setFormat] = useState<"js" | "es6">("js");
  const [input, setInput] = useState("Hello 世界 🚀");

  const result = useMemo(
    () => (mode === "encode" ? { output: textToUnicodeEscapes(input, format) } : unicodeEscapesToText(input)),
    [mode, format, input],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = mode === "encode" ? "decode" : "encode";
              setMode(next);
              if (result.output && !result.error) setInput(result.output);
            }}
            className={PRIMARY_BTN}
          >
            <ArrowLeftRight className="h-4 w-4" />
            {mode === "encode" ? "Text → Unicode Escapes" : "Unicode Escapes → Text"}
          </button>
          {mode === "encode" && (
            <select value={format} onChange={(e) => setFormat(e.target.value as "js" | "es6")} className={INPUT_CLS}>
              <option value="js">UTF-16 (\uXXXX)</option>
              <option value="es6">ES6 (\u&#123;XXXXX&#125;)</option>
            </select>
          )}
        </div>
        <CopyButton text={result.output} />
      </div>

      {result.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Input</label>
          <textarea rows={9} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Output</label>
          <pre className={`${TEXTAREA_CLS} min-h-[14rem] max-w-full overflow-x-auto whitespace-pre-wrap break-all`}>
            {result.output || "—"}
          </pre>
        </div>
      </div>
    </div>
  );
}

function Base32Tool() {
  const [mode, setMode] = useState<"encode" | "decode">("encode");
  const [padding, setPadding] = useState(true);
  const [input, setInput] = useState("foobar");

  const result = useMemo(
    () => (mode === "encode" ? { output: encodeBase32(input, padding) } : decodeBase32(input)),
    [mode, padding, input],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const next = mode === "encode" ? "decode" : "encode";
              setMode(next);
              if (result.output && !result.error) setInput(result.output);
            }}
            className={PRIMARY_BTN}
          >
            <ArrowLeftRight className="h-4 w-4" />
            {mode === "encode" ? "Text → RFC 4648 Base32" : "RFC 4648 Base32 → Text"}
          </button>
          {mode === "encode" && (
            <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
              <input type="checkbox" checked={padding} onChange={(e) => setPadding(e.target.checked)} /> Include &apos;=&apos; padding
            </label>
          )}
        </div>
        <CopyButton text={result.output} />
      </div>

      {result.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Input</label>
          <textarea rows={9} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Output</label>
          <pre className={`${TEXTAREA_CLS} min-h-[14rem] max-w-full overflow-x-auto whitespace-pre-wrap break-all`}>
            {result.output || "—"}
          </pre>
        </div>
      </div>
    </div>
  );
}

function UnicodeInspectorTool() {
  const [text, setText] = useState("ALLKIT café\u00A0🚀\u200B");
  const rows = useMemo(() => inspectUnicodeCharacters(text), [text]);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-500">Inspect Characters ({rows.length} code points)</label>
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={`${INPUT_CLS} w-full font-mono`}
        />
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Glyph</th>
              <th className="px-3 py-2">Code Point</th>
              <th className="px-3 py-2">Decimal</th>
              <th className="px-3 py-2">UTF-8 Hex</th>
              <th className="px-3 py-2">UTF-16</th>
              <th className="px-3 py-2">Category</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
            {rows.map((r, i) => (
              <tr key={i} className="bg-white dark:bg-zinc-950">
                <td className="px-3 py-2 text-zinc-400">{i}</td>
                <td className="px-3 py-2 text-sm font-semibold">{r.display}</td>
                <td className="px-3 py-2 text-blue-700 dark:text-blue-400">{r.codePoint}</td>
                <td className="px-3 py-2">{r.decimal}</td>
                <td className="px-3 py-2">{r.utf8Hex}</td>
                <td className="px-3 py-2">{r.utf16Hex}</td>
                <td className="px-3 py-2 font-sans text-zinc-600 dark:text-zinc-400">{r.category}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AsciiTableTool() {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState("All");
  const categories = ["All", "Control", "Whitespace", "Digit", "Uppercase", "Lowercase", "Punctuation"];

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ASCII_TABLE.filter((r) => {
      if (cat !== "All" && r.category !== cat) return false;
      if (!q) return true;
      return (
        String(r.dec).includes(q) ||
        r.hex.toLowerCase().includes(q) ||
        r.char.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [query, cat]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by decimal, hex, character..."
            className={`${INPUT_CLS} w-full pl-9`}
          />
        </div>
        <select value={cat} onChange={(e) => setCat(e.target.value)} className={INPUT_CLS}>
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <div className="max-h-[28rem] overflow-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2">Dec</th>
              <th className="px-3 py-2">Hex</th>
              <th className="px-3 py-2">Oct</th>
              <th className="px-3 py-2">Binary</th>
              <th className="px-3 py-2">Char</th>
              <th className="px-3 py-2">Category</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
            {rows.map((r) => (
              <tr key={r.dec} className="bg-white hover:bg-zinc-50 dark:bg-zinc-950 dark:hover:bg-zinc-900">
                <td className="px-3 py-1.5">{r.dec}</td>
                <td className="px-3 py-1.5 text-blue-700 dark:text-blue-400">0x{r.hex}</td>
                <td className="px-3 py-1.5">{r.oct}</td>
                <td className="px-3 py-1.5 text-zinc-500">{r.bin}</td>
                <td className="px-3 py-1.5 font-semibold">{r.char}</td>
                <td className="px-3 py-1.5 font-sans text-zinc-500">{r.category}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const SAMPLE_PNG_HEADER = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x00, 0x08, 0x06, 0x00, 0x00, 0x00, 0x5c, 0x72, 0xa8,
]);

function HexViewerTool() {
  const [bytes, setBytes] = useState<Uint8Array>(SAMPLE_PNG_HEADER);
  const [label, setLabel] = useState("sample-png-header.bin");
  const [selectedOffset, setSelectedOffset] = useState(0);

  const dump = useMemo(() => buildHexDump(bytes, 0, 128), [bytes]);
  const inspected = useMemo(() => inspectBytesAtOffset(bytes, selectedOffset), [bytes, selectedOffset]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label className={`${PRIMARY_BTN} cursor-pointer`}>
            <Upload className="h-4 w-4" /> Open Binary File
            <input
              type="file"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const buf = await file.slice(0, 65536).arrayBuffer();
                setBytes(new Uint8Array(buf));
                setLabel(`${file.name} (${file.size.toLocaleString()} B${file.size > 65536 ? ", first 64 KB shown" : ""})`);
                setSelectedOffset(0);
              }}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setBytes(new TextEncoder().encode("ALLKIT Hex Viewer — inspect raw UTF-8 bytes & offsets!"));
              setLabel("utf8-text-sample.txt");
              setSelectedOffset(0);
            }}
            className={SECONDARY_BTN}
          >
            Text Sample
          </button>
          <button
            type="button"
            onClick={() => {
              setBytes(SAMPLE_PNG_HEADER);
              setLabel("sample-png-header.bin");
              setSelectedOffset(0);
            }}
            className={SECONDARY_BTN}
          >
            PNG Header
          </button>
        </div>
        <span className="font-mono text-xs text-zinc-500">{label} · {bytes.length} bytes</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3 font-mono text-xs text-zinc-200 dark:border-zinc-800 lg:col-span-2">
          <div className="space-y-1">
            {dump.map((row, rowIdx) => (
              <div key={row.offset} className="flex items-center gap-3 whitespace-nowrap">
                <span className="text-zinc-500">{row.offset}</span>
                <div className="flex gap-1">
                  {row.hexBytes.map((hex, colIdx) => {
                    const absOff = rowIdx * 16 + colIdx;
                    const active = absOff === selectedOffset;
                    return (
                      <button
                        key={colIdx}
                        type="button"
                        disabled={absOff >= bytes.length}
                        onClick={() => setSelectedOffset(absOff)}
                        className={`rounded px-0.5 ${
                          active
                            ? "bg-blue-500 text-white"
                            : "hover:bg-zinc-800"
                        } ${colIdx === 7 ? "mr-1.5" : ""}`}
                      >
                        {hex}
                      </button>
                    );
                  })}
                </div>
                <span className="border-l border-zinc-800 pl-2 text-emerald-400">{row.ascii}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0 space-y-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
            Offset Inspector (0x{selectedOffset.toString(16).toUpperCase().padStart(4, "0")})
          </div>
          {inspected ? (
            <dl className="space-y-1.5 font-mono text-xs">
              {[
                ["Offset (dec)", inspected.offset],
                ["Binary", inspected.binary],
                ["Uint8", inspected.uint8],
                ["Int8", inspected.int8],
                ["Uint16 LE", inspected.uint16LE ?? "—"],
                ["Uint16 BE", inspected.uint16BE ?? "—"],
                ["Uint32 LE", inspected.uint32LE ?? "—"],
                ["Uint32 BE", inspected.uint32BE ?? "—"],
                ["Float32 LE", inspected.float32LE ?? "—"],
              ].map(([k, v]) => (
                <div key={String(k)} className="flex justify-between border-b border-zinc-100 py-1 dark:border-zinc-800">
                  <dt className="text-zinc-500">{k}</dt>
                  <dd className="font-semibold text-zinc-900 dark:text-zinc-100">{String(v)}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <div className="text-xs text-zinc-500">Click any byte in the hex dump to inspect values.</div>
          )}
        </div>
      </div>
    </div>
  );
}

function BrowserInfoTool() {
  const [info, setInfo] = useState<Record<string, string | number | boolean> | null>(null);

  useEffect(() => {
    const collect = () => {
      const nav = navigator as Navigator & { deviceMemory?: number };
      const canvas = document.createElement("canvas");
      const hasWebgl = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
      setInfo({
        Viewport: `${window.innerWidth} × ${window.innerHeight} px`,
        Screen: `${window.screen.width} × ${window.screen.height} px`,
        DevicePixelRatio: window.devicePixelRatio,
        ColorScheme: window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
        Language: navigator.language,
        Languages: (navigator.languages ?? []).join(", "),
        Timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        Platform: navigator.platform || "N/A",
        HardwareCores: navigator.hardwareConcurrency || 0,
        DeviceMemoryGB: nav.deviceMemory ?? "N/A",
        CookiesEnabled: navigator.cookieEnabled,
        Online: navigator.onLine,
        WebCrypto: Boolean(window.crypto?.subtle),
        WebGL: hasWebgl,
        WebAssembly: typeof WebAssembly === "object",
        UserAgent: navigator.userAgent,
      });
    };
    const id = window.setTimeout(collect, 0);
    window.addEventListener("resize", collect);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("resize", collect);
    };
  }, []);

  const json = info ? JSON.stringify(info, null, 2) : "";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-500">Read locally from browser APIs — nothing is transmitted.</span>
        <CopyButton text={json} label="Copy JSON" />
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {info
          ? Object.entries(info).map(([k, v]) => (
              <div key={k} className="min-w-0 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="text-[11px] font-medium text-zinc-500">{k}</div>
                <div className="mt-1 break-all font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  {String(v)}
                </div>
              </div>
            ))
          : <div className="text-xs text-zinc-500">Collecting browser environment...</div>}
      </div>
    </div>
  );
}

interface KeySnapshot {
  key: string;
  code: string;
  keyCode: number;
  location: number;
  shift: boolean;
  ctrl: boolean;
  alt: boolean;
  meta: boolean;
  repeat: boolean;
}

function KeyboardTesterTool() {
  const [lastKey, setLastKey] = useState<KeySnapshot | null>(null);
  const [history, setHistory] = useState<KeySnapshot[]>([]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      const snap: KeySnapshot = {
        key: e.key === " " ? "Space" : e.key,
        code: e.code,
        keyCode: e.keyCode,
        location: e.location,
        shift: e.shiftKey,
        ctrl: e.ctrlKey,
        alt: e.altKey,
        meta: e.metaKey,
        repeat: e.repeat,
      };
      setLastKey(snap);
      setHistory((prev) => [snap, ...prev].slice(0, 14));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-zinc-50/70 p-8 text-center dark:border-zinc-700 dark:bg-zinc-950">
        {lastKey ? (
          <>
            <div className="rounded-xl border border-zinc-300 bg-white px-6 py-3 font-mono text-3xl font-bold text-zinc-950 shadow-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-white">
              {lastKey.key}
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs font-mono">
              <span className="rounded-md bg-zinc-200 px-2.5 py-1 dark:bg-zinc-800">code: {lastKey.code}</span>
              <span className="rounded-md bg-zinc-200 px-2.5 py-1 dark:bg-zinc-800">keyCode: {lastKey.keyCode}</span>
              <span className="rounded-md bg-zinc-200 px-2.5 py-1 dark:bg-zinc-800">location: {lastKey.location}</span>
              {lastKey.shift && <span className="rounded-md bg-blue-100 px-2 py-1 text-blue-800 dark:bg-blue-950 dark:text-blue-300">Shift</span>}
              {lastKey.ctrl && <span className="rounded-md bg-blue-100 px-2 py-1 text-blue-800 dark:bg-blue-950 dark:text-blue-300">Ctrl</span>}
              {lastKey.alt && <span className="rounded-md bg-blue-100 px-2 py-1 text-blue-800 dark:bg-blue-950 dark:text-blue-300">Alt</span>}
              {lastKey.meta && <span className="rounded-md bg-blue-100 px-2 py-1 text-blue-800 dark:bg-blue-950 dark:text-blue-300">Meta</span>}
            </div>
          </>
        ) : (
          <div className="space-y-2">
            <Keyboard className="mx-auto h-8 w-8 text-zinc-400" />
            <div className="text-sm font-medium text-zinc-700 dark:text-zinc-300">Press any key on your keyboard</div>
            <div className="text-xs text-zinc-500">Inspects KeyboardEvent.key, code, keyCode, location, and modifiers live.</div>
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Recent Keystrokes</span>
            <button type="button" onClick={() => { setHistory([]); setLastKey(null); }} className={SECONDARY_BTN}>
              Clear
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {history.map((h, i) => (
              <span key={i} className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900">
                {h.key} <span className="text-zinc-400">({h.code})</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
