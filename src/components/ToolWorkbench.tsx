"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { Copy, Download, RotateCcw, Check, AlertCircle } from "lucide-react";
import QRCode from "qrcode";
import type { Tool } from "@/lib/tools";

function downloadText(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ToolWorkbench({ tool }: { tool: Tool }) {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [qr, setQr] = useState("");

  const stats = useMemo(() => {
    const words = input.trim() ? input.trim().split(/\s+/).length : 0;
    return { words, characters: input.length, lines: input ? input.split(/\r\n|\r|\n/).length : 0 };
  }, [input]);

  const copyOutput = async () => {
    await navigator.clipboard.writeText(output);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const process = async (action: string) => {
    setError("");
    try {
      let result = "";
      switch (tool.id) {
        case "regex-tester": {
          const [pattern = "", ...testLines] = input.split(/\r?\n/);
          const regex = new RegExp(pattern, "g");
          const testText = testLines.join("\n");
          result = [...testText.matchAll(regex)].map((item, index) => `${index + 1}. ${item[0]} (index ${item.index})`).join("\n") || "No matches";
          break;
        }
        case "diff-checker": {
          const [left = "", right = ""] = input.split("\n--- DIFF ---\n");
          const leftLines = left.split(/\r?\n/);
          const rightLines = right.split(/\r?\n/);
          result = [...leftLines.map((line, i) => line === rightLines[i] ? `  ${line}` : `- ${line}`), ...rightLines.map((line, i) => leftLines[i] === line ? "" : `+ ${line}`)].filter(Boolean).join("\n");
          break;
        }
        case "markdown-editor":
          result = input
            .replace(/^### (.*)$/gm, "<h3>$1</h3>")
            .replace(/^## (.*)$/gm, "<h2>$1</h2>")
            .replace(/^# (.*)$/gm, "<h1>$1</h1>")
            .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
            .replace(/\*(.*?)\*/g, "<em>$1</em>")
            .replace(/\n/g, "<br />");
          break;
        case "json-formatter": {
          const value = JSON.parse(input);
          result = action === "minify" ? JSON.stringify(value) : JSON.stringify(value, null, 2);
          break;
        }
        case "base64":
          result = action === "encode" ? btoa(unescape(encodeURIComponent(input))) : decodeURIComponent(escape(atob(input.trim())));
          break;
        case "url-encoder":
          result = action === "encode" ? encodeURIComponent(input) : decodeURIComponent(input);
          break;
        case "uuid-generator":
          result = Array.from({ length: 10 }, () => crypto.randomUUID()).join("\n");
          break;
        case "hash-generator": {
          const algorithm = action.toUpperCase();
          const bytes = await crypto.subtle.digest(`SHA-${algorithm.replace("SHA-", "")}`, new TextEncoder().encode(input));
          result = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
          break;
        }
        case "password-generator": {
          const length = Number(action) || 20;
          const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*";
          result = Array.from(crypto.getRandomValues(new Uint32Array(length)), (value) => chars[value % chars.length]).join("");
          break;
        }
        case "word-counter":
          result = `Words: ${stats.words}\nCharacters: ${stats.characters}\nLines: ${stats.lines}`;
          break;
        case "case-converter":
          result = action === "upper" ? input.toUpperCase() : action === "lower" ? input.toLowerCase() : input.toLowerCase().replace(/\b\w/g, (char) => char.toUpperCase());
          break;
        case "text-cleaner":
          result = input.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim();
          break;
        case "duplicate-line-remover":
          result = [...new Set(input.split(/\r?\n/))].join("\n");
          break;
        case "text-reverser":
          result = action === "lines" ? input.split(/\r?\n/).reverse().join("\n") : [...input].reverse().join("");
          break;
        case "slug-generator":
          result = input.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          break;
        case "unix-timestamp": {
          const value = Number(input);
          if (input.trim() && Number.isFinite(value)) {
            const date = new Date(input.length === 13 ? value : value * 1000);
            result = `${date.toISOString()}\n${Math.floor(date.getTime() / 1000)}`;
          } else {
            const date = new Date(input);
            if (Number.isNaN(date.getTime())) throw new Error("Enter a Unix timestamp or ISO date.");
            result = `${Math.floor(date.getTime() / 1000)}\n${date.toISOString()}`;
          }
          break;
        }
        case "color-converter": {
          const hex = input.trim();
          if (!/^#[0-9a-f]{6}$/i.test(hex)) throw new Error("Enter a 6-digit HEX color, such as #2563EB.");
          const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
          result = `RGB: rgb(${r}, ${g}, ${b})\nHEX: ${hex.toUpperCase()}`;
          break;
        }
        case "gradient-generator":
          result = `linear-gradient(${action || "135deg"}, ${input || "#2563EB"}, #A855F7)`;
          break;
        case "qr-generator":
        case "qr-code-generator":
          setQr(await QRCode.toDataURL(input || "https://example.com", { width: 320, margin: 2 }));
          result = input || "https://example.com";
          break;
        case "random-token": {
          const length = Number(action) || 32;
          result = Array.from(crypto.getRandomValues(new Uint8Array(length)), (byte) => byte.toString(16).padStart(2, "0")).join("");
          break;
        }
        case "csv-to-json": {
          const rows = input.trim().split(/\r?\n/).map((row) => row.split(",").map((cell) => cell.trim()));
          if (rows.length < 2) throw new Error("Add a header row and at least one data row.");
          const headers = rows[0];
          result = JSON.stringify(rows.slice(1).filter((row) => row.length).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]))), null, 2);
          break;
        }
        case "json-to-csv": {
          const data = JSON.parse(input);
          if (!Array.isArray(data) || !data.length || typeof data[0] !== "object") throw new Error("Enter a JSON array of objects.");
          const headers = [...new Set(data.flatMap((item) => Object.keys(item)))];
          const rows = data.map((item) => headers.map((header) => JSON.stringify(item[header] ?? "").replace(/^"|"$/g, "")).join(","));
          result = [headers.join(","), ...rows].join("\n");
          break;
        }
        default:
          result = input;
      }
      setOutput(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to process input.");
    }
  };

  const isCalculator = tool.category === "Utilities";
  const isTimer = tool.id === "pomodoro-timer";
  const [numberA, setNumberA] = useState("");
  const [numberB, setNumberB] = useState("");
  const [dateA, setDateA] = useState("");
  const [dateB, setDateB] = useState("");

  const calculate = () => {
    setError("");
    let result = "";
    const a = Number(numberA), b = Number(numberB);
    switch (tool.id) {
      case "percentage-calculator": result = b ? `${((a / b) * 100).toFixed(2)}%` : "Enter a valid base value."; break;
      case "age-calculator":
        if (!dateA) { setError("Select a birth date."); return; }
        result = `${Math.floor((Date.now() - new Date(dateA).getTime()) / (365.25 * 24 * 60 * 60 * 1000))} years`;
        break;
      case "bmi-calculator":
        if (!a || !b) { setError("Enter valid height and weight."); return; }
        result = `BMI: ${(b / ((a / 100) ** 2)).toFixed(1)} kg/m²`;
        break;
      case "discount-calculator": result = `Sale price: ${(a * (1 - b / 100)).toFixed(2)}\nYou save: ${(a * b / 100).toFixed(2)}`; break;
      case "date-difference":
        if (!dateA || !dateB) { setError("Select both dates."); return; }
        result = `${Math.abs(Math.round((new Date(dateB).getTime() - new Date(dateA).getTime()) / 86400000))} days`;
        break;
    }
    setOutput(result);
  };

  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setSeconds((value) => {
      if (value <= 1) { setRunning(false); return 0; }
      return value - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm">
      {isCalculator ? (
        <div className="grid gap-4 p-5 sm:p-6">
          {tool.id === "age-calculator" || tool.id === "date-difference" ? (
            <>
              <label className="text-sm font-semibold">{tool.id === "age-calculator" ? "Birth date" : "Start date"}<input type="date" value={dateA} onChange={(event) => setDateA(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-zinc-200 px-3 outline-none focus:border-blue-400" /></label>
              {tool.id === "date-difference" && <label className="text-sm font-semibold">End date<input type="date" value={dateB} onChange={(event) => setDateB(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-zinc-200 px-3 outline-none focus:border-blue-400" /></label>}
            </>
          ) : (
            <>
              <label className="text-sm font-semibold">{tool.id === "bmi-calculator" ? "Height (cm)" : tool.id === "percentage-calculator" ? "Value" : "Original price"}<input type="number" value={numberA} onChange={(event) => setNumberA(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-zinc-200 px-3 outline-none focus:border-blue-400" /></label>
              <label className="text-sm font-semibold">{tool.id === "bmi-calculator" ? "Weight (kg)" : tool.id === "percentage-calculator" ? "Out of" : "Discount (%)"}<input type="number" value={numberB} onChange={(event) => setNumberB(event.target.value)} className="mt-2 h-11 w-full rounded-lg border border-zinc-200 px-3 outline-none focus:border-blue-400" /></label>
            </>
          )}
          <button onClick={calculate} className="h-11 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-zinc-800">Calculate</button>
        </div>
      ) : isTimer ? (
        <div className="p-8 text-center">
          <div className="mx-auto text-7xl font-bold tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</div>
          <div className="mt-6 flex justify-center gap-3">
            <button onClick={() => setRunning((value) => !value)} className="h-11 rounded-lg bg-zinc-950 px-6 text-sm font-semibold text-white">{running ? "Pause" : "Start"}</button>
            <button onClick={() => { setRunning(false); setSeconds(25 * 60); }} className="h-11 rounded-lg border border-zinc-200 px-5 text-sm font-semibold">Reset</button>
          </div>
        </div>
      ) : (
        <div className="grid gap-0 md:grid-cols-2">
          <div className="border-b border-zinc-200 p-5 md:border-b-0 md:border-r sm:p-6">
            <div className="mb-3 flex items-center justify-between"><label className="text-sm font-semibold">Input</label><button onClick={() => { setInput(""); setOutput(""); setError(""); }} className="flex items-center gap-1 text-xs text-zinc-500"><RotateCcw size={13} /> Reset</button></div>
            <textarea value={input} onChange={(event) => setInput(event.target.value)} placeholder={tool.id === "json-formatter" ? '{ "hello": "world" }' : "Enter or paste your content..."} className="h-64 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-sm outline-none focus:border-blue-400" />
            <div className="mt-4 flex flex-wrap gap-2">
              {tool.id === "json-formatter" && ["format", "minify"].map((action) => <button key={action} onClick={() => process(action)} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white capitalize">{action}</button>)}
              {tool.id === "base64" && ["encode", "decode"].map((action) => <button key={action} onClick={() => process(action)} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white capitalize">{action}</button>)}
              {tool.id === "url-encoder" && ["encode", "decode"].map((action) => <button key={action} onClick={() => process(action)} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white capitalize">{action}</button>)}
              {tool.id === "uuid-generator" && <button onClick={() => process("generate")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Generate UUIDs</button>}
              {tool.id === "password-generator" && <button onClick={() => process("20")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Generate password</button>}
              {tool.id === "random-token" && <button onClick={() => process("32")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Generate token</button>}
              {tool.id === "hash-generator" && ["SHA-1", "SHA-256", "SHA-384"].map((action) => <button key={action} onClick={() => process(action)} className="h-9 rounded-lg border border-zinc-200 px-3 text-sm font-semibold">{action}</button>)}
              {tool.id === "word-counter" && <button onClick={() => process("count")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Count</button>}
              {tool.id === "case-converter" && ["upper", "lower", "title"].map((action) => <button key={action} onClick={() => process(action)} className="h-9 rounded-lg border border-zinc-200 px-3 text-sm font-semibold capitalize">{action}</button>)}
              {["text-cleaner", "duplicate-line-remover", "slug-generator", "unix-timestamp", "csv-to-json", "json-to-csv", "text-reverser"].includes(tool.id) && <button onClick={() => process(tool.id === "text-reverser" ? "characters" : "process")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Process</button>}
              {tool.id === "text-reverser" && <button onClick={() => process("lines")} className="h-9 rounded-lg border border-zinc-200 px-3 text-sm font-semibold">Reverse lines</button>}
              {tool.id === "color-converter" && <button onClick={() => process("convert")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Convert</button>}
              {tool.id === "gradient-generator" && <button onClick={() => process("135deg")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Generate CSS</button>}
              {(tool.id === "qr-code-generator" || tool.id === "qr-generator") && <button onClick={() => process("generate")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Generate QR</button>}
              {tool.id === "regex-tester" && <button onClick={() => process("test")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Test regex</button>}
              {tool.id === "diff-checker" && <button onClick={() => process("diff")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Compare text</button>}
              {tool.id === "markdown-editor" && <button onClick={() => process("preview")} className="h-9 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white">Preview HTML</button>}
            </div>
          </div>
          <div className="p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between"><label className="text-sm font-semibold">Output</label>{output && <button onClick={copyOutput} className="flex items-center gap-1 text-xs text-zinc-500">{copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}</button>}</div>
            {qr && tool.id === "qr-code-generator" ? (
              <div className="grid h-64 place-items-center rounded-lg border border-zinc-200 bg-zinc-50"><Image src={qr} alt="Generated QR code" width={224} height={224} unoptimized /></div>
            ) : (
              <textarea readOnly value={output} placeholder="Your result appears here..." className="h-64 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-sm outline-none" />
            )}
            {error && <p className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={16} className="mt-0.5 shrink-0" />{error}</p>}
            {output && <button onClick={() => downloadText(`${tool.id}.${tool.id.includes("json") ? "json" : "txt"}`, output, "text/plain")} className="mt-4 flex h-9 items-center gap-2 rounded-lg border border-zinc-200 px-3 text-sm font-semibold"><Download size={14} /> Download</button>}
          </div>
        </div>
      )}
      {!isCalculator && !isTimer && error && <div className="sr-only">{error}</div>}
      {isCalculator && error && <p className="mx-5 mb-5 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"><AlertCircle size={16} />{error}</p>}
      {(isCalculator || isTimer) && output && <div className="border-t border-zinc-200 p-5 sm:p-6"><p className="mb-2 text-sm font-semibold">Result</p><pre className="rounded-lg bg-zinc-50 p-4 font-mono text-sm whitespace-pre-wrap">{output}</pre></div>}
    </div>
  );
}
