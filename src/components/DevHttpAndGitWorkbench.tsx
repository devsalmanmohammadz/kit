"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Download, Plus, Search, Send, Trash2 } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  buildConventionalCommit,
  buildQueryString,
  bumpSemver,
  compareSemver,
  generateGitBranchName,
  generateHttpSnippet,
  GIT_COMMANDS_DB,
  GITIGNORE_TEMPLATES,
  HTTP_HEADERS_DB,
  MIME_TYPES_DB,
  parseCurlCommand,
  parseGitHubUrl,
  parseQueryString,
  parseSemverStrict,
  parseUserAgent,
  satisfiesSemverRange,
  type HttpCodeTarget,
} from "@/lib/engines/dev-code";

export const DEV_HTTP_GIT_SLUGS = new Set([
  "query-string-builder",
  "query-string-parser",
  "http-client",
  "curl-converter",
  "curl-generator",
  "fetch-generator",
  "axios-generator",
  "httpie-generator",
  "http-headers-reference",
  "mime-lookup",
  "user-agent",
  "git-commands",
  "gitignore-generator",
  "conventional-commit",
  "git-branch-name",
  "semver-calculator",
  "github-url-parser",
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

export default function DevHttpAndGitWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "query-string-builder":
      return <QueryStringBuilderTool />;
    case "query-string-parser":
      return <QueryStringParserTool />;
    case "http-client":
      return <HttpClientTool />;
    case "curl-converter":
      return <CurlConverterTool />;
    case "curl-generator":
      return <HttpSnippetGeneratorTool defaultTarget="curl" />;
    case "fetch-generator":
      return <HttpSnippetGeneratorTool defaultTarget="fetch" />;
    case "axios-generator":
      return <HttpSnippetGeneratorTool defaultTarget="axios" />;
    case "httpie-generator":
      return <HttpSnippetGeneratorTool defaultTarget="httpie" />;
    case "http-headers-reference":
      return <HttpHeadersRefTool />;
    case "mime-lookup":
      return <MimeLookupTool />;
    case "user-agent":
      return <UserAgentTool />;
    case "git-commands":
      return <GitCommandsTool />;
    case "gitignore-generator":
      return <GitignoreTool />;
    case "conventional-commit":
      return <ConventionalCommitTool />;
    case "git-branch-name":
      return <GitBranchNameTool />;
    case "semver-calculator":
      return <SemverCalculatorTool />;
    case "github-url-parser":
      return <GitHubUrlParserTool />;
    default:
      return null;
  }
}

