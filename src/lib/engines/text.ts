// Pure browser-local text processing, extraction, and safe Markdown engines

import type { ToolResult } from "./developer";

export interface TextMetrics {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  readingTimeMinutes: number;
  speakingTimeMinutes: number;
}

export function analyzeText(input: string): TextMetrics {
  const trimmed = input.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const characters = input.length;
  const charactersNoSpaces = input.replace(/\s/g, "").length;
  const sentences = trimmed ? trimmed.split(/[.!?]+(?=\s|$)/).filter((s) => s.trim()).length : 0;
  const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter((p) => p.trim()).length : 0;
  const lines = input ? input.split(/\r\n|\r|\n/).length : 0;
  const readingTimeMinutes = Math.max(words > 0 ? 1 : 0, Math.ceil(words / 225));
  const speakingTimeMinutes = Math.max(words > 0 ? 1 : 0, Math.ceil(words / 135));
  return { words, characters, charactersNoSpaces, sentences, paragraphs, lines, readingTimeMinutes, speakingTimeMinutes };
}

export function removeDuplicateLines(input: string, caseSensitive = true): ToolResult {
  const lines = input.split(/\r?\n/);
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const line of lines) {
    const key = caseSensitive ? line : line.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      kept.push(line);
    }
  }
  return {
    output: kept.join("\n"),
    meta: { Original: lines.length, Unique: kept.length, Removed: lines.length - kept.length },
  };
}

export function sortLines(input: string, mode: "asc" | "desc" | "length" | "numeric" = "asc"): ToolResult {
  const lines = input.split(/\r?\n/);
  const sorted = [...lines].sort((a, b) => {
    if (mode === "desc") return b.localeCompare(a);
    if (mode === "length") return a.length - b.length || a.localeCompare(b);
    if (mode === "numeric") return (parseFloat(a) || 0) - (parseFloat(b) || 0);
    return a.localeCompare(b);
  });
  return { output: sorted.join("\n"), meta: { Lines: sorted.length } };
}

export function reverseLines(input: string, mode: "lines" | "characters" = "lines"): ToolResult {
  if (mode === "characters") return { output: [...input].reverse().join("") };
  return { output: input.split(/\r?\n/).reverse().join("\n") };
}

export function shuffleLines(input: string): ToolResult {
  const lines = input.split(/\r?\n/);
  for (let i = lines.length - 1; i > 0; i--) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const j = arr[0] % (i + 1);
    [lines[i], lines[j]] = [lines[j], lines[i]];
  }
  return { output: lines.join("\n") };
}

export function removeEmptyLines(input: string): ToolResult {
  const lines = input.split(/\r?\n/);
  const kept = lines.filter((line) => line.trim() !== "");
  return { output: kept.join("\n"), meta: { Removed: lines.length - kept.length } };
}

export function cleanText(input: string): ToolResult {
  const cleaned = input
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/^[ \t]+/gm, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { output: cleaned };
}

export function stripHtmlTags(input: string): ToolResult {
  const stripped = input
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<\/(p|div|h[1-6]|li|br|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { output: stripped };
}

export function addLineNumbers(input: string, startAt = 1): ToolResult {
  const lines = input.split(/\r?\n/);
  const width = String(lines.length + startAt - 1).length;
  return {
    output: lines.map((line, i) => `${String(i + startAt).padStart(width, " ")} | ${line}`).join("\n"),
  };
}

export function findAndReplace(input: string, search: string, replacement: string, useRegex = false, caseSensitive = true): ToolResult {
  if (!search) return { output: input, error: "Enter a search term." };
  try {
    const flags = caseSensitive ? "g" : "gi";
    const pattern = useRegex ? new RegExp(search, flags) : new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags);
    let count = 0;
    const output = input.replace(pattern, (...args) => {
      count++;
      return useRegex ? args[0].replace(pattern, replacement) : replacement;
    });
    return { output, meta: { Replacements: count } };
  } catch (err) {
    return { output: "", error: err instanceof Error ? err.message : "Invalid search pattern." };
  }
}

