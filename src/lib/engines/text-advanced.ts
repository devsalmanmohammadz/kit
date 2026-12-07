// Pure browser-local Text, Markdown, Phone Extraction, and Unicode Styling engines (Batch 7A).

// ============================================================================
// 1. Sanitized HTML to Markdown Converter
// ============================================================================

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)));
}

export function htmlToMarkdown(rawHtml: string): { markdown: string; strippedUnsafe: number; error?: string } {
  const input = rawHtml.trim();
  if (!input) return { markdown: "", strippedUnsafe: 0, error: "Paste HTML markup to convert to Markdown." };

  let strippedUnsafe = 0;
  let html = input
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|iframe|object|embed|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, () => {
      strippedUnsafe++;
      return "";
    })
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, () => {
      strippedUnsafe++;
      return "";
    })
    .replace(/\r\n/g, "\n");

  // Preserve fenced code blocks first
  const codeBlocks: string[] = [];
  html = html.replace(/<pre\b[^>]*>\s*<code\b([^>]*)>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_, attrs: string, code: string) => {
    const langMatch = /class=["'][^"']*language-([a-z0-9_-]+)/i.exec(attrs);
    const lang = langMatch ? langMatch[1] : "";
    const idx = codeBlocks.push(`\n\`\`\`${lang}\n${decodeBasicEntities(code).trimEnd()}\n\`\`\`\n`) - 1;
    return `\n__CODE_BLOCK_${idx}__\n`;
  });

  // Tables
  html = html.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_, inner: string) => {
    const rows: string[][] = [];
    const trMatches = [...inner.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)];
    for (const tr of trMatches) {
      const cells = [...tr[1].matchAll(/<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi)].map((c) =>
        decodeBasicEntities(c[1].replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim().replace(/\|/g, "\\|"),
      );
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length === 0) return "";
    const width = Math.max(...rows.map((r) => r.length));
    const pad = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? "");
    const header = pad(rows[0]);
    const sep = header.map(() => "---");
    const body = rows.slice(1).map(pad);
    const lines = [
      `| ${header.join(" | ")} |`,
      `| ${sep.join(" | ")} |`,
      ...body.map((r) => `| ${r.join(" | ")} |`),
    ];
    return `\n\n${lines.join("\n")}\n\n`;
  });

  // Headings
  for (let level = 1; level <= 6; level++) {
    const rx = new RegExp(`<h${level}\\b[^>]*>([\\s\\S]*?)<\\/h${level}>`, "gi");
    html = html.replace(rx, (_, content: string) => `\n\n${"#".repeat(level)} ${content.replace(/\s+/g, " ").trim()}\n\n`);
  }

  // Blockquotes
  html = html.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, content: string) => {
    const cleaned = content.replace(/<\/?p\b[^>]*>/gi, "\n").trim();
    return `\n\n${cleaned
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => `> ${l}`)
      .join("\n")}\n\n`;
  });

  // Lists (ordered & unordered)
  html = html.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner: string) => {
    let idx = 1;
    const items = [...inner.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(
      (m) => `${idx++}. ${m[1].replace(/\s+/g, " ").trim()}`,
    );
    return `\n\n${items.join("\n")}\n\n`;
  });
  html = html.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner: string) => {
    const items = [...inner.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(
      (m) => `- ${m[1].replace(/\s+/g, " ").trim()}`,
    );
    return `\n\n${items.join("\n")}\n\n`;
  });

  // Inline formatting, images, links, hr, br, paragraphs
  html = html
    .replace(/<hr\b[^>]*\/?>/gi, "\n\n---\n\n")
    .replace(/<br\b[^>]*\/?>/gi, "  \n")
    .replace(/<img\b([^>]*)>/gi, (_, attrs: string) => {
      const src = /src=["']([^"']+)["']/i.exec(attrs)?.[1] ?? "";
      const alt = /alt=["']([^"']*)["']/i.exec(attrs)?.[1] ?? "";
      if (/^\s*javascript:/i.test(src)) {
        strippedUnsafe++;
        return alt;
      }
      return `![${alt}](${src})`;
    })
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs: string, label: string) => {
      const href = /href=["']([^"']+)["']/i.exec(attrs)?.[1] ?? "";
      const text = label.replace(/<[^>]+>/g, "").trim();
      if (!href || /^\s*javascript:/i.test(href)) {
        if (/^\s*javascript:/i.test(href)) strippedUnsafe++;
        return text;
      }
      return `[${text || href}](${href})`;
    })
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<(del|s|strike)\b[^>]*>([\s\S]*?)<\/\1>/gi, "~~$2~~")
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, "\n\n$1\n\n")
    .replace(/<\/?(?:div|section|article|main|header|footer|span|nav|aside|figure|figcaption)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "");

  let md = decodeBasicEntities(html);
  codeBlocks.forEach((blk, idx) => {
    md = md.replace(`__CODE_BLOCK_${idx}__`, blk);
  });

  md = md
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { markdown: md, strippedUnsafe };
}

