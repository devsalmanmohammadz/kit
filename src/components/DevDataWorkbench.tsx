"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  ArrowLeftRight,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  buildSqlInClause,
  diffJsonStrings,
  evaluateJsonPath,
  formatYaml,
  generateMockRecords,
  inferJsonSchema,
  jsonToSqlInserts,
  jsonToYaml,
  mockRecordsToCsv,
  validateXml,
  yamlToJson,
  type MockFieldSpec,
  type MockFieldType,
  type SqlDialect,
} from "@/lib/engines/dev-data";

export const DEV_DATA_SLUGS = new Set([
  "yaml-formatter",
  "yaml-json",
  "xml-validator",
  "json-path",
  "json-schema",
  "json-diff",
  "json-to-sql",
  "sql-insert-generator",
  "sql-in-clause",
  "mock-data-generator",
  "mock-json",
  "mock-csv",
]);

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const TEXTAREA_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

function downloadTextFile(content: string, filename: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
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

const SAMPLE_YAML = `service: allkit-api
version: 2
debug: false
server:
  host: 0.0.0.0
  port: 8080
  cors:
    - https://allkit.dev
    - http://localhost:3000
database:
  driver: postgres
  pool_size: 16
  ssl: true`;

const SAMPLE_JSON_RECORDS = JSON.stringify(
  [
    { id: 1, name: "Ada Lovelace", email: "ada@example.com", role: "engineer", active: true, score: 98.5 },
    { id: 2, name: "Grace Hopper", email: "grace@example.com", role: "architect", active: true, score: 99.1 },
    { id: 3, name: "Alan Turing", email: "alan@example.com", role: "researcher", active: false, score: 96.0 },
  ],
  null,
  2,
);

const SAMPLE_JSON_PATH_DOC = JSON.stringify(
  {
    store: {
      name: "ALLKIT Catalog",
      books: [
        { title: "Designing Data Systems", author: "M. Kleppmann", price: 42.5, inStock: true },
        { title: "Clean Architecture", author: "R. Martin", price: 34.0, inStock: true },
        { title: "Compilers", author: "A. Aho", price: 78.0, inStock: false },
      ],
    },
    tags: ["developer", "local-first", "zero-cost"],
  },
  null,
  2,
);

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<catalog updated="2026-04-15">
  <tool id="yaml-formatter" category="developer">
    <name>YAML Formatter</name>
    <local>true</local>
  </tool>
  <tool id="xml-validator" category="developer">
    <name>XML Validator</name>
    <local>true</local>
  </tool>
</catalog>`;

const MOCK_TYPES: Array<{ value: MockFieldType; label: string }> = [
  { value: "id", label: "Auto ID" },
  { value: "uuid", label: "UUID v4" },
  { value: "fullName", label: "Full Name" },
  { value: "email", label: "Email" },
  { value: "company", label: "Company" },
  { value: "role", label: "Job Role" },
  { value: "city", label: "City" },
  { value: "country", label: "Country" },
  { value: "status", label: "Status" },
  { value: "price", label: "Price ($)" },
  { value: "boolean", label: "Boolean" },
  { value: "date", label: "ISO Date" },
  { value: "ipv4", label: "IPv4" },
  { value: "phone", label: "Phone" },
];

export default function DevDataWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "yaml-formatter":
      return <YamlFormatterTool />;
    case "yaml-json":
      return <YamlJsonTool />;
    case "xml-validator":
      return <XmlValidatorTool />;
    case "json-path":
      return <JsonPathTool />;
    case "json-schema":
      return <JsonSchemaTool />;
    case "json-diff":
      return <JsonDiffTool />;
    case "json-to-sql":
    case "sql-insert-generator":
      return <SqlInsertTool />;
    case "sql-in-clause":
      return <SqlInClauseTool />;
    case "mock-data-generator":
    case "mock-json":
    case "mock-csv":
      return <MockDataTool defaultFormat={tool.slug === "mock-csv" ? "csv" : "json"} />;
    default:
      return null;
  }
}

function YamlFormatterTool() {
  const [input, setInput] = useState(SAMPLE_YAML);
  const [indent, setIndent] = useState(2);
  const [view, setView] = useState<"yaml" | "json">("yaml");

  const result = useMemo(() => formatYaml(input, indent), [input, indent]);
  const output = view === "yaml" ? result.output : result.json ?? "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
            Indent
            <select value={indent} onChange={(e) => setIndent(Number(e.target.value))} className={INPUT_CLS}>
              <option value={2}>2 spaces</option>
              <option value={4}>4 spaces</option>
            </select>
          </label>
          <div className="inline-flex rounded-lg border border-zinc-200 p-0.5 dark:border-zinc-700">
            <button
              type="button"
              onClick={() => setView("yaml")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${view === "yaml" ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950" : "text-zinc-600 dark:text-zinc-400"}`}
            >
              Formatted YAML
            </button>
            <button
              type="button"
              onClick={() => setView("json")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${view === "json" ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950" : "text-zinc-600 dark:text-zinc-400"}`}
            >
              Parsed JSON
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setInput(SAMPLE_YAML)} className={SECONDARY_BTN}>
            Sample
          </button>
          <button type="button" onClick={() => setInput("")} className={SECONDARY_BTN}>
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
          <CopyButton text={output} />
          <button
            type="button"
            disabled={!output}
            onClick={() => downloadTextFile(output, view === "yaml" ? "formatted.yaml" : "converted.json")}
            className={`${SECONDARY_BTN} disabled:opacity-40`}
          >
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      </div>

      {result.error ? (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{result.error}</span>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Valid YAML document
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Input YAML</label>
          <textarea rows={14} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">{view === "yaml" ? "Formatted YAML" : "JSON Output"}</label>
          <pre className={`${TEXTAREA_CLS} min-h-[21rem] max-w-full overflow-x-auto whitespace-pre`}>{output || "—"}</pre>
        </div>
      </div>
    </div>
  );
}

function YamlJsonTool() {
  const [direction, setDirection] = useState<"yaml-to-json" | "json-to-yaml">("yaml-to-json");
  const [input, setInput] = useState(SAMPLE_YAML);
  const [indent, setIndent] = useState(2);

  const result = useMemo(
    () => (direction === "yaml-to-json" ? yamlToJson(input, indent) : jsonToYaml(input, indent)),
    [direction, input, indent],
  );

  const swapDirection = () => {
    const nextDir = direction === "yaml-to-json" ? "json-to-yaml" : "yaml-to-json";
    setDirection(nextDir);
    if (result.output) setInput(result.output);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={swapDirection} className={PRIMARY_BTN}>
            <ArrowLeftRight className="h-4 w-4" />
            {direction === "yaml-to-json" ? "YAML → JSON" : "JSON → YAML"}
          </button>
          <select value={indent} onChange={(e) => setIndent(Number(e.target.value))} className={INPUT_CLS}>
            <option value={2}>2-space indent</option>
            <option value={4}>4-space indent</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setInput(direction === "yaml-to-json" ? SAMPLE_YAML : SAMPLE_JSON_RECORDS)}
            className={SECONDARY_BTN}
          >
            Sample
          </button>
          <CopyButton text={result.output} />
          <button
            type="button"
            disabled={!result.output}
            onClick={() =>
              downloadTextFile(result.output, direction === "yaml-to-json" ? "converted.json" : "converted.yaml")
            }
            className={`${SECONDARY_BTN} disabled:opacity-40`}
          >
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      </div>

      {result.error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{result.error}</span>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">
            {direction === "yaml-to-json" ? "YAML Input" : "JSON Input"}
          </label>
          <textarea rows={14} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">
            {direction === "yaml-to-json" ? "JSON Output" : "YAML Output"}
          </label>
          <pre className={`${TEXTAREA_CLS} min-h-[21rem] max-w-full overflow-x-auto whitespace-pre`}>
            {result.output || "—"}
          </pre>
        </div>
      </div>
    </div>
  );
}

function XmlValidatorTool() {
  const [xml, setXml] = useState(SAMPLE_XML);
  const report = useMemo(() => validateXml(xml), [xml]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setXml(SAMPLE_XML)} className={SECONDARY_BTN}>
            Valid Sample
          </button>
          <button
            type="button"
            onClick={() => setXml(`<root>\n  <item id="1">Broken</wrong>\n</root>`)}
            className={SECONDARY_BTN}
          >
            Test Error Sample
          </button>
          <button type="button" onClick={() => setXml("")} className={SECONDARY_BTN}>
            <RotateCcw className="h-3.5 w-3.5" /> Clear
          </button>
        </div>
        <CopyButton text={xml} label="Copy XML" />
      </div>

      {report.valid ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
          <div className="flex items-center gap-2 text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" /> Well-Formed XML
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg bg-white/80 p-2.5 dark:bg-zinc-900/60">
              <div className="text-[11px] text-zinc-500">Root Tag</div>
              <div className="font-mono text-sm font-semibold">&lt;{report.rootTag}&gt;</div>
            </div>
            <div className="rounded-lg bg-white/80 p-2.5 dark:bg-zinc-900/60">
              <div className="text-[11px] text-zinc-500">Elements</div>
              <div className="font-mono text-sm font-semibold">{report.elementCount}</div>
            </div>
            <div className="rounded-lg bg-white/80 p-2.5 dark:bg-zinc-900/60">
              <div className="text-[11px] text-zinc-500">Attributes</div>
              <div className="font-mono text-sm font-semibold">{report.attributeCount}</div>
            </div>
            <div className="rounded-lg bg-white/80 p-2.5 dark:bg-zinc-900/60">
              <div className="text-[11px] text-zinc-500">Max Depth</div>
              <div className="font-mono text-sm font-semibold">{report.maxDepth}</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <div className="font-semibold">XML Well-Formedness Error</div>
            <div className="mt-0.5 font-mono">{report.error}</div>
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-500">XML Document</label>
        <textarea rows={14} value={xml} onChange={(e) => setXml(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
      </div>
    </div>
  );
}

function JsonPathTool() {
  const [jsonText, setJsonText] = useState(SAMPLE_JSON_PATH_DOC);
  const [expr, setExpr] = useState("$.store.books[?(@.price < 50)].title");

  const result = useMemo(() => evaluateJsonPath(jsonText, expr), [jsonText, expr]);
  const outputJson = useMemo(() => JSON.stringify(result.matches.map((m) => m.value), null, 2), [result.matches]);

  const presets = [
    "$.store.books[*].title",
    "$.store.books[?(@.inStock == true)]",
    "$.store.books[0:2]",
    "$..price",
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="text"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          placeholder="$.store.books[*].title"
          className={`${INPUT_CLS} flex-1 font-mono`}
        />
        <CopyButton text={outputJson} label="Copy Values" />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-zinc-500">Presets:</span>
        {presets.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setExpr(p)}
            className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-[11px] text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
          >
            {p}
          </button>
        ))}
      </div>

      {result.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">JSON Document</label>
          <textarea rows={14} value={jsonText} onChange={(e) => setJsonText(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
            <span>Matches ({result.matches.length})</span>
            <button
              type="button"
              onClick={() => downloadTextFile(outputJson, "jsonpath-results.json", "application/json")}
              className="underline hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              Download JSON
            </button>
          </div>
          <div className="max-h-[21rem] space-y-2 overflow-y-auto rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950">
            {result.matches.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-500">No matches found for this expression.</div>
            ) : (
              result.matches.map((m, idx) => (
                <div key={`${m.path}-${idx}`} className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">{m.path}</div>
                  <pre className="mt-1 max-w-full overflow-x-auto font-mono text-xs text-zinc-800 dark:text-zinc-200">
                    {JSON.stringify(m.value, null, 2)}
                  </pre>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function JsonSchemaTool() {
  const [title, setTitle] = useState("UserRecord");
  const [jsonText, setJsonText] = useState(
    JSON.stringify(
      {
        id: "550e8400-e29b-41d4-a716-446655440000",
        name: "Ada Lovelace",
        email: "ada@allkit.dev",
        website: "https://allkit.dev",
        createdAt: "2026-04-15T12:00:00Z",
        active: true,
        roles: ["admin", "maintainer"],
      },
      null,
      2,
    ),
  );

  const result = useMemo(() => inferJsonSchema(jsonText, title || "GeneratedSchema"), [jsonText, title]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-400">
          Schema Title
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className={INPUT_CLS} />
        </label>
        <div className="flex items-center gap-2">
          <CopyButton text={result.output} label="Copy Schema" />
          <button
            type="button"
            disabled={!result.output}
            onClick={() => downloadTextFile(result.output, `${title || "schema"}.schema.json`, "application/json")}
            className={`${SECONDARY_BTN} disabled:opacity-40`}
          >
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      </div>

      {result.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Sample JSON Input</label>
          <textarea rows={14} value={jsonText} onChange={(e) => setJsonText(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Inferred JSON Schema (Draft-07)</label>
          <pre className={`${TEXTAREA_CLS} min-h-[21rem] max-w-full overflow-x-auto whitespace-pre`}>{result.output || "—"}</pre>
        </div>
      </div>
    </div>
  );
}

function JsonDiffTool() {
  const [left, setLeft] = useState(
    JSON.stringify({ app: "ALLKIT", version: 4, features: ["pdf", "images"], debug: true }, null, 2),
  );
  const [right, setRight] = useState(
    JSON.stringify({ features: ["pdf", "images", "developer"], app: "ALLKIT", version: 5, zeroCost: true }, null, 2),
  );

  const result = useMemo(() => diffJsonStrings(left, right), [left, right]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Original JSON (Left)</label>
          <textarea rows={10} value={left} onChange={(e) => setLeft(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Updated JSON (Right)</label>
          <textarea rows={10} value={right} onChange={(e) => setRight(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
      </div>

      {result.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      ) : result.equal ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" /> Semantically identical (ignoring key order and whitespace).
        </div>
      ) : (
        <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
              {result.diffs.length} semantic {result.diffs.length === 1 ? "difference" : "differences"}
            </span>
            <CopyButton text={JSON.stringify(result.diffs, null, 2)} label="Copy Diff JSON" />
          </div>
          <div className="space-y-2">
            {result.diffs.map((d, i) => (
              <div
                key={`${d.path}-${i}`}
                className="flex flex-col gap-1 rounded-lg border border-zinc-200 p-2.5 text-xs dark:border-zinc-800 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                      d.kind === "added"
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : d.kind === "removed"
                          ? "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                    }`}
                  >
                    {d.kind}
                  </span>
                  <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">{d.path}</span>
                </div>
                <div className="font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                  {d.kind === "added" && <span className="text-emerald-700 dark:text-emerald-400">+ {JSON.stringify(d.after)}</span>}
                  {d.kind === "removed" && <span className="text-red-700 dark:text-red-400">− {JSON.stringify(d.before)}</span>}
                  {d.kind === "changed" && (
                    <span>
                      <span className="text-red-700 line-through dark:text-red-400">{JSON.stringify(d.before)}</span>
                      {" → "}
                      <span className="text-emerald-700 dark:text-emerald-400">{JSON.stringify(d.after)}</span>
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SqlInsertTool() {
  const [jsonText, setJsonText] = useState(SAMPLE_JSON_RECORDS);
  const [tableName, setTableName] = useState("users");
  const [dialect, setDialect] = useState<SqlDialect>("postgresql");
  const [batchSize, setBatchSize] = useState(50);

  const result = useMemo(
    () => jsonToSqlInserts(jsonText, { tableName, dialect, batchSize }),
    [jsonText, tableName, dialect, batchSize],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={tableName}
            onChange={(e) => setTableName(e.target.value)}
            placeholder="table_name"
            className={`${INPUT_CLS} w-36 font-mono`}
          />
          <select value={dialect} onChange={(e) => setDialect(e.target.value as SqlDialect)} className={INPUT_CLS}>
            <option value="postgresql">PostgreSQL</option>
            <option value="mysql">MySQL</option>
            <option value="sqlite">SQLite</option>
            <option value="sqlserver">SQL Server</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs text-zinc-500">
            Batch
            <input
              type="number"
              min={1}
              max={500}
              value={batchSize}
              onChange={(e) => setBatchSize(Number(e.target.value) || 50)}
              className={`${INPUT_CLS} w-20`}
            />
          </label>
        </div>
        <div className="flex items-center gap-2">
          <CopyButton text={result.output} label="Copy SQL" />
          <button
            type="button"
            disabled={!result.output}
            onClick={() => downloadTextFile(result.output, `${tableName || "records"}.sql`)}
            className={`${SECONDARY_BTN} disabled:opacity-40`}
          >
            <Download className="h-3.5 w-3.5" /> Download .sql
          </button>
        </div>
      </div>

      {result.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">JSON Object or Array of Rows</label>
          <textarea rows={13} value={jsonText} onChange={(e) => setJsonText(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Generated SQL INSERT ({result.rowCount} rows)</label>
          <pre className={`${TEXTAREA_CLS} min-h-[20rem] max-w-full overflow-x-auto whitespace-pre`}>{result.output || "—"}</pre>
        </div>
      </div>
    </div>
  );
}

function SqlInClauseTool() {
  const [input, setInput] = useState("1042\n1045\n1048\n1045\n1099");
  const [columnName, setColumnName] = useState("user_id");
  const [quoteMode, setQuoteMode] = useState<"auto" | "string" | "number">("auto");
  const [dedupe, setDedupe] = useState(true);
  const [multiline, setMultiline] = useState(false);

  const result = useMemo(
    () => buildSqlInClause(input, { columnName, quoteMode, dedupe, multiline }),
    [input, columnName, quoteMode, dedupe, multiline],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={columnName}
          onChange={(e) => setColumnName(e.target.value)}
          placeholder="column_name (optional)"
          className={`${INPUT_CLS} w-44 font-mono`}
        />
        <select
          value={quoteMode}
          onChange={(e) => setQuoteMode(e.target.value as "auto" | "string" | "number")}
          className={INPUT_CLS}
        >
          <option value="auto">Auto-detect quotes</option>
          <option value="string">Always single-quote strings</option>
          <option value="number">Unquoted numbers</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} /> Deduplicate
        </label>
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={multiline} onChange={(e) => setMultiline(e.target.checked)} /> Multiline
        </label>
        <div className="ml-auto">
          <CopyButton text={result.output} label="Copy Clause" />
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Values (newline, comma, or semicolon separated)</label>
          <textarea rows={10} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">SQL IN Clause ({result.count} items)</label>
          <pre className={`${TEXTAREA_CLS} min-h-[15rem] max-w-full overflow-x-auto whitespace-pre-wrap`}>{result.output || result.error || "—"}</pre>
        </div>
      </div>
    </div>
  );
}

function MockDataTool({ defaultFormat }: { defaultFormat: "json" | "csv" }) {
  const [fields, setFields] = useState<MockFieldSpec[]>([
    { name: "id", type: "id" },
    { name: "full_name", type: "fullName" },
    { name: "email", type: "email" },
    { name: "company", type: "company" },
    { name: "role", type: "role" },
    { name: "status", type: "status" },
  ]);
  const [count, setCount] = useState(12);
  const [seed, setSeed] = useState(2026);
  const [format, setFormat] = useState<"json" | "csv">(defaultFormat);

  const records = useMemo(() => generateMockRecords(fields, count, seed), [fields, count, seed]);
  const output = useMemo(
    () => (format === "json" ? JSON.stringify(records, null, 2) : mockRecordsToCsv(records)),
    [records, format],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            Rows
            <input
              type="number"
              min={1}
              max={500}
              value={count}
              onChange={(e) => setCount(Math.max(1, Math.min(500, Number(e.target.value) || 1)))}
              className={`${INPUT_CLS} w-20`}
            />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
            Seed
            <input
              type="number"
              value={seed}
              onChange={(e) => setSeed(Number(e.target.value) || 1)}
              className={`${INPUT_CLS} w-24`}
            />
          </label>
          <button
            type="button"
            onClick={() => setSeed((s) => s + 1)}
            className={SECONDARY_BTN}
          >
            <RefreshCw className="h-3.5 w-3.5" /> New Seed
          </button>
          <div className="inline-flex rounded-lg border border-zinc-200 p-0.5 dark:border-zinc-700">
            <button
              type="button"
              onClick={() => setFormat("json")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${format === "json" ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950" : "text-zinc-600 dark:text-zinc-400"}`}
            >
              JSON
            </button>
            <button
              type="button"
              onClick={() => setFormat("csv")}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${format === "csv" ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950" : "text-zinc-600 dark:text-zinc-400"}`}
            >
              CSV
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <CopyButton text={output} />
          <button
            type="button"
            onClick={() => downloadTextFile(output, format === "json" ? "mock-data.json" : "mock-data.csv")}
            className={PRIMARY_BTN}
          >
            <Download className="h-3.5 w-3.5" /> Download .{format}
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Schema Columns ({fields.length})</span>
          <button
            type="button"
            onClick={() => setFields((prev) => [...prev, { name: `field_${prev.length + 1}`, type: "uuid" }])}
            className={SECONDARY_BTN}
          >
            <Plus className="h-3.5 w-3.5" /> Add Field
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {fields.map((f, idx) => (
            <div key={idx} className="flex items-center gap-1.5">
              <input
                type="text"
                value={f.name}
                onChange={(e) =>
                  setFields((prev) => prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item)))
                }
                className={`${INPUT_CLS} min-w-0 flex-1 font-mono text-xs`}
              />
              <select
                value={f.type}
                onChange={(e) =>
                  setFields((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, type: e.target.value as MockFieldType } : item)),
                  )
                }
                className={`${INPUT_CLS} text-xs`}
              >
                {MOCK_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="Remove field"
                disabled={fields.length <= 1}
                onClick={() => setFields((prev) => prev.filter((_, i) => i !== idx))}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-200 hover:text-red-600 disabled:opacity-30 dark:hover:bg-zinc-800"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="min-w-0 space-y-1.5">
        <label className="text-xs font-medium text-zinc-500">Generated {format.toUpperCase()} Output ({records.length} rows)</label>
        <pre className={`${TEXTAREA_CLS} max-h-[24rem] max-w-full overflow-auto whitespace-pre`}>{output}</pre>
      </div>
    </div>
  );
}
