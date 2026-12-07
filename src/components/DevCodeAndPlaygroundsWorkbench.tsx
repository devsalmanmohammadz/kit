"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, Play, RotateCcw, Search, Trash2 } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  extractRegexMatches,
  formatCss,
  formatHtml,
  minifyHtml,
  REGEX_LIBRARY,
  splitByRegex,
  visualizeWhitespace,
} from "@/lib/engines/dev-code";

export const DEV_CODE_PLAYGROUND_SLUGS = new Set([
  "html-formatter",
  "html-minifier",
  "css-formatter",
  "html-playground",
  "css-playground",
  "javascript-playground",
  "regex-library",
  "regex-splitter",
  "regex-match-extractor",
  "whitespace-visualizer",
]);

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const TEXTAREA_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

function downloadText(content: string, filename: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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

const SAMPLE_HTML = `<!doctype html><html><head><title>ALLKIT</title></head><body><!-- Header --><header class="hero"><h1>Browser-Local Toolkit</h1><p>Fast, zero-cost utilities.</p></header><pre>  keep   spacing</pre></body></html>`;

const SAMPLE_CSS = `.card{display:flex;flex-direction:column;gap:12px;padding:20px;border-radius:14px;background:#fff;border:1px solid #e4e4e7}@media (min-width:768px){.card{flex-direction:row;align-items:center}}`;

export default function DevCodeAndPlaygroundsWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "html-formatter":
      return <HtmlFormatterTool />;
    case "html-minifier":
      return <HtmlMinifierTool />;
    case "css-formatter":
      return <CssFormatterTool />;
    case "html-playground":
      return <WebPlaygroundTool mode="html" />;
    case "css-playground":
      return <WebPlaygroundTool mode="css" />;
    case "javascript-playground":
      return <JavaScriptPlaygroundTool />;
    case "regex-library":
      return <RegexLibraryTool />;
    case "regex-splitter":
      return <RegexSplitterTool />;
    case "regex-match-extractor":
      return <RegexExtractorTool />;
    case "whitespace-visualizer":
      return <WhitespaceVisualizerTool />;
    default:
      return null;
  }
}

function HtmlFormatterTool() {
  const [input, setInput] = useState(SAMPLE_HTML);
  const [indent, setIndent] = useState(2);
  const output = useMemo(() => formatHtml(input, indent), [input, indent]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <select value={indent} onChange={(e) => setIndent(Number(e.target.value))} className={INPUT_CLS}>
            <option value={2}>2 spaces</option>
            <option value={4}>4 spaces</option>
          </select>
          <button type="button" onClick={() => setInput(SAMPLE_HTML)} className={SECONDARY_BTN}>
            Sample
          </button>
          <button type="button" onClick={() => setInput("")} className={SECONDARY_BTN}>
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
        </div>
        <div className="flex items-center gap-2">
          <CopyButton text={output} />
          <button type="button" disabled={!output} onClick={() => downloadText(output, "formatted.html")} className={`${SECONDARY_BTN} disabled:opacity-40`}>
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Input HTML</label>
          <textarea rows={14} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Beautified HTML</label>
          <pre className={`${TEXTAREA_CLS} min-h-[21rem] max-w-full overflow-x-auto whitespace-pre`}>{output || "—"}</pre>
        </div>
      </div>
    </div>
  );
}

function HtmlMinifierTool() {
  const [input, setInput] = useState(formatHtml(SAMPLE_HTML, 2));
  const output = useMemo(() => minifyHtml(input), [input]);
  const origBytes = new TextEncoder().encode(input).length;
  const minBytes = new TextEncoder().encode(output).length;
  const savedPct = origBytes > 0 ? Math.max(0, Math.round(((origBytes - minBytes) / origBytes) * 100)) : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
          <span>Original: <strong className="font-mono text-zinc-900 dark:text-zinc-100">{origBytes} B</strong></span>
          <span>Minified: <strong className="font-mono text-zinc-900 dark:text-zinc-100">{minBytes} B</strong></span>
          <span className="font-semibold text-emerald-700 dark:text-emerald-400">−{savedPct}%</span>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setInput(formatHtml(SAMPLE_HTML, 2))} className={SECONDARY_BTN}>Sample</button>
          <CopyButton text={output} />
          <button type="button" disabled={!output} onClick={() => downloadText(output, "minified.html")} className={`${SECONDARY_BTN} disabled:opacity-40`}>
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Source HTML</label>
          <textarea rows={14} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Minified HTML (preserves &lt;pre&gt;, &lt;script&gt;, &lt;style&gt;)</label>
          <pre className={`${TEXTAREA_CLS} min-h-[21rem] max-w-full overflow-x-auto whitespace-pre-wrap break-all`}>{output || "—"}</pre>
        </div>
      </div>
    </div>
  );
}