export function extractPattern(input: string, kind: "urls" | "emails" | "hashtags" | "mentions" | "numbers"): ToolResult {
  const regexes: Record<typeof kind, RegExp> = {
    urls: /https?:\/\/[^\s"'<>()]+/gi,
    emails: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
    hashtags: /#[a-zA-Z0-9_]+/g,
    mentions: /@[a-zA-Z0-9_]+/g,
    numbers: /-?\d+(?:\.\d+)?/g,
  };
  const matches = [...new Set(input.match(regexes[kind]) ?? [])];
  return {
    output: matches.length ? matches.join("\n") : `No ${kind} found.`,
    meta: { Found: matches.length },
  };
}

export function generateLoremIpsum(paragraphs = 3): string {
  const bank = [
    "Design systems scale best when every utility performs one concrete job reliably without unnecessary friction or hidden state.",
    "Local browser execution keeps sensitive documents, source snippets, and financial calculations directly on your own device.",
    "Clear typography, consistent spacing, and predictable keyboard shortcuts turn everyday formatting tasks into effortless habits.",
    "Structured data flows cleanly between CSV tables, JSON payloads, and Markdown documentation when edge cases are validated upfront.",
    "Fast feedback loops reduce context switching and allow teams to verify transformations immediately before shipping.",
    "Thoughtful defaults combined with explicit reset and export actions make complex utilities approachable on both desktop and mobile screens.",
  ];
  const count = Math.max(1, Math.min(20, Math.floor(paragraphs)));
  return Array.from({ length: count }, (_, i) => `${bank[i % bank.length]} ${bank[(i + 2) % bank.length]}`).join("\n\n");
}

function escapeHtml(raw: string): string {
  return raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/**
 * Safe Markdown to HTML converter — escapes all raw HTML first so user input
 * cannot inject scripts or unsafe markup.
 */
export function markdownToSafeHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inCode = false;
  let inList = false;

  const formatInline = (text: string) =>
    escapeHtml(text)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+)\*/g, "<em>$1</em>")
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      if (inList) { out.push("</ul>"); inList = false; }
      out.push(inCode ? "</code></pre>" : "<pre><code>");
      inCode = !inCode;
      continue;
    }
    if (inCode) {
      out.push(`${escapeHtml(line)}\n`);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      if (!inList) { out.push("<ul>"); inList = true; }
      out.push(`<li>${formatInline(line.replace(/^\s*[-*]\s+/, ""))}</li>`);
      continue;
    }
    if (inList) { out.push("</ul>"); inList = false; }

    if (/^###\s+/.test(line)) out.push(`<h3>${formatInline(line.replace(/^###\s+/, ""))}</h3>`);
    else if (/^##\s+/.test(line)) out.push(`<h2>${formatInline(line.replace(/^##\s+/, ""))}</h2>`);
    else if (/^#\s+/.test(line)) out.push(`<h1>${formatInline(line.replace(/^#\s+/, ""))}</h1>`);
    else if (/^>\s+/.test(line)) out.push(`<blockquote>${formatInline(line.replace(/^>\s+/, ""))}</blockquote>`);
    else if (/^---+$/.test(line.trim())) out.push("<hr />");
    else if (line.trim() === "") out.push("");
    else out.push(`<p>${formatInline(line)}</p>`);
  }
  if (inList) out.push("</ul>");
  if (inCode) out.push("</code></pre>");
  return out.filter(Boolean).join("\n");
}

export function extractMarkdownToc(markdown: string): ToolResult {
  const headings = markdown
    .split(/\r?\n/)
    .map((line) => /^(#{1,6})\s+(.+)$/.exec(line.trim()))
    .filter((m): m is RegExpExecArray => Boolean(m));
  if (!headings.length) return { output: "No Markdown headings (#, ##, ###) found.", meta: { Headings: 0 } };
  const toc = headings.map(([, hashes, title]) => {
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    return `${"  ".repeat(hashes.length - 1)}- [${title}](#${slug})`;
  });
  return { output: toc.join("\n"), meta: { Headings: headings.length } };
}

export function extractMarkdownLinks(markdown: string): ToolResult {
  const matches = [...markdown.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)];
  if (!matches.length) return { output: "No Markdown links found.", meta: { Links: 0 } };
  return {
    output: matches.map((m, i) => `${i + 1}. ${m[1]} -> ${m[2]}`).join("\n"),
    meta: { Links: matches.length },
  };
}

export function redactText(input: string): ToolResult {
  let count = 0;
  const output = input
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, () => { count++; return "[REDACTED EMAIL]"; })
    .replace(/\b(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}\b/g, () => { count++; return "[REDACTED PHONE]"; })
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, () => { count++; return "[REDACTED SSN]"; })
    .replace(/\b(?:\d[ -]*?){13,16}\b/g, () => { count++; return "[REDACTED CARD]"; });
  return { output, meta: { RedactedItems: count } };
}

export function splitSocialThread(input: string, maxChars = 280): ToolResult {
  const limit = Math.max(50, Math.min(2000, maxChars));
  const words = input.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return { output: "", error: "Enter text to split into a thread." };
  const posts: string[] = [];
  let current = "";
  const reserve = 8; // e.g. " (1/10)"
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length + reserve <= limit) {
      current = candidate;
    } else {
      if (current) posts.push(current);
      current = word;
    }
  }
  if (current) posts.push(current);
  const numbered = posts.map((post, idx) => `${idx + 1}/${posts.length} ${post}`);
  return { output: numbered.join("\n\n---\n\n"), meta: { Posts: numbered.length, MaxChars: limit } };
}