function QueryStringBuilderTool() {
  const [baseUrl, setBaseUrl] = useState("https://api.example.com/v1/search");
  const [params, setParams] = useState([
    { key: "q", value: "developer tools" },
    { key: "page", value: "1" },
    { key: "sort", value: "popular" },
  ]);

  const built = useMemo(() => buildQueryString(baseUrl, params), [baseUrl, params]);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-500">Base URL (optional)</label>
        <input type="text" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} />
      </div>

      <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Query Parameters</span>
          <button type="button" onClick={() => setParams((p) => [...p, { key: "", value: "" }])} className={SECONDARY_BTN}>
            <Plus className="h-3.5 w-3.5" /> Add Parameter
          </button>
        </div>
        {params.map((row, idx) => (
          <div key={idx} className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              placeholder="key"
              value={row.key}
              onChange={(e) => setParams((prev) => prev.map((p, i) => (i === idx ? { ...p, key: e.target.value } : p)))}
              className={`${INPUT_CLS} flex-1 font-mono text-xs`}
            />
            <input
              type="text"
              placeholder="value"
              value={row.value}
              onChange={(e) => setParams((prev) => prev.map((p, i) => (i === idx ? { ...p, value: e.target.value } : p)))}
              className={`${INPUT_CLS} flex-1 font-mono text-xs`}
            />
            <button
              type="button"
              onClick={() => setParams((prev) => prev.filter((_, i) => i !== idx))}
              className="rounded-lg border border-zinc-200 px-2.5 py-1.5 text-zinc-500 hover:text-red-600 dark:border-zinc-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-zinc-500">Encoded URL</label>
          <CopyButton text={built} />
        </div>
        <pre className={`${TEXTAREA_CLS} max-w-full overflow-x-auto whitespace-pre-wrap break-all`}>{built || "—"}</pre>
      </div>
    </div>
  );
}

function QueryStringParserTool() {
  const [input, setInput] = useState("https://allkit.dev/tools?category=developer&tag=yaml&tag=xml&local=true#top");
  const parsed = useMemo(() => parseQueryString(input), [input]);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-500">URL or Query String</label>
        <input type="text" value={input} onChange={(e) => setInput(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} />
      </div>

      {parsed.baseUrl && (
        <div className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
          <span className="text-zinc-500">Base URL: </span>
          <span className="break-all font-mono font-semibold">{parsed.baseUrl}</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
              <tr>
                <th className="px-3 py-2">Key</th>
                <th className="px-3 py-2">Decoded Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
              {parsed.params.length === 0 ? (
                <tr>
                  <td colSpan={2} className="px-3 py-4 text-center font-sans text-zinc-500">
                    No query parameters detected.
                  </td>
                </tr>
              ) : (
                parsed.params.map((p, i) => (
                  <tr key={i} className="bg-white dark:bg-zinc-950">
                    <td className="px-3 py-2 font-semibold text-blue-700 dark:text-blue-400">{p.key}</td>
                    <td className="break-all px-3 py-2">{p.value}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-500">JSON Representation</label>
            <CopyButton text={parsed.json} label="Copy JSON" />
          </div>
          <pre className={`${TEXTAREA_CLS} min-h-[12rem] max-w-full overflow-x-auto whitespace-pre`}>{parsed.json}</pre>
        </div>
      </div>
    </div>
  );
}

function HttpClientTool() {
  const [method, setMethod] = useState("GET");
  const [url, setUrl] = useState("/robots.txt");
  const [headers, setHeaders] = useState([{ key: "Accept", value: "application/json, text/plain, */*" }]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<{
    status: number;
    statusText: string;
    elapsedMs: number;
    headers: Array<[string, string]>;
    body: string;
  } | null>(null);
  const [error, setError] = useState("");

  const sendRequest = async () => {
    setLoading(true);
    setError("");
    setResponse(null);
    const start = performance.now();
    try {
      const hdrs = new Headers();
      headers.forEach((h) => {
        if (h.key.trim()) hdrs.set(h.key.trim(), h.value);
      });
      const res = await fetch(url, {
        method,
        headers: hdrs,
        body: method !== "GET" && method !== "HEAD" && body ? body : undefined,
      });
      const rawText = await res.text();
      let formatted = rawText;
      try {
        formatted = JSON.stringify(JSON.parse(rawText), null, 2);
      } catch {
        // leave plain text as-is
      }
      setResponse({
        status: res.status,
        statusText: res.statusText,
        elapsedMs: Math.round(performance.now() - start),
        headers: Array.from(res.headers.entries()),
        body: formatted,
      });
    } catch (e) {
      setError(
        `${e instanceof Error ? e.message : "Network request failed"}. Note: Cross-origin servers must allow browser CORS headers.`,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row">
        <select value={method} onChange={(e) => setMethod(e.target.value)} className={`${INPUT_CLS} font-mono font-semibold`}>
          {["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://api.example.com/endpoint or /sitemap.xml"
          className={`${INPUT_CLS} flex-1 font-mono`}
        />
        <button type="button" onClick={sendRequest} disabled={loading} className={PRIMARY_BTN}>
          <Send className="h-4 w-4" /> {loading ? "Sending..." : "Send"}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Request Headers</span>
            <button type="button" onClick={() => setHeaders((h) => [...h, { key: "", value: "" }])} className={SECONDARY_BTN}>
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
          {headers.map((h, i) => (
            <div key={i} className="flex gap-1.5">
              <input
                type="text"
                placeholder="Header"
                value={h.key}
                onChange={(e) => setHeaders((prev) => prev.map((x, idx) => (idx === i ? { ...x, key: e.target.value } : x)))}
                className={`${INPUT_CLS} min-w-0 flex-1 font-mono text-xs`}
              />
              <input
                type="text"
                placeholder="Value"
                value={h.value}
                onChange={(e) => setHeaders((prev) => prev.map((x, idx) => (idx === i ? { ...x, value: e.target.value } : x)))}
                className={`${INPUT_CLS} min-w-0 flex-1 font-mono text-xs`}
              />
            </div>
          ))}
        </div>

        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Request Body (POST / PUT / PATCH)</label>
          <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder='{"hello":"world"}' className={TEXTAREA_CLS} />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          {error}
        </div>
      )}

      {response && (
        <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs">
              <span
                className={`rounded px-2 py-0.5 font-bold ${
                  response.status >= 200 && response.status < 300
                    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                    : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                }`}
              >
                {response.status} {response.statusText}
              </span>
              <span className="text-zinc-500">{response.elapsedMs} ms</span>
            </div>
            <CopyButton text={response.body} label="Copy Body" />
          </div>
          <pre className={`${TEXTAREA_CLS} max-h-[18rem] max-w-full overflow-auto whitespace-pre`}>{response.body || "(empty body)"}</pre>
        </div>
      )}
    </div>
  );
}

function CurlConverterTool() {
  const [curlInput, setCurlInput] = useState(
    `curl -X POST 'https://api.example.com/v1/users' \\\n  -H 'Content-Type: application/json' \\\n  -H 'Authorization: Bearer demo_token' \\\n  -d '{"name":"Ada Lovelace","role":"admin"}'`,
  );
  const [target, setTarget] = useState<HttpCodeTarget>("fetch");

  const parsed = useMemo(() => parseCurlCommand(curlInput), [curlInput]);
  const snippet = useMemo(
    () => (parsed.request ? generateHttpSnippet(parsed.request, target) : ""),
    [parsed.request, target],
  );

  const targets: HttpCodeTarget[] = ["fetch", "axios", "python", "go", "php", "httpie", "curl"];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 rounded-lg border border-zinc-200 p-0.5 dark:border-zinc-700">
          {targets.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTarget(t)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium uppercase ${target === t ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950" : "text-zinc-600 dark:text-zinc-400"}`}
            >
              {t}
            </button>
          ))}
        </div>
        <CopyButton text={snippet} label={`Copy ${target}`} />
      </div>

      {parsed.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {parsed.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">cURL Command</label>
          <textarea rows={12} value={curlInput} onChange={(e) => setCurlInput(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium uppercase text-zinc-500">Generated {target} Code</label>
          <pre className={`${TEXTAREA_CLS} min-h-[18rem] max-w-full overflow-x-auto whitespace-pre`}>{snippet || "—"}</pre>
        </div>
      </div>
    </div>
  );
}

function HttpSnippetGeneratorTool({ defaultTarget }: { defaultTarget: HttpCodeTarget }) {
  const [target, setTarget] = useState<HttpCodeTarget>(defaultTarget);
  const [method, setMethod] = useState("POST");
  const [url, setUrl] = useState("https://api.example.com/v1/items");
  const [headerKey, setHeaderKey] = useState("Authorization");
  const [headerVal, setHeaderVal] = useState("Bearer <token>");
  const [body, setBody] = useState('{"title":"ALLKIT","active":true}');

  const snippet = useMemo(
    () =>
      generateHttpSnippet(
        {
          method,
          url,
          headers: [
            { key: "Content-Type", value: "application/json" },
            ...(headerKey.trim() ? [{ key: headerKey.trim(), value: headerVal }] : []),
          ],
          body,
        },
        target,
      ),
    [method, url, headerKey, headerVal, body, target],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1 rounded-lg border border-zinc-200 p-0.5 dark:border-zinc-700">
          {(["curl", "fetch", "axios", "httpie", "python", "go"] as HttpCodeTarget[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTarget(t)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium uppercase ${target === t ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950" : "text-zinc-600 dark:text-zinc-400"}`}
            >
              {t}
            </button>
          ))}
        </div>
        <CopyButton text={snippet} label="Copy Code" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <div className="flex gap-2">
            <select value={method} onChange={(e) => setMethod(e.target.value)} className={`${INPUT_CLS} font-mono`}>
              {["GET", "POST", "PUT", "PATCH", "DELETE"].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} className={`${INPUT_CLS} min-w-0 flex-1 font-mono`} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="text" value={headerKey} onChange={(e) => setHeaderKey(e.target.value)} placeholder="Header Name" className={`${INPUT_CLS} font-mono text-xs`} />
            <input type="text" value={headerVal} onChange={(e) => setHeaderVal(e.target.value)} placeholder="Header Value" className={`${INPUT_CLS} font-mono text-xs`} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-500">Body Payload</label>
            <textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} className={TEXTAREA_CLS} />
          </div>
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium uppercase text-zinc-500">{target} Output</label>
          <pre className={`${TEXTAREA_CLS} min-h-[16rem] max-w-full overflow-x-auto whitespace-pre`}>{snippet}</pre>
        </div>
      </div>
    </div>
  );
}

function HttpHeadersRefTool() {
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return HTTP_HEADERS_DB;
    return HTTP_HEADERS_DB.filter(
      (h) => h.name.toLowerCase().includes(s) || h.desc.toLowerCase().includes(s) || h.kind.toLowerCase().includes(s),
    );
  }, [q]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search HTTP headers (CSP, CORS, ETag, Cache-Control...)" className={`${INPUT_CLS} w-full pl-9`} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((h) => (
          <div key={h.name} className="min-w-0 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">{h.name}</span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-medium text-zinc-500">{h.kind}</span>
                <CopyButton text={h.example} label="Copy" />
              </div>
            </div>
            <p className="mt-1.5 text-xs text-zinc-600 dark:text-zinc-400">{h.desc}</p>
            <pre className="mt-2 max-w-full overflow-x-auto rounded-lg bg-zinc-50 px-2.5 py-1.5 font-mono text-[11px] text-blue-700 dark:bg-zinc-950 dark:text-blue-400">
              {h.example}
            </pre>
          </div>
        ))}
      </div>
    </div>
  );
}

function MimeLookupTool() {
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return MIME_TYPES_DB;
    return MIME_TYPES_DB.filter(
      (m) =>
        m.ext.toLowerCase().includes(s) ||
        m.mime.toLowerCase().includes(s) ||
        m.category.toLowerCase().includes(s) ||
        m.desc.toLowerCase().includes(s),
    );
  }, [q]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by extension (.json, .webp, .pdf) or MIME type..." className={`${INPUT_CLS} w-full pl-9`} />
      </div>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2">Extension</th>
              <th className="px-3 py-2">MIME Type</th>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2">Description</th>
              <th className="px-3 py-2 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {rows.map((m) => (
              <tr key={m.ext} className="bg-white dark:bg-zinc-950">
                <td className="px-3 py-2 font-mono font-semibold">{m.ext}</td>
                <td className="px-3 py-2 font-mono text-blue-700 dark:text-blue-400">{m.mime}</td>
                <td className="px-3 py-2 text-zinc-500">{m.category}</td>
                <td className="px-3 py-2 text-zinc-600 dark:text-zinc-300">{m.desc}</td>
                <td className="px-3 py-2 text-right">
                  <CopyButton text={m.mime} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function UserAgentTool() {
  const [ua, setUa] = useState(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
  );
  const parsed = useMemo(() => parseUserAgent(ua), [ua]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setUa(navigator.userAgent)}
          className={PRIMARY_BTN}
        >
          Use My Browser UA
        </button>
        <button
          type="button"
          onClick={() => setUa("Mozilla/5.0 (iPhone; CPU iPhone OS 18_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.3 Mobile/15E148 Safari/604.1")}
          className={SECONDARY_BTN}
        >
          iPhone Safari
        </button>
        <button
          type="button"
          onClick={() => setUa("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")}
          className={SECONDARY_BTN}
        >
          Crawler Bot
        </button>
      </div>

      <textarea rows={3} value={ua} onChange={(e) => setUa(e.target.value)} className={TEXTAREA_CLS} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          ["Browser", `${parsed.browser} ${parsed.browserVersion}`.trim()],
          ["Engine", parsed.engine],
          ["Operating System", parsed.os],
          ["Device Type", parsed.deviceType],
          ["Bot / CLI", parsed.isBot ? "Yes" : "No"],
          ["Length", `${ua.length} chars`],
        ].map(([label, val]) => (
          <div key={label} className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-[11px] text-zinc-500">{label}</div>
            <div className="mt-1 font-mono text-sm font-semibold text-zinc-900 dark:text-zinc-100">{val}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GitCommandsTool() {
  const [q, setQ] = useState("");
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return GIT_COMMANDS_DB;
    return GIT_COMMANDS_DB.filter(
      (g) => g.title.toLowerCase().includes(s) || g.cmd.toLowerCase().includes(s) || g.group.toLowerCase().includes(s),
    );
  }, [q]);

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
        <input type="text" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Git recipes (undo, rebase, stash, bisect, reflog...)" className={`${INPUT_CLS} w-full pl-9`} />
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {rows.map((g) => (
          <div key={g.title} className="min-w-0 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{g.title}</span>
              <CopyButton text={g.cmd} />
            </div>
            <pre className="mt-2 max-w-full overflow-x-auto rounded-lg bg-zinc-950 px-3 py-2 font-mono text-xs text-emerald-400">
              {g.cmd}
            </pre>
            <div className="mt-1.5 text-[11px] text-zinc-500">{g.group} · {g.note}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GitignoreTool() {
  const keys = Object.keys(GITIGNORE_TEMPLATES);
  const [selected, setSelected] = useState<string[]>(["Node", "Next.js", "macOS", "VSCode"]);

  const toggle = (k: string) =>
    setSelected((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));

  const output = useMemo(
    () =>
      selected
        .map((k) => `# --- ${k} ---\n${GITIGNORE_TEMPLATES[k]}`)
        .join("\n\n"),
    [selected],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {keys.map((k) => {
          const active = selected.includes(k);
          return (
            <button
              key={k}
              type="button"
              onClick={() => toggle(k)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                active
                  ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                  : "border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
              }`}
            >
              {k}
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-500">{selected.length} templates selected</span>
        <div className="flex items-center gap-2">
          <CopyButton text={output} />
          <button type="button" disabled={!output} onClick={() => downloadText(output, ".gitignore")} className={`${PRIMARY_BTN} disabled:opacity-40`}>
            <Download className="h-3.5 w-3.5" /> Download .gitignore
          </button>
        </div>
      </div>

      <pre className={`${TEXTAREA_CLS} min-h-[16rem] max-w-full overflow-x-auto whitespace-pre`}>{output || "Select one or more stacks above."}</pre>
    </div>
  );
}

function ConventionalCommitTool() {
  const [type, setType] = useState("feat");
  const [scope, setScope] = useState("dev-tools");
  const [breaking, setBreaking] = useState(false);
  const [subject, setSubject] = useState("add browser-local YAML and XML validators");
  const [body, setBody] = useState("");
  const [footer, setFooter] = useState("Refs: #42");

  const message = useMemo(
    () => buildConventionalCommit({ type, scope, breaking, subject, body, footer }),
    [type, scope, breaking, subject, body, footer],
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <select value={type} onChange={(e) => setType(e.target.value)} className={INPUT_CLS}>
          {["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore", "revert"].map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <input type="text" value={scope} onChange={(e) => setScope(e.target.value)} placeholder="scope (optional)" className={`${INPUT_CLS} font-mono`} />
        <label className="flex items-center gap-2 rounded-lg border border-zinc-200 px-3 text-xs font-medium dark:border-zinc-700">
          <input type="checkbox" checked={breaking} onChange={(e) => setBreaking(e.target.checked)} /> Breaking Change (!)
        </label>
      </div>

      <input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Short imperative summary" className={`${INPUT_CLS} w-full`} />
      <div className="grid gap-3 sm:grid-cols-2">
        <textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Optional motivation / body..." className={TEXTAREA_CLS} />
        <textarea rows={3} value={footer} onChange={(e) => setFooter(e.target.value)} placeholder="Optional footer (Closes #123)" className={TEXTAREA_CLS} />
      </div>

      <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-950 p-4 text-zinc-100 dark:border-zinc-800">
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-400">Formatted Commit Message</span>
          <div className="flex items-center gap-2">
            <CopyButton text={message} label="Copy Message" />
            <CopyButton text={`git commit -m ${JSON.stringify(message.split("\n")[0])}`} label="Copy Command" />
          </div>
        </div>
        <pre className="max-w-full overflow-x-auto whitespace-pre-wrap font-mono text-xs text-emerald-400">{message}</pre>
      </div>
    </div>
  );
}

function GitBranchNameTool() {
  const [prefix, setPrefix] = useState("feat");
  const [ticket, setTicket] = useState("ENG-248");
  const [description, setDescription] = useState("Add Web Crypto JWT signer & TOTP generator!");
  const [maxLength, setMaxLength] = useState(60);

  const branch = useMemo(
    () => generateGitBranchName({ prefix, ticket, description, maxLength }),
    [prefix, ticket, description, maxLength],
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <select value={prefix} onChange={(e) => setPrefix(e.target.value)} className={INPUT_CLS}>
          {["feat", "fix", "chore", "refactor", "docs", "hotfix", "release", ""].map((p) => (
            <option key={p || "none"} value={p}>{p || "(no prefix)"}</option>
          ))}
        </select>
        <input type="text" value={ticket} onChange={(e) => setTicket(e.target.value)} placeholder="Ticket ID (optional)" className={`${INPUT_CLS} font-mono`} />
        <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
          Max len
          <input type="number" min={16} max={120} value={maxLength} onChange={(e) => setMaxLength(Number(e.target.value) || 60)} className={`${INPUT_CLS} w-20`} />
        </label>
      </div>
      <input type="text" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Task or PR title..." className={`${INPUT_CLS} w-full`} />

      <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-950 p-4 font-mono text-xs text-zinc-100 dark:border-zinc-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="break-all text-sm font-semibold text-emerald-400">{branch}</span>
          <div className="flex items-center gap-2">
            <CopyButton text={branch} label="Copy Branch" />
            <CopyButton text={`git switch -c ${branch}`} label="Copy Command" />
          </div>
        </div>
        <div className="text-zinc-400">git switch -c {branch}</div>
      </div>
    </div>
  );
}

function SemverCalculatorTool() {
  const [version, setVersion] = useState("2.4.1");
  const [compareTo, setCompareTo] = useState("2.10.0-rc.1");
  const [range, setRange] = useState("^2.0.0");

  const parsed = useMemo(() => parseSemverStrict(version), [version]);
  const cmp = useMemo(() => compareSemver(version, compareTo), [version, compareTo]);
  const sat = useMemo(() => satisfiesSemverRange(version, range), [version, range]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-500">Version A</label>
          <input type="text" value={version} onChange={(e) => setVersion(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-500">Compare Against (Version B)</label>
          <input type="text" value={compareTo} onChange={(e) => setCompareTo(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-500">npm Range Test (Version A)</label>
          <input type="text" value={range} onChange={(e) => setRange(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} />
        </div>
      </div>

      {parsed ? (
        <div className="grid gap-3 sm:grid-cols-4">
          {(["major", "minor", "patch", "prerelease"] as const).map((kind) => {
            const next = bumpSemver(version, kind) ?? "";
            return (
              <div key={kind} className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="text-[11px] uppercase text-zinc-500">Next {kind}</div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="font-mono text-sm font-semibold">{next}</span>
                  <button type="button" onClick={() => setVersion(next)} className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400">
                    Use
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          Invalid SemVer string in Version A. Expected format: MAJOR.MINOR.PATCH[-prerelease][+build].
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-xs text-zinc-500">Comparison Result</div>
          <div className="mt-1 font-mono text-sm font-semibold">
            {cmp === null
              ? "Enter two valid SemVer strings."
              : cmp === 0
                ? `${version} == ${compareTo}`
                : cmp > 0
                  ? `${version} > ${compareTo} (newer)`
                  : `${version} < ${compareTo} (older)`}
          </div>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="text-xs text-zinc-500">Range Satisfaction ({range})</div>
          <div className={`mt-1 font-mono text-sm font-semibold ${sat.matches ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400"}`}>
            {sat.error ? sat.error : sat.matches ? `✓ ${version} satisfies ${range}` : `✗ ${version} does not satisfy ${range}`}
          </div>
        </div>
      </div>
    </div>
  );
}

function GitHubUrlParserTool() {
  const [url, setUrl] = useState("https://github.com/vercel/next.js/blob/canary/packages/next/package.json");
  const parsed = useMemo(() => parseGitHubUrl(url), [url]);

  return (
    <div className="space-y-4">
      <input type="text" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/owner/repo/blob/main/file.ts" className={`${INPUT_CLS} w-full font-mono`} />

      {parsed.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {parsed.error}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["Owner / Repo", `${parsed.owner}/${parsed.repo}`],
            ["Resource Kind", parsed.kind],
            ["Branch / Ref", parsed.ref || "—"],
            ["File Path", parsed.path || "—"],
            ["HTTPS Clone", parsed.httpsClone],
            ["SSH Clone", parsed.sshClone],
            ["Raw File URL", parsed.rawUrl],
            ["Archive ZIP URL", parsed.zipUrl],
          ].map(([label, val]) => (
            <div key={label} className="min-w-0 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-500">{label}</span>
                {val !== "—" && <CopyButton text={val} />}
              </div>
              <div className="mt-1 break-all font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">{val}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