// ============================================================================
// 2. Markdown Formatter
// ============================================================================

export function formatMarkdown(
  input: string,
  options: { bulletChar?: "-" | "*"; normalizeHeadings?: boolean; collapseBlankLines?: boolean } = {},
): { formatted: string; changes: number } {
  const bullet = options.bulletChar ?? "-";
  const normalizeHeadings = options.normalizeHeadings ?? true;
  const collapseBlankLines = options.collapseBlankLines ?? true;

  const lines = input.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let inFence = false;
  let changes = 0;

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (/^\s*(```|~~~)/.test(raw)) {
      inFence = !inFence;
      const trimmed = raw.trimEnd();
      if (trimmed !== raw) changes++;
      out.push(trimmed);
      continue;
    }
    if (inFence) {
      out.push(raw);
      continue;
    }

    let line = raw.replace(/[ \t]+$/, "");

    // Normalize ATX headings (#Title -> # Title, strip trailing hashes)
    if (normalizeHeadings && /^\s*#{1,6}\s*\S/.test(line)) {
      const m = /^\s*(#{1,6})\s*(.*?)\s*#*$/.exec(line);
      if (m) {
        const next = `${m[1]} ${m[2].trim()}`;
        if (next !== line) line = next;
        if (out.length > 0 && out[out.length - 1] !== "") {
          out.push("");
          changes++;
        }
      }
    }

    // Normalize unordered list markers
    const ulMatch = /^(\s*)[*+-]\s+(.*)$/.exec(line);
    if (ulMatch && !/^(\s*)([-*_]\s*){3,}$/.test(line)) {
      const indent = " ".repeat(Math.floor(ulMatch[1].length / 2) * 2);
      line = `${indent}${bullet} ${ulMatch[2].trim()}`;
    }

    // Normalize ordered list spacing
    const olMatch = /^(\s*)(\d+)[.)]\s+(.*)$/.exec(line);
    if (olMatch) {
      line = `${olMatch[1]}${olMatch[2]}. ${olMatch[3].trim()}`;
    }

    // Normalize blockquote spacing
    const bqMatch = /^(\s*>+)\s*(.*)$/.exec(line);
    if (bqMatch) {
      line = bqMatch[2] ? `${bqMatch[1]} ${bqMatch[2]}` : bqMatch[1];
    }

    if (line !== raw) changes++;
    out.push(line);

    // Add blank line after heading if next line is non-empty
    if (normalizeHeadings && /^#{1,6}\s/.test(line) && i + 1 < lines.length && lines[i + 1].trim() !== "") {
      out.push("");
      changes++;
    }
  }

  let formatted = out.join("\n");
  if (collapseBlankLines) {
    const collapsed = formatted.replace(/\n{3,}/g, "\n\n").trim();
    if (collapsed !== formatted) changes++;
    formatted = collapsed;
  }

  return { formatted, changes };
}

// ============================================================================
// 3. Duplicate Word Finder & Repeated Phrase Finder
// ============================================================================

export function findDuplicateWords(
  text: string,
  minFrequency = 3,
): {
  consecutiveDoubles: Array<{ word: string; line: number; snippet: string }>;
  overusedWords: Array<{ word: string; count: number }>;
  totalWords: number;
} {
  const consecutiveDoubles: Array<{ word: string; line: number; snippet: string }> = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const doubleRx = /\b([A-Za-z][A-Za-z'-]*)\s+\1\b/gi;

  lines.forEach((line, idx) => {
    let m: RegExpExecArray | null;
    while ((m = doubleRx.exec(line)) !== null) {
      const start = Math.max(0, m.index - 18);
      const end = Math.min(line.length, m.index + m[0].length + 18);
      consecutiveDoubles.push({
        word: m[1].toLowerCase(),
        line: idx + 1,
        snippet: line.slice(start, end).trim(),
      });
    }
  });

  const stopWords = new Set(["the", "and", "for", "that", "with", "this", "from", "are", "was", "were", "have", "has", "not", "but", "you", "your"]);
  const words = text.toLowerCase().match(/\b[a-z][a-z'-]{1,}\b/g) ?? [];
  const counts = new Map<string, number>();
  for (const w of words) {
    if (stopWords.has(w)) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const overusedWords = Array.from(counts.entries())
    .filter(([, c]) => c >= Math.max(2, minFrequency))
    .map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));

  return { consecutiveDoubles, overusedWords, totalWords: words.length };
}

export function findRepeatedPhrases(
  text: string,
  options: { minWords?: number; maxWords?: number; minOccurrences?: number } = {},
): Array<{ phrase: string; wordCount: number; count: number }> {
  const minW = Math.max(2, Math.min(6, options.minWords ?? 2));
  const maxW = Math.max(minW, Math.min(8, options.maxWords ?? 4));
  const minOcc = Math.max(2, options.minOccurrences ?? 2);

  const tokens = text.toLowerCase().match(/[a-z0-9']+/g) ?? [];
  const freq = new Map<string, { wordCount: number; count: number }>();

  for (let n = minW; n <= maxW; n++) {
    for (let i = 0; i <= tokens.length - n; i++) {
      const phrase = tokens.slice(i, i + n).join(" ");
      const cur = freq.get(phrase);
      if (cur) cur.count++;
      else freq.set(phrase, { wordCount: n, count: 1 });
    }
  }

  return Array.from(freq.entries())
    .filter(([, v]) => v.count >= minOcc)
    .map(([phrase, v]) => ({ phrase, wordCount: v.wordCount, count: v.count }))
    .sort((a, b) => b.count - a.count || b.wordCount - a.wordCount || a.phrase.localeCompare(b.phrase))
    .slice(0, 60);
}

// ============================================================================
// 4. Smart Quotes Converter & Phone Number Extractor & Markdown Diff
// ============================================================================

export function convertSmartQuotes(
  input: string,
  mode: "to-straight" | "to-smart" = "to-straight",
  includeDashesAndEllipsis = true,
): { output: string; replacements: number } {
  let replacements = 0;
  let out = input;

  if (mode === "to-straight") {
    const rules: Array<[RegExp, string]> = [
      [/[\u201C\u201D\u201E\u201F\u00AB\u00BB]/g, '"'],
      [/[\u2018\u2019\u201A\u201B\u2032]/g, "'"],
    ];
    if (includeDashesAndEllipsis) {
      rules.push([/\u2026/g, "..."], [/\u2014/g, "--"], [/\u2013/g, "-"]);
    }
    for (const [rx, rep] of rules) {
      out = out.replace(rx, () => {
        replacements++;
        return rep;
      });
    }
    return { output: out, replacements };
  }

  // Straight -> Smart typographic quotes
  out = out
    .replace(/(^|[\s([{<])"/g, (_, pre: string) => {
      replacements++;
      return `${pre}\u201C`;
    })
    .replace(/"/g, () => {
      replacements++;
      return "\u201D";
    })
    .replace(/(^|[\s([{<])'/g, (_, pre: string) => {
      replacements++;
      return `${pre}\u2018`;
    })
    .replace(/'/g, () => {
      replacements++;
      return "\u2019";
    });

  if (includeDashesAndEllipsis) {
    out = out
      .replace(/\.\.\./g, () => {
        replacements++;
        return "\u2026";
      })
      .replace(/--/g, () => {
        replacements++;
        return "\u2014";
      });
  }
  return { output: out, replacements };
}

export interface ExtractedPhone {
  raw: string;
  normalized: string;
  digits: string;
  isInternational: boolean;
}

export function extractPhoneNumbers(text: string, deduplicate = true): ExtractedPhone[] {
  const rx = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,5}(?:\s*(?:x|ext\.?)\s*\d{1,5})?/gi;
  const results: ExtractedPhone[] = [];
  const seen = new Set<string>();
  let m: RegExpExecArray | null;

  while ((m = rx.exec(text)) !== null) {
    const raw = m[0].trim();
    // Skip dates like 2026-12-07 or version numbers like 16.5.0
    if (/^\d{4}[-/.]\d{2}[-/.]\d{2}$/.test(raw)) continue;
    const basePart = raw.replace(/\s*(?:x|ext\.?)\s*\d+$/i, "");
    const digits = basePart.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 15) continue;
    const isInternational = raw.startsWith("+");
    const normalized = isInternational ? `+${digits}` : digits.length === 10 ? `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}` : digits;
    if (deduplicate && seen.has(digits)) continue;
    seen.add(digits);
    results.push({ raw, normalized, digits, isInternational });
  }
  return results;
}

export interface MarkdownDiffLine {
  type: "same" | "add" | "remove";
  text: string;
  leftLine?: number;
  rightLine?: number;
}

export function computeMarkdownDiff(
  leftMd: string,
  rightMd: string,
): { lines: MarkdownDiffLine[]; added: number; removed: number; unchanged: number; unified: string } {
  const a = leftMd.replace(/\r\n/g, "\n").split("\n");
  const b = rightMd.replace(/\r\n/g, "\n").split("\n");
  const m = a.length;
  const n = b.length;

  // LCS dynamic programming table
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const lines: MarkdownDiffLine[] = [];
  let i = 0;
  let j = 0;
  let added = 0;
  let removed = 0;
  let unchanged = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: "same", text: a[i], leftLine: i + 1, rightLine: j + 1 });
      unchanged++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: "remove", text: a[i], leftLine: i + 1 });
      removed++;
      i++;
    } else {
      lines.push({ type: "add", text: b[j], rightLine: j + 1 });
      added++;
      j++;
    }
  }
  while (i < m) {
    lines.push({ type: "remove", text: a[i], leftLine: i + 1 });
    removed++;
    i++;
  }
  while (j < n) {
    lines.push({ type: "add", text: b[j], rightLine: j + 1 });
    added++;
    j++;
  }

  const unified = lines
    .map((l) => `${l.type === "add" ? "+" : l.type === "remove" ? "-" : " "} ${l.text}`)
    .join("\n");

  return { lines, added, removed, unchanged, unified };
}

// ============================================================================
// 5. Complete Unicode Fancy Text Styles & Fancy-to-Plain Converter
// ============================================================================

const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const LOWER = "abcdefghijklmnopqrstuvwxyz";
const DIGITS = "0123456789";

function mapRange(
  text: string,
  upperStart: number,
  lowerStart: number,
  digitStart?: number,
  overrides: Record<string, string> = {},
): string {
  return Array.from(text)
    .map((ch) => {
      if (overrides[ch]) return overrides[ch];
      const u = UPPER.indexOf(ch);
      if (u >= 0) return String.fromCodePoint(upperStart + u);
      const l = LOWER.indexOf(ch);
      if (l >= 0) return String.fromCodePoint(lowerStart + l);
      if (digitStart !== undefined) {
        const d = DIGITS.indexOf(ch);
        if (d >= 0) return String.fromCodePoint(digitStart + d);
      }
      return ch;
    })
    .join("");
}

const SMALL_CAPS_MAP: Record<string, string> = {
  a: "ᴀ", b: "ʙ", c: "ᴄ", d: "ᴅ", e: "ᴇ", f: "ꜰ", g: "ɢ", h: "ʜ", i: "ɪ",
  j: "ᴊ", k: "ᴋ", l: "ʟ", m: "ᴍ", n: "ɴ", o: "ᴏ", p: "ᴘ", q: "ǫ", r: "ʀ",
  s: "s", t: "ᴛ", u: "ᴜ", v: "ᴠ", w: "ᴡ", x: "x", y: "ʏ", z: "ᴢ",
};

const UPSIDE_DOWN_MAP: Record<string, string> = {
  a: "ɐ", b: "q", c: "ɔ", d: "p", e: "ǝ", f: "ɟ", g: "ƃ", h: "ɥ", i: "ı",
  j: "ɾ", k: "ʞ", l: "l", m: "ɯ", n: "u", o: "o", p: "d", q: "b", r: "ɹ",
  s: "s", t: "ʇ", u: "n", v: "ʌ", w: "ʍ", x: "x", y: "ʎ", z: "z",
  A: "∀", B: "𐐒", C: "Ɔ", D: "ᗡ", E: "Ǝ", F: "Ⅎ", G: "פ", H: "H", I: "I",
  J: "ſ", K: "ʞ", L: "˥", M: "W", N: "N", O: "O", P: "Ԁ", Q: "Q", R: "ᴚ",
  S: "S", T: "┴", U: "∩", V: "Λ", W: "M", X: "X", Y: "⅄", Z: "Z",
  "1": "Ɩ", "2": "ᄅ", "3": "Ɛ", "4": "ㄣ", "5": "ϛ", "6": "9", "7": "ㄥ", "8": "8", "9": "6", "0": "0",
  ".": "˙", ",": "'", "?": "¿", "!": "¡", "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{",
  "<": ">", ">": "<", "&": "⅋", "_": "‾",
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  a: "ᵃ", b: "ᵇ", c: "ᶜ", d: "ᵈ", e: "ᵉ", f: "ᶠ", g: "ᵍ", h: "ʰ", i: "ⁱ",
  j: "ʲ", k: "ᵏ", l: "ˡ", m: "ᵐ", n: "ⁿ", o: "ᵒ", p: "ᵖ", q: "ᵠ", r: "ʳ",
  s: "ˢ", t: "ᵗ", u: "ᵘ", v: "ᵛ", w: "ʷ", x: "ˣ", y: "ʸ", z: "ᶻ",
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹",
};

const SCRIPT_OVERRIDES: Record<string, string> = {
  B: "\u212C", E: "\u2130", F: "\u2131", H: "\u210B", I: "\u2110", L: "\u2112", M: "\u2133", R: "\u211B",
  e: "\u212F", g: "\u210A", o: "\u2134",
};

const FRAKTUR_OVERRIDES: Record<string, string> = {
  C: "\u212D", H: "\u210C", I: "\u2111", R: "\u211C", Z: "\u2128",
};

const DOUBLE_STRUCK_OVERRIDES: Record<string, string> = {
  C: "\u2102", H: "\u210D", N: "\u2115", P: "\u2119", Q: "\u211A", R: "\u211D", Z: "\u2124",
};

const ITALIC_SERIF_OVERRIDES: Record<string, string> = {
  h: "\u210E",
};

function applyCombining(text: string, mark: string): string {
  return Array.from(text)
    .map((ch) => (/\s/.test(ch) ? ch : `${ch}${mark}`))
    .join("");
}

export function transformSmallCaps(text: string, convertUppercase = false): string {
  return Array.from(text)
    .map((ch) => {
      if (convertUppercase && UPPER.includes(ch)) return SMALL_CAPS_MAP[ch.toLowerCase()] ?? ch;
      return SMALL_CAPS_MAP[ch] ?? ch;
    })
    .join("");
}

export function transformUpsideDown(text: string, reverseOrder = true): string {
  const mapped = Array.from(text).map((ch) => UPSIDE_DOWN_MAP[ch] ?? ch);
  return (reverseOrder ? mapped.reverse() : mapped).join("");
}

export function transformBubbleStyle(
  text: string,
  variant: "circled" | "filled-circle" | "squared" | "filled-square" = "circled",
): string {
  return Array.from(text)
    .map((ch) => {
      const u = UPPER.indexOf(ch);
      const l = LOWER.indexOf(ch);
      const d = DIGITS.indexOf(ch);
      if (variant === "circled") {
        if (u >= 0) return String.fromCodePoint(0x24b6 + u);
        if (l >= 0) return String.fromCodePoint(0x24d0 + l);
        if (d === 0) return "\u24EA";
        if (d > 0) return String.fromCodePoint(0x2460 + d - 1);
        return ch;
      }
      if (variant === "filled-circle") {
        const idx = u >= 0 ? u : l;
        if (idx >= 0) return String.fromCodePoint(0x1f150 + idx);
        if (d === 0) return "\u24FF";
        if (d > 0) return String.fromCodePoint(0x2776 + d - 1);
        return ch;
      }
      if (variant === "squared") {
        const idx = u >= 0 ? u : l;
        if (idx >= 0) return String.fromCodePoint(0x1f130 + idx);
        return ch;
      }
      const idx = u >= 0 ? u : l;
      if (idx >= 0) return String.fromCodePoint(0x1f170 + idx);
      return ch;
    })
    .join("");
}

export function transformStrikethrough(
  text: string,
  variant: "long-stroke" | "short-stroke" | "slash" | "underline" | "double-underline" | "tilde" = "long-stroke",
): string {
  const markMap: Record<typeof variant, string> = {
    "long-stroke": "\u0336",
    "short-stroke": "\u0335",
    slash: "\u0338",
    underline: "\u0332",
    "double-underline": "\u0333",
    tilde: "\u0334",
  };
  return applyCombining(text, markMap[variant]);
}

export interface UnicodeStyleVariant {
  id: string;
  label: string;
  group: "bold" | "italic" | "cursive" | "strike" | "bubble" | "special";
  transform: (text: string) => string;
}

export const UNICODE_STYLES: UnicodeStyleVariant[] = [
  { id: "bold-sans", label: "Bold Sans", group: "bold", transform: (t) => mapRange(t, 0x1d5d4, 0x1d5ee, 0x1d7ec) },
  { id: "bold-serif", label: "Bold Serif", group: "bold", transform: (t) => mapRange(t, 0x1d400, 0x1d41a, 0x1d7ce) },
  { id: "bold-italic-sans", label: "Bold Italic Sans", group: "bold", transform: (t) => mapRange(t, 0x1d63c, 0x1d656) },
  { id: "bold-italic-serif", label: "Bold Italic Serif", group: "bold", transform: (t) => mapRange(t, 0x1d468, 0x1d482) },
  { id: "double-struck", label: "Double-Struck", group: "bold", transform: (t) => mapRange(t, 0x1d538, 0x1d552, 0x1d7d8, DOUBLE_STRUCK_OVERRIDES) },
  { id: "italic-sans", label: "Italic Sans", group: "italic", transform: (t) => mapRange(t, 0x1d608, 0x1d622) },
  { id: "italic-serif", label: "Italic Serif", group: "italic", transform: (t) => mapRange(t, 0x1d434, 0x1d44e, undefined, ITALIC_SERIF_OVERRIDES) },
  { id: "script", label: "Cursive Script", group: "cursive", transform: (t) => mapRange(t, 0x1d49c, 0x1d4b6, undefined, SCRIPT_OVERRIDES) },
  { id: "bold-script", label: "Bold Cursive", group: "cursive", transform: (t) => mapRange(t, 0x1d4d0, 0x1d4ea) },
  { id: "fraktur", label: "Gothic Fraktur", group: "cursive", transform: (t) => mapRange(t, 0x1d504, 0x1d51e, undefined, FRAKTUR_OVERRIDES) },
  { id: "bold-fraktur", label: "Bold Fraktur", group: "cursive", transform: (t) => mapRange(t, 0x1d56c, 0x1d586) },
  { id: "monospace", label: "Monospace", group: "special", transform: (t) => mapRange(t, 0x1d670, 0x1d68a, 0x1d7f6) },
  { id: "sans-normal", label: "Clean Sans", group: "special", transform: (t) => mapRange(t, 0x1d5a0, 0x1d5ba, 0x1d7e2) },
  { id: "small-caps", label: "Small Caps", group: "special", transform: (t) => transformSmallCaps(t, false) },
  { id: "bubble-circled", label: "Circled Bubble", group: "bubble", transform: (t) => transformBubbleStyle(t, "circled") },
  { id: "bubble-filled", label: "Filled Bubble", group: "bubble", transform: (t) => transformBubbleStyle(t, "filled-circle") },
  { id: "squared", label: "Squared Letters", group: "bubble", transform: (t) => transformBubbleStyle(t, "squared") },
  { id: "filled-square", label: "Filled Squares", group: "bubble", transform: (t) => transformBubbleStyle(t, "filled-square") },
  { id: "strikethrough", label: "Strikethrough", group: "strike", transform: (t) => transformStrikethrough(t, "long-stroke") },
  { id: "slash-through", label: "Slash-Through", group: "strike", transform: (t) => transformStrikethrough(t, "slash") },
  { id: "underline", label: "Underline", group: "strike", transform: (t) => transformStrikethrough(t, "underline") },
  { id: "double-underline", label: "Double Underline", group: "strike", transform: (t) => transformStrikethrough(t, "double-underline") },
  { id: "upside-down", label: "Upside Down", group: "special", transform: (t) => transformUpsideDown(t, true) },
  {
    id: "fullwidth",
    label: "Fullwidth Vaporwave",
    group: "special",
    transform: (t) =>
      Array.from(t)
        .map((ch) => {
          const cp = ch.codePointAt(0) ?? 0;
          if (cp === 0x20) return "\u3000";
          if (cp >= 0x21 && cp <= 0x7e) return String.fromCodePoint(cp + 0xfee0);
          return ch;
        })
        .join(""),
  },
  {
    id: "superscript",
    label: "Tiny Superscript",
    group: "special",
    transform: (t) =>
      Array.from(t.toLowerCase())
        .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
        .join(""),
  },
  { id: "spaced", label: "W i d e  S p a c e d", group: "special", transform: (t) => Array.from(t).join(" ") },
];

// Build reverse lookup table for fancyTextToPlainText covering every styled codepoint
const REVERSE_FANCY_MAP: Map<string, string> = (() => {
  const map = new Map<string, string>();
  const sample = `${UPPER}${LOWER}${DIGITS}`;
  for (const style of UNICODE_STYLES) {
    if (["strikethrough", "slash-through", "underline", "double-underline", "upside-down", "spaced"].includes(style.id)) {
      continue;
    }
    const transformed = Array.from(style.transform(sample));
    const orig = Array.from(sample);
    if (transformed.length === orig.length) {
      for (let i = 0; i < orig.length; i++) {
        if (transformed[i] !== orig[i] && !map.has(transformed[i])) {
          map.set(transformed[i], orig[i]);
        }
      }
    }
  }
  map.set("\u3000", " ");
  return map;
})();

export function fancyTextToPlainText(input: string): { plain: string; convertedChars: number } {
  let convertedChars = 0;
  // First strip combining overlay marks (strikethrough/underline/slash/tilde)
  const stripped = input.replace(/[\u0332-\u0338]/g, () => {
    convertedChars++;
    return "";
  });

  const out = Array.from(stripped)
    .map((ch) => {
      const mapped = REVERSE_FANCY_MAP.get(ch);
      if (mapped) {
        convertedChars++;
        return mapped;
      }
      const nfkc = ch.normalize("NFKC");
      if (nfkc !== ch && /^[\x20-\x7e]+$/.test(nfkc)) {
        convertedChars++;
        return nfkc;
      }
      return ch;
    })
    .join("");

  return { plain: out, convertedChars };
}
