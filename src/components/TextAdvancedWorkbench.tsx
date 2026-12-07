"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Download, RefreshCw } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  UNICODE_STYLES,
  computeMarkdownDiff,
  convertSmartQuotes,
  extractPhoneNumbers,
  fancyTextToPlainText,
  findDuplicateWords,
  findRepeatedPhrases,
  formatMarkdown,
  htmlToMarkdown,
  transformBubbleStyle,
  transformSmallCaps,
  transformStrikethrough,
  transformUpsideDown,
} from "@/lib/engines/text-advanced";

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const TEXTAREA_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

function downloadText(content: string, filename: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function CopyBtn({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      disabled={!text}
      onClick={async () => {
        if (!text) return;
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          // Fallback in headless contexts without clipboard permission
        }
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
      className={`${SECONDARY_BTN} disabled:opacity-40`}
    >
      {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
      {copied ? "Copied" : label}
    </button>
  );
}

export default function TextAdvancedWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "html-to-markdown":
      return <HtmlToMarkdownTool />;
    case "markdown-formatter":
      return <MarkdownFormatterTool />;
    case "duplicate-word-finder":
      return <DuplicateWordTool />;
    case "repeated-phrase-finder":
      return <RepeatedPhraseTool />;
    case "smart-quotes":
      return <SmartQuotesTool />;
    case "extract-phone-numbers":
      return <ExtractPhonesTool />;
    case "markdown-diff":
      return <MarkdownDiffTool />;
    case "fancy-text-generator":
      return <UnicodeStylesGallery mode="all" />;
    case "bold-text-generator":
      return <UnicodeStylesGallery mode="bold" />;
    case "italic-text-generator":
      return <UnicodeStylesGallery mode="italic" />;
    case "cursive-text-generator":
      return <UnicodeStylesGallery mode="cursive" />;
    case "strikethrough-text":
      return <StrikethroughTool />;
    case "upside-down-text":
      return <UpsideDownTool />;
    case "small-caps-text":
      return <SmallCapsTool />;
    case "bubble-text":
      return <BubbleTextTool />;
    case "fancy-to-plain-text":
      return <FancyToPlainTool />;
    default:
      return null;
  }
}

function HtmlToMarkdownTool() {
  const [html, setHtml] = useState(
    `<h1>ALLKIT Release Notes</h1>\n<p>Convert <strong>sanitized HTML</strong> into <em>clean Markdown</em> with <a href="https://allkit.dev">links</a> and <code>inline code</code>.</p>\n<ul>\n  <li>Zero uploads</li>\n  <li>Strips unsafe scripts</li>\n</ul>\n<script>alert('blocked')</script>`,
  );
  const res = useMemo(() => htmlToMarkdown(html), [html]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-zinc-500">
          {res.strippedUnsafe > 0 ? `Sanitized ${res.strippedUnsafe} unsafe tag/attribute(s)` : "Sanitizer active"}
        </span>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={res.markdown} label="Copy Markdown" />
          <button
            type="button"
            disabled={!res.markdown}
            onClick={() => downloadText(res.markdown, "converted.md", "text/markdown;charset=utf-8")}
            className={`${PRIMARY_BTN} disabled:opacity-40`}
          >
            <Download className="h-4 w-4" /> Download .md
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <label className="block min-w-0 space-y-1.5 text-xs font-medium text-zinc-500">
          HTML Input
          <textarea rows={10} value={html} onChange={(e) => setHtml(e.target.value)} className={TEXTAREA_CLS} />
        </label>
        <label className="block min-w-0 space-y-1.5 text-xs font-medium text-zinc-500">
          Markdown Output
          <textarea rows={10} readOnly value={res.markdown} className={TEXTAREA_CLS} />
        </label>
      </div>
      {res.error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
          {res.error}
        </div>
      )}
    </div>
  );
}