function CssFormatterTool() {
  const [input, setInput] = useState(SAMPLE_CSS);
  const [indent, setIndent] = useState(2);
  const output = useMemo(() => formatCss(input, indent), [input, indent]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <select value={indent} onChange={(e) => setIndent(Number(e.target.value))} className={INPUT_CLS}>
            <option value={2}>2 spaces</option>
            <option value={4}>4 spaces</option>
          </select>
          <button type="button" onClick={() => setInput(SAMPLE_CSS)} className={SECONDARY_BTN}>Sample</button>
        </div>
        <div className="flex items-center gap-2">
          <CopyButton text={output} />
          <button type="button" disabled={!output} onClick={() => downloadText(output, "formatted.css")} className={`${SECONDARY_BTN} disabled:opacity-40`}>
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Input CSS</label>
          <textarea rows={14} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Beautified CSS</label>
          <pre className={`${TEXTAREA_CLS} min-h-[21rem] max-w-full overflow-x-auto whitespace-pre`}>{output || "—"}</pre>
        </div>
      </div>
    </div>
  );
}

function WebPlaygroundTool({ mode }: { mode: "html" | "css" }) {
  const [html, setHtml] = useState(
    `<main class="card">\n  <span class="eyebrow">Sandbox Preview</span>\n  <h1>Hello from ALLKIT</h1>\n  <p>Edit HTML, CSS, or JavaScript and inspect changes live.</p>\n  <button id="counter">Clicks: 0</button>\n</main>`,
  );
  const [css, setCss] = useState(
    `body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: system-ui, sans-serif; background: #f4f4f5; color: #18181b; }\n.card { background: #fff; border: 1px solid #e4e4e7; border-radius: 16px; padding: 28px; max-width: 380px; box-shadow: 0 10px 30px rgba(0,0,0,.06); }\n.eyebrow { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; color: #2563eb; }\nh1 { margin: 8px 0 6px; font-size: 22px; }\np { margin: 0 0 16px; color: #52525b; font-size: 14px; line-height: 1.5; }\nbutton { background: #18181b; color: #fff; border: 0; border-radius: 10px; padding: 9px 14px; font-weight: 600; cursor: pointer; }`,
  );
  const [js, setJs] = useState(
    `let count = 0;\nconst btn = document.getElementById('counter');\nif (btn) btn.addEventListener('click', () => { count++; btn.textContent = 'Clicks: ' + count; });`,
  );
  const [tab, setTab] = useState<"html" | "css" | "js">(mode === "css" ? "css" : "html");

  const srcDoc = useMemo(
    () =>
      `<!doctype html><html><head><meta charset="utf-8" /><style>${css}</style></head><body>${html}<script>${js.replace(/<\/script>/gi, "<\\/script>")}</script></body></html>`,
    [html, css, js],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-zinc-200 p-0.5 dark:border-zinc-700">
          {(["html", "css", "js"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1 text-xs font-medium uppercase ${tab === t ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950" : "text-zinc-600 dark:text-zinc-400"}`}
            >
              {t}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <CopyButton text={srcDoc} label="Copy Full HTML" />
          <button type="button" onClick={() => downloadText(srcDoc, "playground.html")} className={SECONDARY_BTN}>
            <Download className="h-3.5 w-3.5" /> Export HTML
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium uppercase text-zinc-500">{tab} Editor</label>
          {tab === "html" && <textarea rows={15} value={html} onChange={(e) => setHtml(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />}
          {tab === "css" && <textarea rows={15} value={css} onChange={(e) => setCss(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />}
          {tab === "js" && <textarea rows={15} value={js} onChange={(e) => setJs(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />}
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Sandboxed Live Preview</label>
          <iframe
            title="Live HTML/CSS/JS Preview"
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            className="h-[22.5rem] w-full rounded-xl border border-zinc-200 bg-white dark:border-zinc-800"
          />
        </div>
      </div>
    </div>
  );
}

interface ConsoleEntry {
  level: "log" | "warn" | "error" | "result";
  message: string;
}

function JavaScriptPlaygroundTool() {
  const [code, setCode] = useState(
    `const tools = ["YAML", "XML", "JWT", "TOTP", "CIDR"];\nconsole.log("Loaded", tools.length, "engines:", tools.join(", "));\n\nconst squares = [1, 2, 3, 4, 5].map((n) => n * n);\nconsole.log("Squares:", squares);\n\nreturn { count: tools.length, sum: squares.reduce((a, b) => a + b, 0) };`,
  );
  const [runId, setRunId] = useState(1);
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { source?: string; runId?: number; level?: ConsoleEntry["level"]; message?: string } | null;
      if (!data || data.source !== "allkit-js-sandbox" || data.runId !== runId) return;
      setLogs((prev) => [...prev.slice(-100), { level: data.level ?? "log", message: String(data.message ?? "") }]);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [runId]);

  const sandboxDoc = useMemo(() => {
    const encoded = JSON.stringify(code);
    return `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval';"></head><body><script>
      const RUN_ID = ${runId};
      const send = (level, parts) => {
        const fmt = (v) => {
          if (typeof v === 'string') return v;
          try { return JSON.stringify(v, null, 2); } catch { return String(v); }
        };
        parent.postMessage({ source: 'allkit-js-sandbox', runId: RUN_ID, level, message: parts.map(fmt).join(' ') }, '*');
      };
      console.log = (...a) => send('log', a);
      console.info = (...a) => send('log', a);
      console.warn = (...a) => send('warn', a);
      console.error = (...a) => send('error', a);
      (async () => {
        try {
          const fn = new Function(${encoded});
          const res = await fn();
          if (res !== undefined) send('result', [res]);
        } catch (err) {
          send('error', [err && err.stack ? err.stack : String(err)]);
        }
      })();
    </script></body></html>`;
  }, [code, runId]);

  const execute = () => {
    setLogs([]);
    setRunId((n) => n + 1);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button type="button" onClick={execute} className={PRIMARY_BTN}>
            <Play className="h-4 w-4" /> Run JavaScript
          </button>
          <button type="button" onClick={() => setLogs([])} className={SECONDARY_BTN}>
            <Trash2 className="h-3.5 w-3.5" /> Clear Console
          </button>
        </div>
        <span className="text-xs text-zinc-500">Runs in a zero-network CSP sandbox</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">JavaScript Code</label>
          <textarea rows={14} value={code} onChange={(e) => setCode(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Console Output</label>
          <div className="min-h-[21rem] space-y-1.5 overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-950 p-3.5 font-mono text-xs text-zinc-100 dark:border-zinc-800">
            {logs.length === 0 ? (
              <div className="text-zinc-500">Press Run JavaScript to execute and capture output.</div>
            ) : (
              logs.map((entry, idx) => (
                <pre
                  key={idx}
                  className={`max-w-full overflow-x-auto whitespace-pre-wrap rounded px-2 py-1 ${
                    entry.level === "error"
                      ? "bg-red-950/60 text-red-300"
                      : entry.level === "warn"
                        ? "bg-amber-950/60 text-amber-300"
                        : entry.level === "result"
                          ? "bg-emerald-950/60 text-emerald-300"
                          : "text-zinc-100"
                  }`}
                >
                  {entry.level === "result" ? `← ${entry.message}` : entry.message}
                </pre>
              ))
            )}
          </div>
        </div>
      </div>

      <iframe
        key={runId}
        title="JavaScript Execution Sandbox"
        sandbox="allow-scripts"
        srcDoc={sandboxDoc}
        className="hidden"
      />
    </div>
  );
}

function RegexLibraryTool() {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(REGEX_LIBRARY[0]);
  const [testText, setTestText] = useState(REGEX_LIBRARY[0].sample);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return REGEX_LIBRARY;
    return REGEX_LIBRARY.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.pattern.toLowerCase().includes(q),
    );
  }, [query]);

  const matches = useMemo(
    () => extractRegexMatches(testText, selected.pattern, selected.flags || "g"),
    [testText, selected],
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search patterns (email, URL, UUID, IPv4, SemVer, JWT...)"
          className={`${INPUT_CLS} w-full pl-9`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="min-w-0 space-y-2 lg:col-span-3">
          {filtered.map((item) => (
            <div
              key={item.name}
              onClick={() => {
                setSelected(item);
                setTestText(item.sample);
              }}
              className={`cursor-pointer rounded-xl border p-3 transition ${
                selected.name === item.name
                  ? "border-zinc-900 bg-zinc-50 dark:border-zinc-200 dark:bg-zinc-900"
                  : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{item.name}</span>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-medium text-zinc-500">{item.category}</span>
                  <CopyButton text={`/${item.pattern}/${item.flags}`} label="Copy" />
                </div>
              </div>
              <pre className="mt-1.5 max-w-full overflow-x-auto font-mono text-xs text-blue-700 dark:text-blue-400">
                /{item.pattern}/{item.flags}
              </pre>
            </div>
          ))}
        </div>

        <div className="min-w-0 space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950 lg:col-span-2">
          <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">Live Pattern Tester — {selected.name}</div>
          <textarea rows={4} value={testText} onChange={(e) => setTestText(e.target.value)} className={TEXTAREA_CLS} />
          <div className="space-y-1.5">
            <div className="text-xs text-zinc-500">Matches ({matches.matches.length})</div>
            {matches.matches.length === 0 ? (
              <div className="text-xs text-zinc-500">No matches in test text.</div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {matches.matches.map((m, i) => (
                  <code key={i} className="rounded bg-emerald-100 px-2 py-0.5 font-mono text-xs text-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
                    {m}
                  </code>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function RegexSplitterTool() {
  const [pattern, setPattern] = useState("[,;|\\s]+");
  const [flags, setFlags] = useState("");
  const [text, setText] = useState("alpha, beta; gamma | delta   epsilon");
  const result = useMemo(() => splitByRegex(text, pattern, flags), [text, pattern, flags]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={pattern}
          onChange={(e) => setPattern(e.target.value)}
          placeholder="Delimiter regex pattern"
          className={`${INPUT_CLS} min-w-[14rem] flex-1 font-mono`}
        />
        <input
          type="text"
          value={flags}
          onChange={(e) => setFlags(e.target.value)}
          placeholder="Flags (i, m)"
          className={`${INPUT_CLS} w-28 font-mono`}
        />
        <CopyButton text={JSON.stringify(result.parts, null, 2)} label="Copy JSON" />
        <CopyButton text={result.parts.join("\n")} label="Copy Lines" />
      </div>

      {result.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Input Text</label>
          <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} className={TEXTAREA_CLS} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Split Parts ({result.parts.length})</label>
          <div className="max-h-[16rem] space-y-1.5 overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950">
            {result.parts.map((part, i) => (
              <div key={i} className="flex items-center gap-2 rounded-lg bg-white px-2.5 py-1.5 font-mono text-xs dark:bg-zinc-900">
                <span className="w-7 text-right text-zinc-400">#{i}</span>
                <span className="break-all text-zinc-900 dark:text-zinc-100">{part === "" ? '"" (empty)' : part}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function RegexExtractorTool() {
  const [pattern, setPattern] = useState("([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,})");
  const [flags, setFlags] = useState("gi");
  const [groupIndex, setGroupIndex] = useState(0);
  const [dedupe, setDedupe] = useState(true);
  const [text, setText] = useState(
    "Contacts: ada@allkit.dev, grace@allkit.dev\nCC: ada@allkit.dev and ops@example.org",
  );

  const raw = useMemo(() => extractRegexMatches(text, pattern, flags, groupIndex), [text, pattern, flags, groupIndex]);
  const matches = useMemo(() => (dedupe ? Array.from(new Set(raw.matches)) : raw.matches), [raw.matches, dedupe]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={pattern}
          onChange={(e) => setPattern(e.target.value)}
          placeholder="Regex pattern"
          className={`${INPUT_CLS} min-w-[14rem] flex-1 font-mono`}
        />
        <input type="text" value={flags} onChange={(e) => setFlags(e.target.value)} className={`${INPUT_CLS} w-20 font-mono`} />
        <label className="flex items-center gap-1.5 text-xs text-zinc-500">
          Group
          <input
            type="number"
            min={0}
            max={9}
            value={groupIndex}
            onChange={(e) => setGroupIndex(Math.max(0, Number(e.target.value) || 0))}
            className={`${INPUT_CLS} w-16`}
          />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} /> Unique
        </label>
        <CopyButton text={matches.join("\n")} label="Copy Matches" />
      </div>

      {raw.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {raw.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Source Text</label>
          <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} className={TEXTAREA_CLS} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Extracted Matches ({matches.length})</label>
          <pre className={`${TEXTAREA_CLS} min-h-[15rem] max-w-full overflow-x-auto whitespace-pre-wrap`}>
            {matches.length ? matches.join("\n") : "No matches found."}
          </pre>
        </div>
      </div>
    </div>
  );
}

function WhitespaceVisualizerTool() {
  const [text, setText] = useState("Line 1 with  two spaces\t+ tab\nLine 2\u00A0NBSP and\u200Bzero-width\r\nTrailing   ");
  const report = useMemo(() => visualizeWhitespace(text), [text]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {[
          ["Spaces (·)", report.counts.spaces],
          ["Tabs (→)", report.counts.tabs],
          ["LF (↵)", report.counts.lf],
          ["CR (⏎)", report.counts.cr],
          ["NBSP (⍽)", report.counts.nbsp],
          ["Zero-Width", report.counts.zeroWidth],
          ["Other Invis.", report.counts.otherInvisible],
        ].map(([label, count]) => (
          <div key={String(label)} className="rounded-xl border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-[11px] text-zinc-500">{label}</div>
            <div className="font-mono text-base font-semibold text-zinc-900 dark:text-zinc-100">{count}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Input Text (paste suspicious invisible characters)</label>
          <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} className={TEXTAREA_CLS} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-500">Visualized Map</label>
            <CopyButton text={report.visualized} />
          </div>
          <pre className={`${TEXTAREA_CLS} min-h-[15rem] max-w-full overflow-x-auto whitespace-pre-wrap text-blue-700 dark:text-blue-300`}>
            {report.visualized || "—"}
          </pre>
        </div>
      </div>
    </div>
  );
}
