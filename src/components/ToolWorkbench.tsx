"use client";

import { useMemo, useState } from "react";
import { AlertCircle, Check, Copy, Download, RefreshCw, RotateCcw } from "lucide-react";
import type { Tool } from "@/lib/tools";
import { copyToClipboard } from "@/lib/clipboard";
import DevDataWorkbench, { DEV_DATA_SLUGS } from "@/components/DevDataWorkbench";
import DevCodeAndPlaygroundsWorkbench, { DEV_CODE_PLAYGROUND_SLUGS } from "@/components/DevCodeAndPlaygroundsWorkbench";
import DevEncodingAndInspectWorkbench, { DEV_ENCODING_INSPECT_SLUGS } from "@/components/DevEncodingAndInspectWorkbench";
import DevHttpAndGitWorkbench, { DEV_HTTP_GIT_SLUGS } from "@/components/DevHttpAndGitWorkbench";
import DevNetworkAndLayoutWorkbench, { DEV_NETWORK_LAYOUT_SLUGS } from "@/components/DevNetworkAndLayoutWorkbench";
import DevCryptoAndVisualWorkbench, { DEV_CRYPTO_VISUAL_SLUGS } from "@/components/DevCryptoAndVisualWorkbench";
import DataCsvWorkbench, { DATA_CSV_SLUGS } from "@/components/DataCsvWorkbench";
import FilesSecurityWorkbench, { FILES_SECURITY_SLUGS } from "@/components/FilesSecurityWorkbench";
import MathAndFinanceWorkbench, { MATH_FINANCE_SLUGS } from "@/components/MathAndFinanceWorkbench";
import TimeAndQrWorkbench, { TIME_QR_SLUGS } from "@/components/TimeAndQrWorkbench";
import {
  HTTP_STATUS_CODES,
  binaryToText,
  calculateChmod,
  cleanUrl,
  computeLineDiff,
  contrastRatio,
  convertIdentifierCase,
  convertMorse,
  convertNumberBase,
  convertTimestamp,
  decodeBase64,
  decodeHex,
  decodeHtmlEntities,
  decodeJwt,
  decodeUrl,
  digestText,
  encodeBase64,
  encodeHex,
  encodeHtmlEntities,
  encodeUrl,
  escapeJsonString,
  escapeRegex,
  explainCron,
  flattenJson,
  formatJson,
  formatSql,
  formatXml,
  generateNanoIds,
  generatePassphrase,
  generatePasswords,
  generatePin,
  generateRandomBase64,
  generateRandomHex,
  jsonToTypeScript,
  minifyCss,
  minifyJson,
  minifySql,
  parseColor,
  parseSemver,
  parseUrl,
  rot13,
  sortJsonKeys,
  testRegex,
  textToBinary,
  unescapeJsonString,
  unflattenJson,
  validateJson,
  type ToolResult,
} from "@/lib/engines/developer";
import {
  analyzeCsv,
  cleanCsv,
  computeStatistics,
  convertCsvDelimiter,
  csvToJson,
  csvToSql,
  jsonToCsv,
} from "@/lib/engines/data";
import {
  addLineNumbers,
  analyzeText,
  cleanText,
  extractMarkdownLinks,
  extractMarkdownToc,
  extractPattern,
  findAndReplace,
  generateLoremIpsum,
  markdownToSafeHtml,
  redactText,
  removeDuplicateLines,
  removeEmptyLines,
  reverseLines,
  shuffleLines,
  sortLines,
  splitSocialThread,
  stripHtmlTags,
} from "@/lib/engines/text";