function MarkdownFormatterTool() {
  const [input, setInput] = useState(
    `#Project Overview   \n*   First item  \n+ Second item\n1) Ordered step\n>   Quoted note\n\n\n\n##Next Section\nParagraph directly below heading.`,
  );
  const [bulletChar, setBulletChar] = useState<"-" | "*">("-");
  const [collapseBlankLines, setCollapseBlankLines] = useState(true);
  const res = useMemo(
    () => formatMarkdown(input, { bulletChar, collapseBlankLines }),
    [input, bulletChar, collapseBlankLines],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          Bullet style
          <select value={bulletChar} onChange={(e) => setBulletChar(e.target.value as "-" | "*")} className={INPUT_CLS}>
            <option value="-">Dash (-)</option>
            <option value="*">Asterisk (*)</option>
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={collapseBlankLines} onChange={(e) => setCollapseBlankLines(e.target.checked)} />
          Collapse extra blank lines
        </label>
        <span className="font-mono text-xs text-zinc-500">{res.changes} normalization(s)</span>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={res.formatted} label="Copy" />
          <button
            type="button"
            disabled={!res.formatted}
            onClick={() => downloadText(res.formatted, "formatted.md", "text/markdown;charset=utf-8")}
            className={`${PRIMARY_BTN} disabled:opacity-40`}
          >
            <Download className="h-4 w-4" /> Download .md
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <label className="block min-w-0 space-y-1.5 text-xs font-medium text-zinc-500">
          Raw Markdown
          <textarea rows={10} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} />
        </label>
        <label className="block min-w-0 space-y-1.5 text-xs font-medium text-zinc-500">
          Formatted Markdown
          <textarea rows={10} readOnly value={res.formatted} className={TEXTAREA_CLS} />
        </label>
      </div>
    </div>
  );
}