const SAMPLE_INPUTS: Record<string, string> = {
  "json-formatter": '{"project":"ALLKIT","localOnly":true,"tools":["json","pdf","image"],"meta":{"version":2}}',
  "json-minifier": '{\n  "name": "ALLKIT",\n  "privacy": "local-first"\n}',
  "json-validator": '{"status": "ok", "items": [1, 2, 3]}',
  "json-sort-keys": '{"zeta": 1, "alpha": {"d": 4, "b": 2}}',
  "json-flatten": '{"user": {"name": "Ada", "roles": ["admin", "dev"]}}',
  "json-unflatten": '{"user.name": "Ada", "user.role": "admin"}',
  "json-to-typescript": '{"id": 101, "title": "ALLKIT", "tags": ["fast", "private"], "active": true}',
  "json-to-csv": '[{"name":"Ada","role":"Engineer","score":98},{"name":"Grace","role":"Architect","score":99}]',
  "csv-to-json": 'name,city,score\n"Doe, Jane","Austin, TX",98\nBob,Denver,84',
  "csv-analyzer": 'name,department,salary\nAda,Engineering,145000\nBob,Design,120000\nCara,Engineering,150000',
  "csv-cleaner": 'name,email\nAda,ada@example.com\nAda,ada@example.com\n  ,  \nBob,bob@example.com',
  "csv-duplicates": 'id,item\n1,Apple\n2,Banana\n1,Apple',
  "csv-to-sql": 'id,name,active\n1,Ada,1\n2,Linus,1',
  "tsv-to-csv": 'name\trole\tcity\nAda\tEngineer\tLondon\nGrace\tAdmiral\tNew York',
  "csv-to-tsv": 'name,role,city\nAda,Engineer,London\nGrace,Admiral,New York',
  "statistics-calculator": "12, 18, 22, 25, 29, 34, 41, 55",
  "standard-deviation": "10, 12, 23, 23, 16, 23, 21, 16",
  "percentile-calculator": "14, 19, 21, 24, 29, 35, 42, 48, 63, 77",
  "average-calculator": "88, 92, 79, 95, 84",
  "base64": "Hello ALLKIT — 100% browser local!",
  "base64-decode": "SGVsbG8gQUxMS0lUIOKAlCAxMDAlIGJyb3dzZXIgbG9jYWwh",
  "url-encoder": "https://allkit.dev/search?q=json formatter&lang=en",
  "url-decoder": "https%3A%2F%2Fallkit.dev%2Fsearch%3Fq%3Djson%20formatter%26lang%3Den",
  "url-parser": "https://allkit.dev/tools/json-formatter?tab=format&indent=2#preview",
  "url-cleaner": "https://example.com/article?id=42&utm_source=newsletter&utm_medium=email&fbclid=abc123",
  "utm-cleaner": "https://example.com/pricing?plan=pro&utm_campaign=launch&utm_source=x",
  "html-entities": '<div class="card">5 < 10 & "ALLKIT"</div>',
  "html-decode": "&lt;div class=&quot;card&quot;&gt;5 &lt; 10 &amp; &quot;ALLKIT&quot;&lt;/div&gt;",
  "hex-encoder": "ALLKIT",
  "hex-decoder": "41 4c 4c 4b 49 54",
  "binary-converter": "Hi",
  "rot13": "Privacy first browser tools",
  "morse-code": "SOS ALLKIT",
  "timestamp-converter": "1735689600",
  "unix-timestamp": "1735689600",
  "cron-helper": "*/15 9-17 * * 1-5",
  "sql-formatter": "select u.id, u.name, count(o.id) from users u left join orders o on o.user_id = u.id where u.active = 1 group by u.id order by u.name",
  "sql-minifier": "SELECT id, name\n-- filter active\nFROM users\nWHERE active = 1;",
  "xml-formatter": "<toolkit><name>ALLKIT</name><tools><tool>JSON</tool><tool>PDF</tool></tools></toolkit>",
  "css-minifier": ".card {\n  /* clean border */\n  padding: 16px;\n  border: 1px solid #e4e4e7;\n}",
  "semver-parser": "2.4.1-beta.2+build.90",
  "number-base-converter": "255",
  "markdown-editor": "# ALLKIT Release Notes\n\nEverything runs **locally in your browser** with zero uploads.\n\n- Fast native Web APIs\n- Clean light and dark themes\n- Export ready results\n\n```ts\nconst ready = true;\n```",
  "markdown-preview": "## Quick Preview\n\nWrite **bold**, *italic*, `inline code`, and [links](https://example.com).",
  "markdown-to-html": "# Heading\n\nA paragraph with **strong** emphasis.",
  "markdown-toc": "# Overview\n## Installation\n### Browser Support\n## Privacy",
  "markdown-link-extractor": "Read [Docs](https://example.com/docs) and [Changelog](https://example.com/changelog).",
  "remove-duplicate-lines": "apple\nbanana\napple\ncherry\nbanana",
  "sort-lines": "delta\nalpha\ncharlie\nbravo",
  "reverse-lines": "First line\nSecond line\nThird line",
  "strip-html-tags": "<article><h2>Headline</h2><p>Clean <strong>plain</strong> text.</p></article>",
  "extract-emails": "Contact support@allkit.dev or security@example.org for details.",
  "extract-urls": "Visit https://allkit.dev and https://developer.mozilla.org/en-US/docs/Web",
  "text-redactor": "Send receipt to jane.doe@acme.com or call 555-867-5309.",
  "thread-splitter": "Building local-first browser utilities keeps sensitive documents on the user's machine. Modern browsers include Canvas, Web Crypto, and binary Blob APIs capable of handling images, PDFs, archives, and structured data without uploading a single byte to remote servers.",
};

const SAMPLE_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyXzQ2MiIsIm5hbWUiOiJBZGEgTG92ZWxhY2UiLCJyb2xlIjoiYWRtaW4iLCJpYXQiOjE3MDAwMDAwMDAsImV4cCI6NDEwMjQ0NDgwMH0.signature-preview-only";

function downloadText(name: string, text: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ToolWorkbench({ tool }: { tool: Tool }) {
  if (DEV_DATA_SLUGS.has(tool.slug)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <DevDataWorkbench tool={tool} />
      </div>
    );
  }
  if (DEV_CODE_PLAYGROUND_SLUGS.has(tool.slug)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <DevCodeAndPlaygroundsWorkbench tool={tool} />
      </div>
    );
  }
  if (DEV_ENCODING_INSPECT_SLUGS.has(tool.slug)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <DevEncodingAndInspectWorkbench tool={tool} />
      </div>
    );
  }
  if (DEV_HTTP_GIT_SLUGS.has(tool.slug)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <DevHttpAndGitWorkbench tool={tool} />
      </div>
    );
  }
  if (DEV_NETWORK_LAYOUT_SLUGS.has(tool.slug)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <DevNetworkAndLayoutWorkbench tool={tool} />
      </div>
    );
  }
  if (DEV_CRYPTO_VISUAL_SLUGS.has(tool.slug)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <DevCryptoAndVisualWorkbench tool={tool} />
      </div>
    );
  }
  if (DATA_CSV_SLUGS.has(tool.slug)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <DataCsvWorkbench tool={tool} />
      </div>
    );
  }
  if (FILES_SECURITY_SLUGS.has(tool.slug)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <FilesSecurityWorkbench tool={tool} />
      </div>
    );
  }
  if (MATH_FINANCE_SLUGS.has(tool.slug)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <MathAndFinanceWorkbench tool={tool} />
      </div>
    );
  }
  if (TIME_QR_SLUGS.has(tool.slug)) {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <TimeAndQrWorkbench tool={tool} />
      </div>
    );
  }
  return <CoreToolWorkbench tool={tool} />;
}