function DuplicateWordTool() {
  const [text, setText] = useState(
    "The the quick draft repeats clean writing principles.\nClean writing stays clean when you remove clean filler and and accidental doubles.",
  );
  const [minFreq, setMinFreq] = useState(3);
  const res = useMemo(() => findDuplicateWords(text, minFreq), [text, minFreq]);

  const reportCsv = useMemo(
    () => ["word,count", ...res.overusedWords.map((w) => `${w.word},${w.count}`)].join("\n"),
    [res.overusedWords],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
          Min overused count
          <input
            type="number"
            min={2}
            max={20}
            value={minFreq}
            onChange={(e) => setMinFreq(Math.max(2, Number(e.target.value) || 2))}
            className={`${INPUT_CLS} w-20 font-mono`}
          />
        </label>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={reportCsv} label="Copy Report" />
          <button type="button" onClick={() => downloadText(reportCsv, "duplicate-words.csv", "text/csv;charset=utf-8")} className={SECONDARY_BTN}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>
      <textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} className={TEXTAREA_CLS} aria-label="Text to scan for duplicate words" />
      <div className="grid gap-4 md:grid-cols-2">
        <div className="min-w-0 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
            Accidental Consecutive Doubles ({res.consecutiveDoubles.length})
          </h3>
          {res.consecutiveDoubles.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500">No immediate word doubles detected.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-xs">
              {res.consecutiveDoubles.map((d, i) => (
                <li key={i} className="rounded-lg bg-amber-50 px-3 py-2 dark:bg-amber-950/30">
                  <span className="font-mono font-bold text-amber-800 dark:text-amber-300">
                    Line {d.line}: &ldquo;{d.word} {d.word}&rdquo;
                  </span>
                  <p className="mt-0.5 truncate text-zinc-600 dark:text-zinc-400">…{d.snippet}…</p>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="min-w-0 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
            Overused Words ≥ {minFreq}× ({res.overusedWords.length})
          </h3>
          {res.overusedWords.length === 0 ? (
            <p className="mt-2 text-xs text-zinc-500">No words reach {minFreq} occurrences.</p>
          ) : (
            <div className="mt-2 flex flex-wrap gap-2">
              {res.overusedWords.map((w) => (
                <span key={w.word} className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950">
                  {w.word} <strong className="text-blue-600 dark:text-blue-400">×{w.count}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function RepeatedPhraseTool() {
  const [text, setText] = useState(
    "In our browser local toolkit, every browser local tool runs directly on device. When teams use a browser local workflow, data stays private on device.",
  );
  const [minWords, setMinWords] = useState(2);
  const [maxWords, setMaxWords] = useState(4);
  const phrases = useMemo(() => findRepeatedPhrases(text, { minWords, maxWords, minOccurrences: 2 }), [text, minWords, maxWords]);
  const csvOut = useMemo(() => ["phrase,words,count", ...phrases.map((p) => `"${p.phrase}",${p.wordCount},${p.count}`)].join("\n"), [phrases]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          Min words
          <input type="number" min={2} max={6} value={minWords} onChange={(e) => setMinWords(Number(e.target.value) || 2)} className={`${INPUT_CLS} w-16 font-mono`} />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          Max words
          <input type="number" min={2} max={8} value={maxWords} onChange={(e) => setMaxWords(Number(e.target.value) || 4)} className={`${INPUT_CLS} w-16 font-mono`} />
        </label>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={csvOut} label="Copy CSV" />
          <button type="button" onClick={() => downloadText(csvOut, "repeated-phrases.csv", "text/csv;charset=utf-8")} className={SECONDARY_BTN}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </div>
      </div>
      <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} className={TEXTAREA_CLS} aria-label="Text to scan for repeated phrases" />
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2">Repeated Phrase</th>
              <th className="px-3 py-2">Words</th>
              <th className="px-3 py-2">Occurrences</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
            {phrases.length === 0 ? (
              <tr><td colSpan={3} className="px-3 py-4 text-center font-sans text-zinc-500">No repeated phrases found for this n-gram window.</td></tr>
            ) : (
              phrases.map((p) => (
                <tr key={p.phrase} className="bg-white dark:bg-zinc-950">
                  <td className="px-3 py-2 font-sans font-medium">{p.phrase}</td>
                  <td className="px-3 py-2">{p.wordCount}</td>
                  <td className="px-3 py-2 font-bold text-blue-600 dark:text-blue-400">{p.count}×</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function SmartQuotesTool() {
  const [input, setInput] = useState(`“Hello world,” she said—it’s “fast” & ‘reliable’…`);
  const [mode, setMode] = useState<"to-straight" | "to-smart">("to-straight");
  const [includeDashes, setIncludeDashes] = useState(true);
  const res = useMemo(() => convertSmartQuotes(input, mode, includeDashes), [input, mode, includeDashes]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <select value={mode} onChange={(e) => setMode(e.target.value as "to-straight" | "to-smart")} className={INPUT_CLS}>
          <option value="to-straight">Smart / Curly → Straight ASCII</option>
          <option value="to-smart">Straight ASCII → Smart Typographic</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={includeDashes} onChange={(e) => setIncludeDashes(e.target.checked)} />
          Include em-dash &amp; ellipsis
        </label>
        <span className="font-mono text-xs text-zinc-500">{res.replacements} replacement(s)</span>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={res.output} label="Copy Result" />
          <button type="button" onClick={() => downloadText(res.output, "quotes-converted.txt")} className={SECONDARY_BTN}>
            <Download className="h-3.5 w-3.5" /> Download .txt
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <textarea rows={6} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} aria-label="Input text" />
        <textarea rows={6} readOnly value={res.output} className={TEXTAREA_CLS} aria-label="Converted quotes output" />
      </div>
    </div>
  );
}

function ExtractPhonesTool() {
  const [text, setText] = useState(
    "Support US: +1 (415) 555-0198 or 415-555-0198.\nUK desk: +44 20 7946 0958 ext 204.\nRelease date 2026-12-07 should be ignored.",
  );
  const [dedupe, setDedupe] = useState(true);
  const phones = useMemo(() => extractPhoneNumbers(text, dedupe), [text, dedupe]);
  const listOut = useMemo(() => phones.map((p) => p.normalized).join("\n"), [phones]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} /> Deduplicate numbers
        </label>
        <span className="font-mono text-xs text-zinc-500">{phones.length} phone number(s) found</span>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={listOut} label="Copy List" />
          <button type="button" disabled={!listOut} onClick={() => downloadText(listOut, "phone-numbers.txt")} className={`${PRIMARY_BTN} disabled:opacity-40`}>
            <Download className="h-4 w-4" /> Download .txt
          </button>
        </div>
      </div>
      <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} className={TEXTAREA_CLS} aria-label="Source text for phone extraction" />
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2">Normalized</th>
              <th className="px-3 py-2">Raw Match</th>
              <th className="px-3 py-2">Digits</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
            {phones.length === 0 ? (
              <tr><td colSpan={3} className="px-3 py-4 text-center font-sans text-zinc-500">No phone numbers found in the text.</td></tr>
            ) : (
              phones.map((p, i) => (
                <tr key={i} className="bg-white dark:bg-zinc-950">
                  <td className="px-3 py-2 font-semibold">{p.normalized}</td>
                  <td className="px-3 py-2 text-zinc-500">{p.raw}</td>
                  <td className="px-3 py-2 text-zinc-500">{p.digits}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function MarkdownDiffTool() {
  const [left, setLeft] = useState("# ALLKIT Roadmap\n\n- 508 ready tools\n- Text & Social pending\n- 100% browser-local");
  const [right, setRight] = useState("# ALLKIT Roadmap\n\n- 548 ready tools\n- All 12 categories complete\n- 100% browser-local");
  const diff = useMemo(() => computeMarkdownDiff(left, right), [left, right]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
        <span className="rounded bg-emerald-100 px-2 py-0.5 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">+{diff.added} added</span>
        <span className="rounded bg-red-100 px-2 py-0.5 text-red-800 dark:bg-red-950 dark:text-red-300">−{diff.removed} removed</span>
        <span className="text-zinc-500">{diff.unchanged} unchanged</span>
        <div className="ml-auto flex gap-2">
          <CopyBtn text={diff.unified} label="Copy Diff" />
          <button type="button" onClick={() => downloadText(diff.unified, "markdown.diff")} className={SECONDARY_BTN}>
            <Download className="h-3.5 w-3.5" /> Download .diff
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <label className="block min-w-0 space-y-1 text-xs text-zinc-500">
          Original Markdown
          <textarea rows={6} value={left} onChange={(e) => setLeft(e.target.value)} className={TEXTAREA_CLS} />
        </label>
        <label className="block min-w-0 space-y-1 text-xs text-zinc-500">
          Revised Markdown
          <textarea rows={6} value={right} onChange={(e) => setRight(e.target.value)} className={TEXTAREA_CLS} />
        </label>
      </div>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 font-mono text-xs dark:border-zinc-800">
        {diff.lines.map((line, i) => (
          <div
            key={i}
            className={`flex gap-3 px-3 py-1 ${
              line.type === "add"
                ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
                : line.type === "remove"
                  ? "bg-red-50 text-red-900 dark:bg-red-950/40 dark:text-red-200"
                  : "bg-white text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
            }`}
          >
            <span className="w-4 shrink-0 select-none font-bold">{line.type === "add" ? "+" : line.type === "remove" ? "-" : " "}</span>
            <span className="whitespace-pre-wrap break-words">{line.text || " "}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function UnicodeStylesGallery({ mode }: { mode: "all" | "bold" | "italic" | "cursive" }) {
  const [text, setText] = useState("ALLKIT Browser Toolkit 2026");
  const styles = useMemo(
    () => (mode === "all" ? UNICODE_STYLES : UNICODE_STYLES.filter((s) => s.group === mode)),
    [mode],
  );
  const allText = useMemo(
    () => styles.map((s) => `${s.label}: ${s.transform(text)}`).join("\n"),
    [styles, text],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type text to style in Unicode..."
          className={`${INPUT_CLS} min-w-[220px] flex-1`}
          aria-label="Text to convert to Unicode styles"
        />
        <button type="button" onClick={() => downloadText(allText, `${mode}-unicode-styles.txt`)} className={SECONDARY_BTN}>
          <Download className="h-3.5 w-3.5" /> Export All
        </button>
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        {styles.map((style) => {
          const out = style.transform(text);
          return (
            <div key={style.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-zinc-500">{style.label}</div>
                <div className="mt-1 break-words text-base text-zinc-950 dark:text-white">{out || "—"}</div>
              </div>
              <CopyBtn text={out} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function StrikethroughTool() {
  const [text, setText] = useState("Crossed out draft text");
  const variants: Array<{ id: "long-stroke" | "short-stroke" | "slash" | "underline" | "double-underline" | "tilde"; label: string }> = [
    { id: "long-stroke", label: "Strikethrough (Long Stroke)" },
    { id: "short-stroke", label: "Short Strike" },
    { id: "slash", label: "Diagonal Slash" },
    { id: "tilde", label: "Tilde Overlay" },
    { id: "underline", label: "Underline" },
    { id: "double-underline", label: "Double Underline" },
  ];

  return (
    <div className="space-y-4">
      <input type="text" value={text} onChange={(e) => setText(e.target.value)} className={`${INPUT_CLS} w-full`} aria-label="Text for strikethrough marks" />
      <div className="grid gap-2.5 sm:grid-cols-2">
        {variants.map((v) => {
          const out = transformStrikethrough(text, v.id);
          return (
            <div key={v.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-500">{v.label}</div>
                <div className="mt-1 break-words text-base">{out || "—"}</div>
              </div>
              <CopyBtn text={out} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function UpsideDownTool() {
  const [text, setText] = useState("upside down text!");
  const [reverse, setReverse] = useState(true);
  const out = useMemo(() => transformUpsideDown(text, reverse), [text, reverse]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} className={`${INPUT_CLS} min-w-[200px] flex-1`} aria-label="Text to flip upside down" />
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={reverse} onChange={(e) => setReverse(e.target.checked)} /> Reverse character order
        </label>
        <CopyBtn text={out} label="Copy Flipped" />
      </div>
      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 text-center text-2xl font-medium dark:border-zinc-800 dark:bg-zinc-950">
        {out || "—"}
      </div>
    </div>
  );
}

function SmallCapsTool() {
  const [text, setText] = useState("Small Caps Typography");
  const [convertUpper, setConvertUpper] = useState(false);
  const out = useMemo(() => transformSmallCaps(text, convertUpper), [text, convertUpper]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} className={`${INPUT_CLS} min-w-[200px] flex-1`} aria-label="Text for small caps" />
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={convertUpper} onChange={(e) => setConvertUpper(e.target.checked)} /> Convert uppercase letters too
        </label>
        <CopyBtn text={out} label="Copy Small Caps" />
      </div>
      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 text-center text-2xl dark:border-zinc-800 dark:bg-zinc-950">
        {out || "—"}
      </div>
    </div>
  );
}

function BubbleTextTool() {
  const [text, setText] = useState("ALLKIT 2026");
  const variants: Array<{ id: "circled" | "filled-circle" | "squared" | "filled-square"; label: string }> = [
    { id: "circled", label: "Circled Outline" },
    { id: "filled-circle", label: "Filled Dark Bubbles" },
    { id: "squared", label: "Squared Outline" },
    { id: "filled-square", label: "Filled Dark Squares" },
  ];

  return (
    <div className="space-y-4">
      <input type="text" value={text} onChange={(e) => setText(e.target.value)} className={`${INPUT_CLS} w-full`} aria-label="Text for bubble letters" />
      <div className="grid gap-3 sm:grid-cols-2">
        {variants.map((v) => {
          const out = transformBubbleStyle(text, v.id);
          return (
            <div key={v.id} className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="min-w-0">
                <div className="text-[11px] text-zinc-500">{v.label}</div>
                <div className="mt-1 break-words text-xl">{out || "—"}</div>
              </div>
              <CopyBtn text={out} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FancyToPlainTool() {
  const [input, setInput] = useState("𝗔𝗟𝗟𝗞𝗜𝗧 𝒮𝒸𝓇𝒾𝓅𝓉 Ⓒⓘⓡⓒⓛⓔⓓ sᴍᴀʟʟ ᴄᴀᴘs S̶t̶r̶i̶k̶e̶");
  const res = useMemo(() => fancyTextToPlainText(input), [input]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-zinc-500">{res.convertedChars} styled character(s) normalized</span>
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => setInput("𝐁𝐨𝐥𝐝 𝘐𝘵𝘢𝘭𝘪𝘤 𝔉𝔯𝔞𝔨𝔱𝔲𝔯 Ｆｕｌｌｗｉｄｔｈ 2026")}
            className={SECONDARY_BTN}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Load Sample
          </button>
          <CopyBtn text={res.plain} label="Copy Plain Text" />
          <button type="button" onClick={() => downloadText(res.plain, "plain-text.txt")} className={PRIMARY_BTN}>
            <Download className="h-4 w-4" /> Download .txt
          </button>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <label className="block min-w-0 space-y-1 text-xs text-zinc-500">
          Styled / Fancy Unicode Text
          <textarea rows={5} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} />
        </label>
        <label className="block min-w-0 space-y-1 text-xs text-zinc-500">
          Plain ASCII Text
          <textarea rows={5} readOnly value={res.plain} className={TEXTAREA_CLS} />
        </label>
      </div>
    </div>
  );
}