function CoreToolWorkbench({ tool }: { tool: Tool }) {
  const [input, setInput] = useState("");
  const [output, setOutput] = useState("");
  const [meta, setMeta] = useState<Record<string, string | number> | undefined>(undefined);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  // Specialized states
  const [regexPattern, setRegexPattern] = useState("(\\w+)@([\\w.-]+)");
  const [regexFlags, setRegexFlags] = useState("g");
  const [regexText, setRegexText] = useState("Email ada@allkit.dev or team@example.org today.");

  const [diffLeft, setDiffLeft] = useState("line one\nold value\nshared footer");
  const [diffRight, setDiffRight] = useState("line one\nnew value\nextra line\nshared footer");

  const [jwtInput, setJwtInput] = useState("");

  const [pwLen, setPwLen] = useState(20);
  const [pwCount, setPwCount] = useState(5);
  const [pwUpper, setPwUpper] = useState(true);
  const [pwLower, setPwLower] = useState(true);
  const [pwNums, setPwNums] = useState(true);
  const [pwSyms, setPwSyms] = useState(true);

  const [colorPrimary, setColorPrimary] = useState("#2563EB");
  const [colorBg, setColorBg] = useState("#FFFFFF");

  const [chmodState, setChmodState] = useState({
    owner: { r: true, w: true, x: true },
    group: { r: true, w: false, x: true },
    public: { r: true, w: false, x: true },
  });

  const [httpQuery, setHttpQuery] = useState("");
  const [findTerm, setFindTerm] = useState("");
  const [replaceTerm, setReplaceTerm] = useState("");
  const [findCase, setFindCase] = useState(false);
  const [findRegex, setFindRegex] = useState(false);
  const [fromBase, setFromBase] = useState(10);

  const copyValue = async (text: string) => {
    await copyToClipboard(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  // --- 1. Regex Tester ---
  const regexEval = useMemo(
    () => (tool.slug === "regex-tester" ? testRegex(regexPattern, regexFlags, regexText) : null),
    [tool.slug, regexPattern, regexFlags, regexText],
  );
  const diffResult = useMemo(
    () => (tool.slug === "diff-checker" || tool.slug === "text-diff" ? computeLineDiff(diffLeft, diffRight) : null),
    [tool.slug, diffLeft, diffRight],
  );
  if (tool.slug === "regex-tester") {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-[1fr_140px]">
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Regular expression pattern
            <input
              value={regexPattern}
              onChange={(e) => setRegexPattern(e.target.value)}
              placeholder="e.g. (\w+)@([\w.-]+)"
              className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </label>
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Flags
            <input
              value={regexFlags}
              onChange={(e) => setRegexFlags(e.target.value)}
              placeholder="gi"
              className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </label>
        </div>
        <label className="mt-4 block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
          Test string
          <textarea
            value={regexText}
            onChange={(e) => setRegexText(e.target.value)}
            className="mt-1.5 h-40 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
          />
        </label>
        {regexEval?.error ? (
          <p className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle size={16} /> {regexEval.error}
          </p>
        ) : (
          <div className="mt-5">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              <span>Matches ({regexEval?.matches.length ?? 0})</span>
              {regexEval && regexEval.matches.length > 0 && (
                <button
                  type="button"
                  onClick={() => copyValue(regexEval.matches.map((m) => m.match).join("\n"))}
                  className="flex items-center gap-1 text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy matches"}
                </button>
              )}
            </div>
            {regexEval?.matches.length ? (
              <div className="divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                {regexEval.matches.map((m, idx) => (
                  <div key={`${m.index}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 font-mono text-xs">
                    <span className="font-semibold text-blue-700 dark:text-blue-400">{m.match}</span>
                    <span className="text-zinc-500 dark:text-zinc-400">
                      index {m.index}{m.groups.length ? ` · groups: [${m.groups.join(", ")}]` : ""}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">No matches found.</p>
            )}
          </div>
        )}
      </div>
    );
  }

  // --- 2. Diff Checker ---
  if (tool.slug === "diff-checker" || tool.slug === "text-diff") {
    const unified = diffResult?.lines.map((l) => `${l.type === "add" ? "+" : l.type === "remove" ? "-" : " "} ${l.text}`).join("\n") ?? "";
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Original text
            <textarea value={diffLeft} onChange={(e) => setDiffLeft(e.target.value)} className="mt-1.5 h-48 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
          </label>
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Modified text
            <textarea value={diffRight} onChange={(e) => setDiffRight(e.target.value)} className="mt-1.5 h-48 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex gap-4 font-mono tabular-nums">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">+{diffResult?.added ?? 0} added</span>
            <span className="font-semibold text-red-700 dark:text-red-400">-{diffResult?.removed ?? 0} removed</span>
            <span className="text-zinc-500 dark:text-zinc-400">{diffResult?.unchanged ?? 0} unchanged</span>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={() => copyValue(unified)} className="flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 font-medium dark:border-zinc-700">
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied diff" : "Copy diff"}
            </button>
            <button type="button" onClick={() => { setDiffLeft(""); setDiffRight(""); }} className="flex items-center gap-1 rounded-md border border-zinc-200 px-2.5 py-1 font-medium dark:border-zinc-700">
              <RotateCcw size={13} /> Clear
            </button>
          </div>
        </div>
        <div className="mt-3 max-h-80 overflow-auto rounded-xl border border-zinc-200 font-mono text-xs dark:border-zinc-800">
          {diffResult?.lines.map((line, idx) => (
            <div
              key={idx}
              className={`flex gap-3 px-3 py-1 ${
                line.type === "add"
                  ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                  : line.type === "remove"
                    ? "bg-red-50 text-red-900 dark:bg-red-950/50 dark:text-red-200"
                    : "text-zinc-700 dark:text-zinc-300"
              }`}
            >
              <span className="w-4 shrink-0 select-none font-bold">{line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}</span>
              <span className="whitespace-pre-wrap break-all">{line.text || " "}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // --- 3. JWT Decoder ---
  if (tool.slug === "jwt-decoder" || tool.slug === "jwt-inspect") {
    const decoded = jwtInput.trim() ? decodeJwt(jwtInput) : null;
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="mb-2 flex items-center justify-between">
          <label htmlFor="jwt-input" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">JWT token</label>
          <div className="flex gap-2">
            <button type="button" onClick={() => setJwtInput(SAMPLE_JWT)} className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">Load sample JWT</button>
            <button type="button" onClick={() => setJwtInput("")} className="text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white">Clear</button>
          </div>
        </div>
        <textarea
          id="jwt-input"
          value={jwtInput}
          onChange={(e) => setJwtInput(e.target.value)}
          placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
          className="h-28 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-xs break-all dark:border-zinc-700 dark:bg-zinc-950"
        />
        {decoded?.error && (
          <p className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle size={16} /> {decoded.error}
          </p>
        )}
        {decoded?.data && (
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">Header</span>
                <button type="button" onClick={() => copyValue(JSON.stringify(decoded.data!.header, null, 2))} className="text-xs font-medium text-blue-600 dark:text-blue-400">Copy</button>
              </div>
              <pre className="overflow-auto font-mono text-xs text-zinc-900 dark:text-zinc-100">{JSON.stringify(decoded.data.header, null, 2)}</pre>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Payload {decoded.data.isExpired !== null ? (decoded.data.isExpired ? "· Expired" : "· Active") : ""}
                </span>
                <button type="button" onClick={() => copyValue(JSON.stringify(decoded.data!.payload, null, 2))} className="text-xs font-medium text-blue-600 dark:text-blue-400">Copy</button>
              </div>
              <pre className="overflow-auto font-mono text-xs text-zinc-900 dark:text-zinc-100">{JSON.stringify(decoded.data.payload, null, 2)}</pre>
              {decoded.data.expiresAt && <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">Expires: {decoded.data.expiresAt}</p>}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- 4. Password Generator ---
  if (tool.slug === "password-generator") {
    const gen = () => {
      const res = generatePasswords({ length: pwLen, upper: pwUpper, lower: pwLower, numbers: pwNums, symbols: pwSyms, count: pwCount });
      if (res.error) { setError(res.error); setOutput(""); return; }
      setError("");
      setOutput(res.passwords.join("\n"));
      setMeta({ Entropy: `${res.entropyBits} bits`, Strength: res.strength });
    };
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="space-y-4">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Length: <span className="font-mono text-zinc-900 dark:text-white">{pwLen}</span>
              <input type="range" min={8} max={64} value={pwLen} onChange={(e) => setPwLen(Number(e.target.value))} className="mt-2 w-full" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Quantity: <span className="font-mono text-zinc-900 dark:text-white">{pwCount}</span>
              <input type="range" min={1} max={20} value={pwCount} onChange={(e) => setPwCount(Number(e.target.value))} className="mt-2 w-full" />
            </label>
            <div className="grid grid-cols-2 gap-2.5 text-sm">
              {[
                { label: "Uppercase (A–Z)", val: pwUpper, set: setPwUpper },
                { label: "Lowercase (a–z)", val: pwLower, set: setPwLower },
                { label: "Numbers (0–9)", val: pwNums, set: setPwNums },
                { label: "Symbols (!@#$)", val: pwSyms, set: setPwSyms },
              ].map((opt) => (
                <label key={opt.label} className="flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-medium dark:border-zinc-800">
                  <input type="checkbox" checked={opt.val} onChange={(e) => opt.set(e.target.checked)} />
                  {opt.label}
                </label>
              ))}
            </div>
            <button type="button" onClick={gen} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200">
              <RefreshCw size={15} /> Generate secure passwords
            </button>
            {error && <p className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {meta ? `${meta.Strength} · ${meta.Entropy}` : "Generated output"}
              </span>
              {output && (
                <button type="button" onClick={() => copyValue(output)} className="flex items-center gap-1 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy all"}
                </button>
              )}
            </div>
            <textarea
              readOnly
              value={output}
              placeholder="Click Generate to create cryptographically random passwords..."
              className="h-56 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
        </div>
      </div>
    );
  }

  // --- 5. Color Tools & Contrast Checker ---
  if (tool.slug === "color-tools" || tool.slug === "contrast-checker") {
    const parsed = parseColor(colorPrimary);
    const wcag = contrastRatio(colorPrimary, colorBg);
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Foreground / Primary color
            <div className="mt-1.5 flex items-center gap-2">
              <input type="color" value={parsed.color?.hex || "#2563EB"} onChange={(e) => setColorPrimary(e.target.value.toUpperCase())} className="h-11 w-14 cursor-pointer rounded border border-zinc-200 dark:border-zinc-700" />
              <input value={colorPrimary} onChange={(e) => setColorPrimary(e.target.value)} className="h-11 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </div>
          </label>
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Background color (for WCAG contrast)
            <div className="mt-1.5 flex items-center gap-2">
              <input type="color" value={parseColor(colorBg).color?.hex || "#FFFFFF"} onChange={(e) => setColorBg(e.target.value.toUpperCase())} className="h-11 w-14 cursor-pointer rounded border border-zinc-200 dark:border-zinc-700" />
              <input value={colorBg} onChange={(e) => setColorBg(e.target.value)} className="h-11 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </div>
          </label>
        </div>

        {parsed.error ? (
          <p className="mt-4 text-sm text-red-600 dark:text-red-400">{parsed.error}</p>
        ) : parsed.color && (
          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <div className="space-y-2.5">
              {[
                { label: "HEX", val: parsed.color.hex },
                { label: "RGB", val: parsed.color.cssRgb },
                { label: "HSL", val: parsed.color.cssHsl },
                { label: "CMYK", val: parsed.color.cssCmyk },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-950">
                  <span className="text-xs font-semibold text-zinc-500">{item.label}</span>
                  <span className="font-mono text-sm font-semibold">{item.val}</span>
                  <button type="button" onClick={() => copyValue(item.val)} className="text-xs font-medium text-blue-600 dark:text-blue-400">Copy</button>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-zinc-200 p-5 dark:border-zinc-800" style={{ backgroundColor: parseColor(colorBg).color?.hex || "#FFFFFF", color: parsed.color.hex }}>
              <p className="text-2xl font-bold">Contrast Preview</p>
              <p className="mt-1 text-sm">The quick brown fox jumps over the lazy dog.</p>
              {wcag.ratio !== undefined && (
                <div className="mt-5 border-t border-current/20 pt-3 font-mono text-xs">
                  <p className="text-base font-bold">Ratio {wcag.ratio}:1</p>
                  <p className="mt-1">
                    AA Normal: {wcag.aaNormal ? "Pass" : "Fail"} · AA Large: {wcag.aaLarge ? "Pass" : "Fail"} · AAA: {wcag.aaaNormal ? "Pass" : "Fail"}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- 6. Chmod Calculator ---
  if (tool.slug === "chmod-calculator") {
    const res = calculateChmod(chmodState);
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-3">
          {(["owner", "group", "public"] as const).map((role) => (
            <div key={role} className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
              <p className="mb-3 text-sm font-semibold capitalize">{role}</p>
              {(["r", "w", "x"] as const).map((bit) => (
                <label key={bit} className="mt-2 flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={chmodState[role][bit]}
                    onChange={(e) => setChmodState((prev) => ({ ...prev, [role]: { ...prev[role], [bit]: e.target.checked } }))}
                  />
                  {bit === "r" ? "Read (4)" : bit === "w" ? "Write (2)" : "Execute (1)"}
                </label>
              ))}
            </div>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 font-mono dark:border-zinc-800 dark:bg-zinc-950">
          <div>
            <p className="text-2xl font-bold tabular-nums">{res.octal} <span className="text-base font-normal text-zinc-500">({res.symbolic})</span></p>
            <p className="mt-1 text-xs text-zinc-500">{res.command}</p>
          </div>
          <button type="button" onClick={() => copyValue(res.command)} className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900">
            {copied ? <Check size={13} /> : <Copy size={13} />} Copy command
          </button>
        </div>
      </div>
    );
  }

  // --- 7. HTTP Status Reference ---
  if (tool.slug === "http-status") {
    const q = httpQuery.trim().toLowerCase();
    const filtered = HTTP_STATUS_CODES.filter(
      (item) => !q || String(item.code).includes(q) || item.text.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q),
    );
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <input
          value={httpQuery}
          onChange={(e) => setHttpQuery(e.target.value)}
          placeholder="Search HTTP status code (e.g. 404, unauthorized, rate limit)..."
          className="h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
        />
        <div className="mt-4 divide-y divide-zinc-100 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {filtered.map((item) => (
            <div key={item.code} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
              <div className="flex items-center gap-3">
                <span className="font-mono font-bold tabular-nums text-blue-600 dark:text-blue-400">{item.code}</span>
                <span className="font-semibold">{item.text}</span>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">{item.desc}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // --- 8. Live Text Metrics & Social Counter ---
  const isMetricsTool = [
    "word-counter", "character-counter", "sentence-counter", "paragraph-counter",
    "line-counter", "reading-time", "text-analyzer", "social-character-counter",
  ].includes(tool.slug);

  if (isMetricsTool) {
    const metrics = analyzeText(input);
    const limits = [
      { name: "X / Twitter", max: 280 },
      { name: "LinkedIn Post", max: 3000 },
      { name: "Instagram Caption", max: 2200 },
      { name: "Meta Description", max: 160 },
    ];
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "Words", val: metrics.words },
            { label: "Characters", val: metrics.characters },
            { label: "Sentences", val: metrics.sentences },
            { label: "Reading time", val: `${metrics.readingTimeMinutes} min` },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{stat.label}</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{stat.val}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {metrics.charactersNoSpaces} chars (no spaces) · {metrics.paragraphs} paragraphs · {metrics.lines} lines
          </span>
          <button type="button" onClick={() => setInput("")} className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-white">
            <RotateCcw size={13} /> Clear
          </button>
        </div>
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Start typing or paste text for live analysis..."
          className="mt-2 h-56 w-full resize-none rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950"
        />
        {tool.slug === "social-character-counter" && (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
            {limits.map((lim) => {
              const remaining = lim.max - metrics.characters;
              return (
                <div key={lim.name} className="flex items-center justify-between rounded-lg border border-zinc-200 px-3.5 py-2 text-xs dark:border-zinc-800">
                  <span className="font-semibold">{lim.name} ({lim.max})</span>
                  <span className={`font-mono font-semibold tabular-nums ${remaining < 0 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>
                    {remaining >= 0 ? `${remaining} left` : `${Math.abs(remaining)} over`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // --- 9. Live Markdown Editor & Preview (Safe Escaped HTML) ---
  if (tool.slug === "markdown-editor" || tool.slug === "markdown-preview") {
    const safeHtml = markdownToSafeHtml(input);
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="grid md:grid-cols-2">
          <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 md:border-b-0 md:border-r sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">Markdown</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setInput(SAMPLE_INPUTS["markdown-editor"])} className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium dark:border-zinc-700">Load sample</button>
                <button type="button" onClick={() => setInput("")} className="text-xs text-zinc-500">Clear</button>
              </div>
            </div>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="# Heading&#10;&#10;Write **Markdown** here..."
              className="h-80 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div className="p-5 sm:p-6">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">Live preview</span>
              {safeHtml && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => copyValue(safeHtml)} className="text-xs font-semibold text-blue-600 dark:text-blue-400">{copied ? "Copied HTML" : "Copy HTML"}</button>
                  <button type="button" onClick={() => downloadText("document.html", safeHtml, "text/html")} className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Download HTML</button>
                </div>
              )}
            </div>
            <div
              className="h-80 overflow-y-auto rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm leading-relaxed dark:border-zinc-800 dark:bg-zinc-950 [&_blockquote]:border-l-2 [&_blockquote]:border-zinc-300 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:bg-zinc-200/70 [&_code]:px-1 [&_code]:font-mono [&_code]:text-xs [&_h1]:mb-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-xl [&_h2]:font-bold [&_h3]:mb-2 [&_h3]:mt-3 [&_h3]:text-lg [&_h3]:font-semibold [&_p]:mb-3 [&_pre]:mb-3 [&_pre]:overflow-x-auto [&_pre]:rounded-lg [&_pre]:bg-zinc-900 [&_pre]:p-3 [&_pre]:text-zinc-100 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 dark:[&_code]:bg-zinc-800"
              dangerouslySetInnerHTML={{ __html: safeHtml || '<p class="text-zinc-400">Rendered preview appears here...</p>' }}
            />
          </div>
        </div>
      </div>
    );
  }

  // --- 10. Unified Dev / Data / Text Action Runner ---
  const applyResult = (res: ToolResult) => {
    if (res.error) {
      setError(res.error);
      setOutput("");
      setMeta(undefined);
    } else {
      setError("");
      setOutput(res.output);
      setMeta(res.meta);
    }
  };

  const runAction = async (action: string) => {
    setError("");
    try {
      switch (tool.slug) {
        case "json-formatter":
        case "json-studio":
        case "json-viewer":
          applyResult(action === "minify" ? minifyJson(input) : action === "sort" ? sortJsonKeys(input) : formatJson(input));
          break;
        case "json-minifier": applyResult(minifyJson(input)); break;
        case "json-validator": applyResult(validateJson(input)); break;
        case "json-sort-keys": applyResult(sortJsonKeys(input)); break;
        case "json-flatten": applyResult(flattenJson(input)); break;
        case "json-unflatten": applyResult(unflattenJson(input)); break;
        case "json-escape": applyResult(escapeJsonString(input)); break;
        case "json-unescape": applyResult(unescapeJsonString(input)); break;
        case "json-to-typescript": applyResult(jsonToTypeScript(input)); break;
        case "csv-to-json": applyResult(csvToJson(input)); break;
        case "json-to-csv": applyResult(jsonToCsv(input)); break;
        case "tsv-to-csv": applyResult(convertCsvDelimiter(input, "\t", ",")); break;
        case "csv-to-tsv": applyResult(convertCsvDelimiter(input, ",", "\t")); break;
        case "csv-delimiter-converter": applyResult(convertCsvDelimiter(input, ",", action === "semicolon" ? ";" : "\t")); break;
        case "csv-analyzer":
        case "csv-validator":
        case "csv-studio": applyResult(analyzeCsv(input)); break;
        case "csv-cleaner":
        case "csv-duplicates": applyResult(cleanCsv(input, true)); break;
        case "csv-to-sql": applyResult(csvToSql(input)); break;
        case "statistics-calculator":
        case "standard-deviation":
        case "percentile-calculator":
        case "average-calculator": applyResult(computeStatistics(input)); break;
        case "base64": applyResult(action === "decode" ? decodeBase64(input) : encodeBase64(input)); break;
        case "base64-decode": applyResult(decodeBase64(input)); break;
        case "url-encoder": applyResult(action === "decode" ? decodeUrl(input) : encodeUrl(input)); break;
        case "url-decoder": applyResult(decodeUrl(input)); break;
        case "url-parser": applyResult(parseUrl(input)); break;
        case "url-cleaner":
        case "utm-cleaner": applyResult(cleanUrl(input)); break;
        case "html-entities": applyResult(action === "decode" ? decodeHtmlEntities(input) : encodeHtmlEntities(input)); break;
        case "html-decode": applyResult(decodeHtmlEntities(input)); break;
        case "hex-encoder": applyResult(encodeHex(input)); break;
        case "hex-decoder": applyResult(decodeHex(input)); break;
        case "binary-converter": applyResult(action === "decode" ? binaryToText(input) : textToBinary(input)); break;
        case "rot13": applyResult(rot13(input)); break;
        case "morse-code": applyResult(convertMorse(input, action === "decode" ? "decode" : "encode")); break;
        case "number-base-converter": applyResult(convertNumberBase(input, fromBase)); break;
        case "uuid-generator": setOutput(Array.from({ length: 10 }, () => crypto.randomUUID()).join("\n")); break;
        case "nanoid-generator": setOutput(generateNanoIds(10, 21).join("\n")); break;
        case "passphrase-generator": setOutput(Array.from({ length: 5 }, () => generatePassphrase(5, "-", action === "cap")).join("\n")); break;
        case "random-hex":
        case "secret-generator":
        case "random-string": setOutput(Array.from({ length: 5 }, () => generateRandomHex(32)).join("\n")); break;
        case "random-base64": setOutput(Array.from({ length: 5 }, () => generateRandomBase64(32)).join("\n")); break;
        case "pin-generator": setOutput(generatePin(Number(action) || 6, 8).join("\n")); break;
        case "hash-generator": {
          const alg = (action as "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512") || "SHA-256";
          setOutput(await digestText(input, alg));
          setMeta({ Algorithm: alg });
          break;
        }
        case "regex-escape": applyResult(escapeRegex(input)); break;
        case "timestamp-converter":
        case "unix-timestamp":
        case "iso-8601-formatter": applyResult(convertTimestamp(action === "now" ? "" : input)); break;
        case "cron-helper": applyResult(explainCron(input)); break;
        case "semver-parser": applyResult(parseSemver(input)); break;
        case "sql-formatter": applyResult(formatSql(input)); break;
        case "sql-minifier": applyResult(minifySql(input)); break;
        case "xml-formatter": applyResult(formatXml(input)); break;
        case "css-minifier": applyResult(minifyCss(input)); break;
        case "slug-generator":
        case "camel-case":
        case "pascal-case":
        case "snake-case":
        case "kebab-case":
        case "constant-case":
        case "dot-case":
        case "path-case":
        case "lowercase":
        case "uppercase":
        case "title-case":
        case "sentence-case":
          applyResult(convertIdentifierCase(input, tool.slug));
          break;
        case "case-converter":
          applyResult(convertIdentifierCase(input, action));
          break;
        case "text-cleaner":
        case "trim-whitespace":
        case "remove-extra-spaces": applyResult(cleanText(input)); break;
        case "remove-duplicate-lines": applyResult(removeDuplicateLines(input, action !== "insensitive")); break;
        case "sort-lines": applyResult(sortLines(input, (action as "asc" | "desc" | "length" | "numeric") || "asc")); break;
        case "reverse-lines": applyResult(reverseLines(input, action === "characters" ? "characters" : "lines")); break;
        case "remove-empty-lines": applyResult(removeEmptyLines(input)); break;
        case "shuffle-lines": applyResult(shuffleLines(input)); break;
        case "strip-html-tags": applyResult(stripHtmlTags(input)); break;
        case "line-numbers": applyResult(addLineNumbers(input)); break;
        case "find-replace": applyResult(findAndReplace(input, findTerm, replaceTerm, findRegex, findCase)); break;
        case "extract-urls": applyResult(extractPattern(input, "urls")); break;
        case "extract-emails": applyResult(extractPattern(input, "emails")); break;
        case "extract-hashtags": applyResult(extractPattern(input, "hashtags")); break;
        case "extract-mentions": applyResult(extractPattern(input, "mentions")); break;
        case "extract-numbers": applyResult(extractPattern(input, "numbers")); break;
        case "markdown-to-html": setOutput(markdownToSafeHtml(input)); break;
        case "markdown-toc": applyResult(extractMarkdownToc(input)); break;
        case "markdown-link-extractor": applyResult(extractMarkdownLinks(input)); break;
        case "lorem-ipsum": setOutput(generateLoremIpsum(Number(action) || 3)); break;
        case "text-redactor": applyResult(redactText(input)); break;
        case "thread-splitter": applyResult(splitSocialThread(input, Number(action) || 280)); break;
        default:
          setError("No action configured for this tool.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to process input.");
    }
  };

  const getButtons = (): Array<{ label: string; action: string; primary?: boolean }> => {
    switch (tool.slug) {
      case "json-formatter":
      case "json-studio":
      case "json-viewer":
        return [{ label: "Format", action: "format", primary: true }, { label: "Minify", action: "minify" }, { label: "Sort keys", action: "sort" }];
      case "base64":
      case "url-encoder":
      case "html-entities":
      case "binary-converter":
      case "morse-code":
        return [{ label: "Encode", action: "encode", primary: true }, { label: "Decode", action: "decode" }];
      case "hash-generator":
        return [
          { label: "SHA-256", action: "SHA-256", primary: true },
          { label: "SHA-512", action: "SHA-512" },
          { label: "SHA-384", action: "SHA-384" },
          { label: "SHA-1", action: "SHA-1" },
        ];
      case "case-converter":
        return [
          { label: "UPPER", action: "uppercase", primary: true },
          { label: "lower", action: "lowercase" },
          { label: "Title Case", action: "title-case" },
          { label: "camelCase", action: "camel-case" },
          { label: "snake_case", action: "snake-case" },
          { label: "kebab-case", action: "kebab-case" },
        ];
      case "sort-lines":
        return [{ label: "Sort A–Z", action: "asc", primary: true }, { label: "Sort Z–A", action: "desc" }, { label: "By length", action: "length" }, { label: "Numeric", action: "numeric" }];
      case "reverse-lines":
        return [{ label: "Reverse lines", action: "lines", primary: true }, { label: "Reverse characters", action: "characters" }];
      case "timestamp-converter":
      case "unix-timestamp":
      case "iso-8601-formatter":
        return [{ label: "Convert", action: "convert", primary: true }, { label: "Current time", action: "now" }];
      case "lorem-ipsum":
        return [{ label: "3 paragraphs", action: "3", primary: true }, { label: "5 paragraphs", action: "5" }, { label: "10 paragraphs", action: "10" }];
      case "pin-generator":
        return [{ label: "4-digit PINs", action: "4", primary: true }, { label: "6-digit PINs", action: "6" }, { label: "8-digit PINs", action: "8" }];
      case "passphrase-generator":
        return [{ label: "Generate", action: "lower", primary: true }, { label: "Title Case", action: "cap" }];
      case "csv-delimiter-converter":
        return [{ label: "To TSV (Tab)", action: "tab", primary: true }, { label: "To Semicolon (;)", action: "semicolon" }];
      case "thread-splitter":
        return [{ label: "Split (280 chars)", action: "280", primary: true }, { label: "Split (500 chars)", action: "500" }];
      default:
        return [{ label: "Run tool", action: "run", primary: true }];
    }
  };

  const sample = SAMPLE_INPUTS[tool.slug];
  const isGeneratorOnly = ["uuid-generator", "nanoid-generator", "passphrase-generator", "random-hex", "random-base64", "secret-generator", "random-string", "pin-generator", "lorem-ipsum"].includes(tool.slug);

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="grid md:grid-cols-2">
        <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 md:border-b-0 md:border-r sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <label htmlFor="tool-input" className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {isGeneratorOnly ? "Options" : "Input"}
            </label>
            <div className="flex items-center gap-2">
              {sample && (
                <button
                  type="button"
                  onClick={() => setInput(sample)}
                  className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Load sample
                </button>
              )}
              <button
                type="button"
                onClick={() => { setInput(""); setOutput(""); setError(""); setMeta(undefined); }}
                className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
              >
                <RotateCcw size={13} /> Reset
              </button>
            </div>
          </div>

          {tool.slug === "find-replace" && (
            <div className="mb-3 grid gap-2 sm:grid-cols-2">
              <input value={findTerm} onChange={(e) => setFindTerm(e.target.value)} placeholder="Find..." className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              <input value={replaceTerm} onChange={(e) => setReplaceTerm(e.target.value)} placeholder="Replace with..." className="h-9 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400"><input type="checkbox" checked={findCase} onChange={(e) => setFindCase(e.target.checked)} /> Case sensitive</label>
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400"><input type="checkbox" checked={findRegex} onChange={(e) => setFindRegex(e.target.checked)} /> Use RegEx</label>
            </div>
          )}

          {tool.slug === "number-base-converter" && (
            <label className="mb-3 block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Input base
              <select value={fromBase} onChange={(e) => setFromBase(Number(e.target.value))} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                <option value={10}>Decimal (Base 10)</option>
                <option value={2}>Binary (Base 2)</option>
                <option value={8}>Octal (Base 8)</option>
                <option value={16}>Hexadecimal (Base 16)</option>
              </select>
            </label>
          )}

          {!isGeneratorOnly && (
            <textarea
              id="tool-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={sample ? `Example: ${sample.slice(0, 60)}...` : "Enter or paste content here..."}
              className="h-64 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-sm text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {getButtons().map((btn) => (
              <button
                key={btn.action}
                type="button"
                onClick={() => runAction(btn.action)}
                className={`h-9 rounded-lg px-4 text-sm font-semibold transition ${
                  btn.primary
                    ? "bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                    : "border border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Output</span>
            <div className="flex items-center gap-3">
              {meta && (
                <span className="hidden font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400 sm:inline">
                  {Object.entries(meta).map(([k, v]) => `${k}: ${v}`).join(" · ")}
                </span>
              )}
              {output && (
                <button type="button" onClick={() => copyValue(output)} className="flex items-center gap-1 text-xs font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white">
                  {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
                </button>
              )}
            </div>
          </div>

          <textarea
            readOnly
            value={output}
            placeholder="Your processed result appears here..."
            className="h-64 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-sm text-zinc-900 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
          />

          {error && (
            <p className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}

          {output && (
            <button
              type="button"
              onClick={() => downloadText(`${tool.slug}.${tool.slug.includes("json") ? "json" : tool.slug.includes("csv") ? "csv" : tool.slug.includes("html") ? "html" : "txt"}`, output)}
              className="mt-4 flex h-9 items-center gap-2 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Download size={14} /> Download output
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
