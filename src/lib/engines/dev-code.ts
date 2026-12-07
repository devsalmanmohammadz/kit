// Pure TypeScript developer engines: HTML/CSS formatting & minification,
// ASCII/Octal/Unicode/Base32/Whitespace inspection, Regex split/extract/library,
// Query strings, cURL parsing & HTTP codegen, GitHub URL parser, SemVer calculator,
// Conventional Commits, Git branch naming, User-Agent parser, and developer references.

// ============================================================================
// 1. HTML Formatter & Minifier + CSS Formatter
// ============================================================================

const VOID_HTML_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr",
]);

export function formatHtml(html: string, indentSize = 2): string {
  const src = html.trim();
  if (!src) return "";
  const tokens = src.match(/<!--[\s\S]*?-->|<![A-Za-z][^>]*>|<\/?[A-Za-z][^>]*>|[^<]+/g) ?? [];
  const lines: string[] = [];
  let depth = 0;
  let preserveDepth = 0;

  for (const token of tokens) {
    if (preserveDepth > 0) {
      lines.push(token);
      const closeMatch = /^<\/(pre|code|script|style)\b/i.exec(token.trim());
      if (closeMatch) preserveDepth = Math.max(0, preserveDepth - 1);
      continue;
    }

    const trimmed = token.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("</")) {
      depth = Math.max(0, depth - 1);
      lines.push(`${" ".repeat(depth * indentSize)}${trimmed}`);
    } else if (trimmed.startsWith("<!--") || trimmed.startsWith("<!")) {
      lines.push(`${" ".repeat(depth * indentSize)}${trimmed}`);
    } else if (trimmed.startsWith("<")) {
      lines.push(`${" ".repeat(depth * indentSize)}${trimmed}`);
      const tagMatch = /^<([A-Za-z][\w:-]*)/.exec(trimmed);
      const tagName = tagMatch ? tagMatch[1].toLowerCase() : "";
      const selfClosing = trimmed.endsWith("/>") || VOID_HTML_TAGS.has(tagName);
      if (!selfClosing) {
        if (tagName === "pre" || tagName === "script" || tagName === "style") {
          preserveDepth++;
        } else {
          depth++;
        }
      }
    } else {
      lines.push(`${" ".repeat(depth * indentSize)}${trimmed.replace(/\s+/g, " ")}`);
    }
  }
  return lines.join("\n");
}

export function minifyHtml(html: string): string {
  const preserved: string[] = [];
  const withPlaceholders = html.replace(/<(pre|script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (m) => {
    const idx = preserved.push(m) - 1;
    return `__ALLKIT_PRESERVE_${idx}__`;
  });

  const compact = withPlaceholders
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\s+/g, " ")
    .replace(/>\s+</g, "><")
    .trim();

  return compact.replace(/__ALLKIT_PRESERVE_(\d+)__/g, (_, idx) => preserved[Number(idx)] ?? "");
}

export function formatCss(css: string, indentSize = 2): string {
  const src = css.trim();
  if (!src) return "";
  let out = "";
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let inComment = false;
  let parenDepth = 0;
  let lineStart = true;

  const indent = () => " ".repeat(depth * indentSize);

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];

    if (inComment) {
      out += ch;
      if (ch === "*" && next === "/") {
        out += "/";
        i++;
        inComment = false;
        out += "\n";
        lineStart = true;
      }
      continue;
    }

    if (!inSingle && !inDouble && ch === "/" && next === "*") {
      if (!lineStart) out = out.trimEnd() + "\n";
      out += indent() + "/*";
      i++;
      inComment = true;
      lineStart = false;
      continue;
    }

    if (ch === "'" && !inDouble && src[i - 1] !== "\\") {
      inSingle = !inSingle;
      if (lineStart) {
        out += indent();
        lineStart = false;
      }
      out += ch;
      continue;
    }
    if (ch === '"' && !inSingle && src[i - 1] !== "\\") {
      inDouble = !inDouble;
      if (lineStart) {
        out += indent();
        lineStart = false;
      }
      out += ch;
      continue;
    }

    if (inSingle || inDouble) {
      out += ch;
      continue;
    }

    if (ch === "(") parenDepth++;
    if (ch === ")") parenDepth = Math.max(0, parenDepth - 1);

    if (ch === "{") {
      out = out.trimEnd() + " {\n";
      depth++;
      lineStart = true;
    } else if (ch === "}") {
      depth = Math.max(0, depth - 1);
      out = out.trimEnd() + "\n" + indent() + "}\n";
      if (depth === 0) out += "\n";
      lineStart = true;
    } else if (ch === ";" && parenDepth === 0) {
      out = out.trimEnd() + ";\n";
      lineStart = true;
    } else if (/\s/.test(ch)) {
      if (!lineStart && !out.endsWith(" ") && !out.endsWith("\n")) {
        out += " ";
      }
    } else {
      if (lineStart) {
        out += indent();
        lineStart = false;
      }
      out += ch;
    }
  }
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

// ============================================================================
// 2. Character Encodings, RFC 4648 Base32, Unicode Inspector & Whitespace
// ============================================================================

export function textToAsciiCodes(text: string): string {
  return Array.from(new TextEncoder().encode(text))
    .map((b) => String(b))
    .join(" ");
}

export function asciiCodesToText(codes: string): { output: string; error?: string } {
  const parts = codes.trim().split(/[\s,]+/).filter(Boolean);
  if (!parts.length) return { output: "" };
  const bytes: number[] = [];
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return { output: "", error: `Invalid decimal byte '${p}'.` };
    const n = Number(p);
    if (n < 0 || n > 255) return { output: "", error: `Byte value ${n} is outside 0–255.` };
    bytes.push(n);
  }
  return { output: new TextDecoder().decode(new Uint8Array(bytes)) };
}

export function textToOctal(text: string): string {
  return Array.from(new TextEncoder().encode(text))
    .map((b) => b.toString(8).padStart(3, "0"))
    .join(" ");
}

export function octalToText(octal: string): { output: string; error?: string } {
  const parts = octal.trim().split(/[\s,]+/).filter(Boolean);
  if (!parts.length) return { output: "" };
  const bytes: number[] = [];
  for (const p of parts) {
    if (!/^[0-7]+$/.test(p)) return { output: "", error: `Invalid octal value '${p}'.` };
    const n = parseInt(p, 8);
    if (n < 0 || n > 255) return { output: "", error: `Octal value '${p}' exceeds single byte (377).` };
    bytes.push(n);
  }
  return { output: new TextDecoder().decode(new Uint8Array(bytes)) };
}

export function textToUnicodeEscapes(text: string, format: "js" | "es6" = "js"): string {
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (format === "es6") {
      out += `\\u{${cp.toString(16).toUpperCase()}}`;
    } else if (cp <= 0xffff) {
      out += `\\u${cp.toString(16).toUpperCase().padStart(4, "0")}`;
    } else {
      const s = cp - 0x10000;
      const hi = 0xd800 + (s >> 10);
      const lo = 0xdc00 + (s & 0x3ff);
      out += `\\u${hi.toString(16).toUpperCase()}\\u${lo.toString(16).toUpperCase()}`;
    }
  }
  return out;
}

export function unicodeEscapesToText(input: string): { output: string; error?: string } {
  try {
    const output = input
      .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
      .replace(/\\u([0-9a-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    return { output };
  } catch (e) {
    return { output: "", error: e instanceof Error ? e.message : "Invalid Unicode escape sequence." };
  }
}

export function textToCodePoints(text: string): string {
  return Array.from(text)
    .map((ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`)
    .join(" ");
}

export function codePointsToText(input: string): { output: string; error?: string } {
  const parts = input.trim().split(/[\s,]+/).filter(Boolean);
  if (!parts.length) return { output: "" };
  try {
    const chars = parts.map((p) => {
      const hex = p.replace(/^U\+/i, "").replace(/^0x/i, "");
      if (!/^[0-9a-fA-F]+$/.test(hex)) throw new Error(`Invalid code point '${p}'.`);
      const cp = parseInt(hex, 16);
      if (cp < 0 || cp > 0x10ffff) throw new Error(`Code point U+${hex} is out of Unicode range.`);
      return String.fromCodePoint(cp);
    });
    return { output: chars.join("") };
  } catch (e) {
    return { output: "", error: e instanceof Error ? e.message : "Invalid code point input." };
  }
}

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function encodeBase32Bytes(bytes: Uint8Array, pad = true): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  if (pad) {
    while (out.length % 8 !== 0) out += "=";
  }
  return out;
}

export function encodeBase32(text: string, pad = true): string {
  return encodeBase32Bytes(new TextEncoder().encode(text), pad);
}

export function decodeBase32ToBytes(input: string): { bytes?: Uint8Array; error?: string } {
  const clean = input.toUpperCase().replace(/[\s-]+/g, "").replace(/=+$/, "");
  if (!clean) return { bytes: new Uint8Array(0) };
  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) {
      return { error: `Invalid RFC 4648 Base32 character '${clean[i]}' at position ${i + 1}.` };
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return { bytes: new Uint8Array(out) };
}

export function decodeBase32(input: string): { output: string; error?: string } {
  const res = decodeBase32ToBytes(input);
  if (res.error || !res.bytes) return { output: "", error: res.error };
  return { output: new TextDecoder().decode(res.bytes) };
}

export interface UnicodeCharInfo {
  char: string;
  display: string;
  codePoint: string;
  decimal: number;
  utf8Hex: string;
  utf16Hex: string;
  category: string;
}

export function inspectUnicodeCharacters(text: string): UnicodeCharInfo[] {
  const encoder = new TextEncoder();
  return Array.from(text).map((ch) => {
    const cp = ch.codePointAt(0)!;
    const utf8Hex = Array.from(encoder.encode(ch))
      .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
      .join(" ");
    const utf16Units: string[] = [];
    for (let k = 0; k < ch.length; k++) {
      utf16Units.push(ch.charCodeAt(k).toString(16).toUpperCase().padStart(4, "0"));
    }
    let category = "Symbol / Other";
    if (cp <= 0x1f || (cp >= 0x7f && cp <= 0x9f)) category = "Control";
    else if (cp === 0x20 || cp === 0xa0 || cp === 0x200b || cp === 0xfeff) category = "Whitespace / Invisible";
    else if (cp >= 0x30 && cp <= 0x39) category = "ASCII Digit";
    else if ((cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a)) category = "ASCII Letter";
    else if (cp >= 0x21 && cp <= 0x7e) category = "ASCII Punctuation";
    else if (cp >= 0x1f300 && cp <= 0x1faff) category = "Emoji / Pictograph";
    else if (cp >= 0x4e00 && cp <= 0x9fff) category = "CJK Unified Ideograph";
    else if (cp >= 0x00c0 && cp <= 0x024f) category = "Latin Extended";

    const display =
      cp === 0x20
        ? "␠ (SPACE)"
        : cp === 0x09
          ? "⇥ (TAB)"
          : cp === 0x0a
            ? "↵ (LF)"
            : cp === 0x0d
              ? "⏎ (CR)"
              : cp === 0xa0
                ? "⍽ (NBSP)"
                : cp === 0x200b
                  ? "⟪ZWSP⟫"
                  : cp === 0xfeff
                    ? "⟪BOM⟫"
                    : ch;

    return {
      char: ch,
      display,
      codePoint: `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`,
      decimal: cp,
      utf8Hex,
      utf16Hex: utf16Units.join(" "),
      category,
    };
  });
}

export interface WhitespaceReport {
  visualized: string;
  counts: {
    spaces: number;
    tabs: number;
    lf: number;
    cr: number;
    nbsp: number;
    zeroWidth: number;
    otherInvisible: number;
  };
}

export function visualizeWhitespace(text: string): WhitespaceReport {
  const counts = { spaces: 0, tabs: 0, lf: 0, cr: 0, nbsp: 0, zeroWidth: 0, otherInvisible: 0 };
  let out = "";
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (ch === " ") {
      counts.spaces++;
      out += "·";
    } else if (ch === "\t") {
      counts.tabs++;
      out += "→   ";
    } else if (ch === "\n") {
      counts.lf++;
      out += "↵\n";
    } else if (ch === "\r") {
      counts.cr++;
      out += "⏎";
    } else if (cp === 0x00a0) {
      counts.nbsp++;
      out += "⍽";
    } else if (cp === 0x200b || cp === 0x200c || cp === 0x200d || cp === 0xfeff) {
      counts.zeroWidth++;
      out += `[U+${cp.toString(16).toUpperCase().padStart(4, "0")}]`;
    } else if ((cp >= 0x2000 && cp <= 0x200a) || cp === 0x3000 || cp === 0x00ad) {
      counts.otherInvisible++;
      out += `[U+${cp.toString(16).toUpperCase().padStart(4, "0")}]`;
    } else {
      out += ch;
    }
  }
  return { visualized: out, counts };
}

const ASCII_CONTROL_NAMES = [
  "NUL", "SOH", "STX", "ETX", "EOT", "ENQ", "ACK", "BEL",
  "BS", "HT", "LF", "VT", "FF", "CR", "SO", "SI",
  "DLE", "DC1", "DC2", "DC3", "DC4", "NAK", "SYN", "ETB",
  "CAN", "EM", "SUB", "ESC", "FS", "GS", "RS", "US",
];

export const ASCII_TABLE = Array.from({ length: 128 }, (_, code) => ({
  dec: code,
  hex: code.toString(16).toUpperCase().padStart(2, "0"),
  oct: code.toString(8).padStart(3, "0"),
  bin: code.toString(2).padStart(8, "0"),
  char: code < 32 ? ASCII_CONTROL_NAMES[code] : code === 32 ? "SPACE" : code === 127 ? "DEL" : String.fromCharCode(code),
  category:
    code < 32 || code === 127
      ? "Control"
      : code === 32
        ? "Whitespace"
        : code >= 48 && code <= 57
          ? "Digit"
          : code >= 65 && code <= 90
            ? "Uppercase"
            : code >= 97 && code <= 122
              ? "Lowercase"
              : "Punctuation",
}));

// ============================================================================
// 3. Regex Splitter, Match Extractor & Curated Regex Library
// ============================================================================

export function splitByRegex(
  text: string,
  pattern: string,
  flags = "",
): { parts: string[]; error?: string } {
  if (!pattern) return { parts: [text] };
  try {
    const safeFlags = flags.replace(/[^gimsuy]/g, "").replace(/g/g, "");
    const rx = new RegExp(pattern, safeFlags);
    return { parts: text.split(rx) };
  } catch (e) {
    return { parts: [], error: e instanceof Error ? e.message : "Invalid regular expression." };
  }
}

export function extractRegexMatches(
  text: string,
  pattern: string,
  flags = "g",
  groupIndex = 0,
): { matches: string[]; error?: string } {
  if (!pattern) return { matches: [] };
  try {
    const safeFlags = flags.replace(/[^gimsuy]/g, "");
    const finalFlags = safeFlags.includes("g") ? safeFlags : `${safeFlags}g`;
    const rx = new RegExp(pattern, finalFlags);
    const matches: string[] = [];
    let m: RegExpExecArray | null;
    let safety = 0;
    while ((m = rx.exec(text)) !== null && safety < 5000) {
      safety++;
      const picked = m[groupIndex] ?? m[0];
      matches.push(picked);
      if (m[0].length === 0) rx.lastIndex++;
    }
    return { matches };
  } catch (e) {
    return { matches: [], error: e instanceof Error ? e.message : "Invalid regular expression." };
  }
}

export const REGEX_LIBRARY = [
  { name: "Email address", category: "Contact", pattern: "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}", flags: "g", sample: "Reach ada@allkit.dev or ops@company.co.uk" },
  { name: "HTTP / HTTPS URL", category: "Web", pattern: "https?:\\/\\/[\\w.-]+(?:\\.[\\w.-]+)+[\\w\\-._~:/?#[\\]@!$&'()*+,;=%]*", flags: "g", sample: "Docs at https://allkit.dev/docs?v=2#start" },
  { name: "UUID (v1–v5)", category: "Identifiers", pattern: "[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}", flags: "gi", sample: "id=550e8400-e29b-41d4-a716-446655440000" },
  { name: "IPv4 address", category: "Network", pattern: "\\b(?:(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)\\b", flags: "g", sample: "Nodes: 192.168.1.10 and 10.0.0.254" },
  { name: "ISO 8601 Date (YYYY-MM-DD)", category: "Date", pattern: "\\b\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])\\b", flags: "g", sample: "Released 2026-04-15, next 2026-12-01" },
  { name: "Semantic Version (SemVer)", category: "Dev", pattern: "\\bv?(\\d+)\\.(\\d+)\\.(\\d+)(?:-([0-9A-Za-z.-]+))?(?:\\+([0-9A-Za-z.-]+))?\\b", flags: "g", sample: "Upgraded v2.14.0-rc.1+build.42" },
  { name: "Hex Color (#RGB / #RRGGBB)", category: "CSS", pattern: "#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\\b", flags: "g", sample: "Colors: #0EA5E9, #fff, #18181B" },
  { name: "URL Slug", category: "Web", pattern: "^[a-z0-9]+(?:-[a-z0-9]+)*$", flags: "", sample: "batch-5-developer-tools" },
  { name: "JWT Token", category: "Security", pattern: "eyJ[A-Za-z0-9_-]+\\.eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+", flags: "g", sample: "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig123" },
  { name: "Markdown Link", category: "Text", pattern: "\\[([^\\]]+)\\]\\((https?:\\/\\/[^)]+)\\)", flags: "g", sample: "Read [Guide](https://example.com/guide)" },
  { name: "US / E.164 Phone", category: "Contact", pattern: "\\+?\\d{1,3}[\\s.-]?\\(?\\d{3}\\)?[\\s.-]?\\d{3}[\\s.-]?\\d{4}", flags: "g", sample: "Call +1 (555) 234-5678" },
  { name: "Strong Password (8+, mixed)", category: "Security", pattern: "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z\\d]).{8,}$", flags: "", sample: "AllKit#2026!" },
];

// ============================================================================
// 4. Query String, cURL Parser, Multi-Language HTTP Codegen & GitHub URL
// ============================================================================

export interface ParsedHttpRequest {
  method: string;
  url: string;
  headers: Array<{ key: string; value: string }>;
  body: string;
}

export function parseQueryString(input: string): {
  baseUrl: string;
  params: Array<{ key: string; value: string }>;
  json: string;
} {
  const trimmed = input.trim();
  let baseUrl = "";
  let queryPart = trimmed;
  const qIdx = trimmed.indexOf("?");
  if (qIdx !== -1) {
    baseUrl = trimmed.slice(0, qIdx);
    queryPart = trimmed.slice(qIdx + 1);
  }
  const hashIdx = queryPart.indexOf("#");
  if (hashIdx !== -1) queryPart = queryPart.slice(0, hashIdx);

  const search = new URLSearchParams(queryPart);
  const params: Array<{ key: string; value: string }> = [];
  const obj: Record<string, string | string[]> = {};
  search.forEach((value, key) => {
    params.push({ key, value });
    if (key in obj) {
      const existing = obj[key];
      obj[key] = Array.isArray(existing) ? [...existing, value] : [existing, value];
    } else {
      obj[key] = value;
    }
  });
  return { baseUrl, params, json: JSON.stringify(obj, null, 2) };
}

export function buildQueryString(
  baseUrl: string,
  params: Array<{ key: string; value: string }>,
): string {
  const sp = new URLSearchParams();
  for (const p of params) {
    if (p.key.trim()) sp.append(p.key.trim(), p.value);
  }
  const qs = sp.toString();
  const base = baseUrl.trim().replace(/\?$/, "");
  if (!base) return qs ? `?${qs}` : "";
  return qs ? `${base}?${qs}` : base;
}

function tokenizeShell(command: string): string[] {
  const cleaned = command.replace(/\\\r?\n/g, " ");
  const tokens: string[] = [];
  let cur = "";
  let quote: "'" | '"' | null = null;
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (quote) {
      if (ch === "\\" && quote === '"' && i + 1 < cleaned.length) {
        cur += cleaned[++i];
      } else if (ch === quote) {
        quote = null;
      } else {
        cur += ch;
      }
    } else if (ch === "'" || ch === '"') {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (cur) {
        tokens.push(cur);
        cur = "";
      }
    } else {
      cur += ch;
    }
  }
  if (cur) tokens.push(cur);
  return tokens;
}

export function parseCurlCommand(input: string): { request?: ParsedHttpRequest; error?: string } {
  const tokens = tokenizeShell(input.trim());
  if (!tokens.length) return { error: "Paste a cURL command to convert." };

  let i = tokens[0].toLowerCase() === "curl" ? 1 : 0;
  let method = "";
  let url = "";
  const headers: Array<{ key: string; value: string }> = [];
  const bodies: string[] = [];

  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok === "-X" || tok === "--request") {
      method = (tokens[++i] ?? "GET").toUpperCase();
    } else if (tok === "-H" || tok === "--header") {
      const hdr = tokens[++i] ?? "";
      const sep = hdr.indexOf(":");
      if (sep !== -1) {
        headers.push({ key: hdr.slice(0, sep).trim(), value: hdr.slice(sep + 1).trim() });
      }
    } else if (tok === "-d" || tok === "--data" || tok === "--data-raw" || tok === "--data-binary") {
      bodies.push(tokens[++i] ?? "");
    } else if (tok === "-A" || tok === "--user-agent") {
      headers.push({ key: "User-Agent", value: tokens[++i] ?? "" });
    } else if (tok === "-u" || tok === "--user") {
      const creds = tokens[++i] ?? "";
      const b64 = typeof btoa === "function" ? btoa(creds) : Buffer.from(creds).toString("base64");
      headers.push({ key: "Authorization", value: `Basic ${b64}` });
    } else if (tok === "--url") {
      url = tokens[++i] ?? "";
    } else if (!tok.startsWith("-") && !url) {
      url = tok;
    }
    i++;
  }

  if (!url) return { error: "No URL found in cURL command." };
  const body = bodies.join("&");
  if (!method) method = body ? "POST" : "GET";
  return { request: { method, url, headers, body } };
}

export type HttpCodeTarget = "curl" | "fetch" | "axios" | "httpie" | "python" | "go" | "php";

export function generateHttpSnippet(req: ParsedHttpRequest, target: HttpCodeTarget): string {
  const method = (req.method || "GET").toUpperCase();
  const url = req.url.trim() || "https://api.example.com/v1/items";
  const headers = req.headers.filter((h) => h.key.trim());
  const body = req.body.trim();
  const isJsonBody = (() => {
    if (!body) return false;
    try {
      JSON.parse(body);
      return true;
    } catch {
      return false;
    }
  })();

  if (target === "curl") {
    const parts = [`curl -X ${method} '${url}'`];
    headers.forEach((h) => parts.push(`  -H '${h.key}: ${h.value}'`));
    if (body) parts.push(`  -d '${body.replace(/'/g, "'\\''")}'`);
    return parts.join(" \\\n");
  }

  if (target === "httpie") {
    const parts = [`http ${method} '${url}'`];
    headers.forEach((h) => parts.push(`  '${h.key}:${h.value}'`));
    if (body) return `echo '${body.replace(/'/g, "'\\''")}' | ${parts.join(" \\\n")}`;
    return parts.join(" \\\n");
  }

  if (target === "fetch") {
    const hdrObj = Object.fromEntries(headers.map((h) => [h.key, h.value]));
    const opts: string[] = [`  method: "${method}"`];
    if (headers.length) opts.push(`  headers: ${JSON.stringify(hdrObj, null, 2).replace(/\n/g, "\n  ")}`);
    if (body && method !== "GET" && method !== "HEAD") {
      opts.push(isJsonBody ? `  body: JSON.stringify(${body})` : `  body: ${JSON.stringify(body)}`);
    }
    return `const response = await fetch(${JSON.stringify(url)}, {\n${opts.join(",\n")}\n});\nconst data = await response.json();\nconsole.log(data);`;
  }

  if (target === "axios") {
    const hdrObj = Object.fromEntries(headers.map((h) => [h.key, h.value]));
    const cfg: string[] = [`  method: "${method.toLowerCase()}"`, `  url: ${JSON.stringify(url)}`];
    if (headers.length) cfg.push(`  headers: ${JSON.stringify(hdrObj, null, 2).replace(/\n/g, "\n  ")}`);
    if (body && method !== "GET") cfg.push(`  data: ${isJsonBody ? body : JSON.stringify(body)}`);
    return `import axios from "axios";\n\nconst { data } = await axios({\n${cfg.join(",\n")}\n});\nconsole.log(data);`;
  }

  if (target === "python") {
    const hdrObj = Object.fromEntries(headers.map((h) => [h.key, h.value]));
    const lines = ["import requests", ""];
    if (headers.length) lines.push(`headers = ${JSON.stringify(hdrObj, null, 2)}`);
    const args = [`${JSON.stringify(method)}`, `${JSON.stringify(url)}`];
    if (headers.length) args.push("headers=headers");
    if (body) args.push(isJsonBody ? `json=${body}` : `data=${JSON.stringify(body)}`);
    lines.push(`response = requests.request(${args.join(", ")})`);
    lines.push("print(response.status_code, response.text)");
    return lines.join("\n");
  }

  if (target === "go") {
    const bodyInit = body ? `strings.NewReader(${JSON.stringify(body)})` : "nil";
    const hdrLines = headers.map((h) => `  req.Header.Set(${JSON.stringify(h.key)}, ${JSON.stringify(h.value)})`).join("\n");
    return `package main\n\nimport (\n  "fmt"\n  "io"\n  "net/http"${body ? '\n  "strings"' : ""}\n)\n\nfunc main() {\n  req, _ := http.NewRequest(${JSON.stringify(method)}, ${JSON.stringify(url)}, ${bodyInit})\n${hdrLines ? hdrLines + "\n" : ""}  resp, _ := http.DefaultClient.Do(req)\n  defer resp.Body.Close()\n  b, _ := io.ReadAll(resp.Body)\n  fmt.Println(string(b))\n}`;
  }

  // PHP
  const hdrArr = headers.map((h) => `  ${JSON.stringify(`${h.key}: ${h.value}`)}`).join(",\n");
  return `<?php\n$ch = curl_init(${JSON.stringify(url)});\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\ncurl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${JSON.stringify(method)});\n${
    headers.length ? `curl_setopt($ch, CURLOPT_HTTPHEADER, [\n${hdrArr}\n]);\n` : ""
  }${body ? `curl_setopt($ch, CURLOPT_POSTFIELDS, ${JSON.stringify(body)});\n` : ""}$response = curl_exec($ch);\ncurl_close($ch);\necho $response;`;
}

export function parseGitHubUrl(input: string): {
  owner: string;
  repo: string;
  kind: string;
  ref: string;
  path: string;
  httpsClone: string;
  sshClone: string;
  rawUrl: string;
  zipUrl: string;
  error?: string;
} {
  const empty = { owner: "", repo: "", kind: "", ref: "", path: "", httpsClone: "", sshClone: "", rawUrl: "", zipUrl: "" };
  try {
    const normalized = input.trim().startsWith("http") ? input.trim() : `https://${input.trim()}`;
    const u = new URL(normalized);
    if (!/(^|\.)github\.com$/i.test(u.hostname) && u.hostname !== "raw.githubusercontent.com") {
      return { ...empty, error: "Enter a github.com or raw.githubusercontent.com URL." };
    }
    const segs = u.pathname.split("/").filter(Boolean);
    if (segs.length < 2) return { ...empty, error: "URL must include at least owner and repository name." };
    const owner = segs[0];
    const repo = segs[1].replace(/\.git$/, "");
    let kind = "repository";
    let ref = "main";
    let path = "";

    if (u.hostname === "raw.githubusercontent.com") {
      kind = "raw";
      ref = segs[2] || "main";
      path = segs.slice(3).join("/");
    } else if (segs[2] === "blob" || segs[2] === "tree") {
      kind = segs[2];
      ref = segs[3] || "main";
      path = segs.slice(4).join("/");
    } else if (segs[2] === "issues" || segs[2] === "pull" || segs[2] === "commit") {
      kind = segs[2];
      ref = segs[3] || "";
    }

    return {
      owner,
      repo,
      kind,
      ref,
      path,
      httpsClone: `https://github.com/${owner}/${repo}.git`,
      sshClone: `git@github.com:${owner}/${repo}.git`,
      rawUrl: path ? `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${path}` : `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/README.md`,
      zipUrl: `https://github.com/${owner}/${repo}/archive/refs/heads/${ref || "main"}.zip`,
    };
  } catch {
    return { ...empty, error: "Invalid URL format." };
  }
}

// ============================================================================
// 5. Git Helpers, SemVer Calculator & User-Agent Parser
// ============================================================================

export function buildConventionalCommit(opts: {
  type: string;
  scope?: string;
  breaking?: boolean;
  subject: string;
  body?: string;
  footer?: string;
}): string {
  const scope = opts.scope?.trim() ? `(${opts.scope.trim()})` : "";
  const bang = opts.breaking ? "!" : "";
  const header = `${opts.type}${scope}${bang}: ${opts.subject.trim() || "describe your change"}`;
  const sections = [header];
  if (opts.body?.trim()) sections.push(opts.body.trim());
  const footers: string[] = [];
  if (opts.breaking) footers.push("BREAKING CHANGE: describe migration impact");
  if (opts.footer?.trim()) footers.push(opts.footer.trim());
  if (footers.length) sections.push(footers.join("\n"));
  return sections.join("\n\n");
}

export function generateGitBranchName(opts: {
  prefix: string;
  ticket?: string;
  description: string;
  maxLength?: number;
}): string {
  const slug = opts.description
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const ticket = opts.ticket?.trim().replace(/[^A-Za-z0-9_-]+/g, "");
  const body = [ticket, slug].filter(Boolean).join("-") || "new-task";
  const prefix = opts.prefix.trim().replace(/\/+$/, "");
  const full = prefix ? `${prefix}/${body}` : body;
  const max = Math.max(16, opts.maxLength ?? 60);
  return full.slice(0, max).replace(/-+$/, "");
}

export interface ParsedSemver {
  major: number;
  minor: number;
  patch: number;
  prerelease: string;
  build: string;
}

export function parseSemverStrict(v: string): ParsedSemver | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/.exec(v.trim());
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), prerelease: m[4] ?? "", build: m[5] ?? "" };
}

export function compareSemver(aStr: string, bStr: string): number | null {
  const a = parseSemverStrict(aStr);
  const b = parseSemverStrict(bStr);
  if (!a || !b) return null;
  if (a.major !== b.major) return a.major > b.major ? 1 : -1;
  if (a.minor !== b.minor) return a.minor > b.minor ? 1 : -1;
  if (a.patch !== b.patch) return a.patch > b.patch ? 1 : -1;
  if (a.prerelease === b.prerelease) return 0;
  if (!a.prerelease) return 1;
  if (!b.prerelease) return -1;
  return a.prerelease > b.prerelease ? 1 : -1;
}

export function bumpSemver(vStr: string, release: "major" | "minor" | "patch" | "prerelease"): string | null {
  const v = parseSemverStrict(vStr);
  if (!v) return null;
  if (release === "major") return `${v.major + 1}.0.0`;
  if (release === "minor") return `${v.major}.${v.minor + 1}.0`;
  if (release === "patch") return `${v.major}.${v.minor}.${v.patch + 1}`;
  return v.prerelease ? `${v.major}.${v.minor}.${v.patch}-rc.2` : `${v.major}.${v.minor}.${v.patch + 1}-alpha.0`;
}

export function satisfiesSemverRange(version: string, range: string): { valid: boolean; matches: boolean; error?: string } {
  const v = parseSemverStrict(version);
  if (!v) return { valid: false, matches: false, error: "Invalid SemVer version." };
  const branches = range.split("||").map((s) => s.trim()).filter(Boolean);
  if (!branches.length) return { valid: false, matches: false, error: "Enter a SemVer range (e.g. ^1.2.0 or >=1.0.0 <2.0.0)." };

  const evalAtom = (atom: string): boolean => {
    if (atom === "*" || atom === "x" || atom === "X") return true;
    if (atom.startsWith("^")) {
      const base = parseSemverStrict(atom.slice(1));
      if (!base) throw new Error(`Invalid caret range '${atom}'.`);
      const lowerOk = (compareSemver(version, atom.slice(1)) ?? -1) >= 0;
      const upper =
        base.major > 0
          ? `${base.major + 1}.0.0`
          : base.minor > 0
            ? `0.${base.minor + 1}.0`
            : `0.0.${base.patch + 1}`;
      return lowerOk && (compareSemver(version, upper) ?? 1) < 0;
    }
    if (atom.startsWith("~")) {
      const base = parseSemverStrict(atom.slice(1));
      if (!base) throw new Error(`Invalid tilde range '${atom}'.`);
      const lowerOk = (compareSemver(version, atom.slice(1)) ?? -1) >= 0;
      const upper = `${base.major}.${base.minor + 1}.0`;
      return lowerOk && (compareSemver(version, upper) ?? 1) < 0;
    }
    const cmp = /^(>=|<=|>|<|=)?\s*(.+)$/.exec(atom);
    if (!cmp) throw new Error(`Invalid comparator '${atom}'.`);
    const op = cmp[1] || "=";
    const target = cmp[2];
    const diff = compareSemver(version, target);
    if (diff === null) throw new Error(`Invalid target version '${target}'.`);
    if (op === ">=") return diff >= 0;
    if (op === "<=") return diff <= 0;
    if (op === ">") return diff > 0;
    if (op === "<") return diff < 0;
    return diff === 0;
  };

  try {
    const matches = branches.some((branch) => branch.split(/\s+/).every(evalAtom));
    return { valid: true, matches };
  } catch (e) {
    return { valid: false, matches: false, error: e instanceof Error ? e.message : "Invalid SemVer range." };
  }
}

export function parseUserAgent(ua: string): {
  browser: string;
  browserVersion: string;
  engine: string;
  os: string;
  deviceType: string;
  isBot: boolean;
} {
  const s = ua.trim();
  const isBot = /bot|crawl|spider|slurp|lighthouse|curl|wget|python-requests/i.test(s);

  let browser = "Unknown";
  let browserVersion = "";
  const matchers: Array<[string, RegExp]> = [
    ["Edge", /Edg(?:e|A|iOS)?\/([\d.]+)/],
    ["Opera", /(?:OPR|Opera)\/([\d.]+)/],
    ["Firefox", /Firefox\/([\d.]+)/],
    ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/],
    ["Safari", /Version\/([\d.]+).*Safari/],
    ["cURL", /curl\/([\d.]+)/],
  ];
  for (const [name, rx] of matchers) {
    const m = rx.exec(s);
    if (m) {
      browser = name;
      browserVersion = m[1];
      break;
    }
  }

  let engine = "Unknown";
  if (/AppleWebKit/i.test(s) && /Chrome|Edg|OPR/i.test(s)) engine = "Blink";
  else if (/AppleWebKit/i.test(s)) engine = "WebKit";
  else if (/Gecko\/\d+/i.test(s)) engine = "Gecko";

  let os = "Unknown";
  if (/Windows NT 10\.0/i.test(s)) os = "Windows 10/11";
  else if (/Windows NT/i.test(s)) os = "Windows";
  else if (/iPhone|iPad|iPod/i.test(s)) os = "iOS / iPadOS";
  else if (/Android ([\d.]+)/i.test(s)) os = `Android ${/Android ([\d.]+)/i.exec(s)?.[1] ?? ""}`;
  else if (/Mac OS X ([\d_]+)/i.test(s)) os = `macOS ${(/Mac OS X ([\d_]+)/i.exec(s)?.[1] ?? "").replace(/_/g, ".")}`;
  else if (/Linux/i.test(s)) os = "Linux";

  let deviceType = "Desktop";
  if (isBot) deviceType = "Bot / CLI";
  else if (/iPad|Tablet/i.test(s)) deviceType = "Tablet";
  else if (/Mobile|iPhone|Android.*Mobile/i.test(s)) deviceType = "Mobile";

  return { browser, browserVersion, engine, os, deviceType, isBot };
}

// ============================================================================
// 6. Curated Reference Tables (MIME Types, HTTP Headers, Git Commands, Gitignore)
// ============================================================================

export const MIME_TYPES_DB = [
  { ext: ".json", mime: "application/json", category: "Data", desc: "JSON structured data" },
  { ext: ".yaml", mime: "application/yaml", category: "Data", desc: "YAML configuration" },
  { ext: ".xml", mime: "application/xml", category: "Data", desc: "XML document" },
  { ext: ".csv", mime: "text/csv", category: "Data", desc: "Comma-separated values" },
  { ext: ".html", mime: "text/html", category: "Web", desc: "HTML web page" },
  { ext: ".css", mime: "text/css", category: "Web", desc: "Cascading Style Sheet" },
  { ext: ".js", mime: "text/javascript", category: "Web", desc: "JavaScript module/script" },
  { ext: ".ts", mime: "application/typescript", category: "Web", desc: "TypeScript source" },
  { ext: ".wasm", mime: "application/wasm", category: "Web", desc: "WebAssembly binary" },
  { ext: ".svg", mime: "image/svg+xml", category: "Image", desc: "Scalable Vector Graphics" },
  { ext: ".png", mime: "image/png", category: "Image", desc: "Portable Network Graphics" },
  { ext: ".jpg", mime: "image/jpeg", category: "Image", desc: "JPEG photographic image" },
  { ext: ".webp", mime: "image/webp", category: "Image", desc: "WebP image" },
  { ext: ".avif", mime: "image/avif", category: "Image", desc: "AV1 Image File Format" },
  { ext: ".gif", mime: "image/gif", category: "Image", desc: "Graphics Interchange Format" },
  { ext: ".ico", mime: "image/vnd.microsoft.icon", category: "Image", desc: "Windows/Browser favicon" },
  { ext: ".pdf", mime: "application/pdf", category: "Document", desc: "Portable Document Format" },
  { ext: ".docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", category: "Document", desc: "Word OpenXML document" },
  { ext: ".xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", category: "Document", desc: "Excel OpenXML workbook" },
  { ext: ".pptx", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", category: "Document", desc: "PowerPoint presentation" },
  { ext: ".md", mime: "text/markdown", category: "Text", desc: "Markdown document" },
  { ext: ".txt", mime: "text/plain", category: "Text", desc: "Plain text" },
  { ext: ".zip", mime: "application/zip", category: "Archive", desc: "ZIP compressed archive" },
  { ext: ".gz", mime: "application/gzip", category: "Archive", desc: "GZIP compressed stream" },
  { ext: ".tar", mime: "application/x-tar", category: "Archive", desc: "TAR archive" },
  { ext: ".mp3", mime: "audio/mpeg", category: "Audio", desc: "MP3 audio" },
  { ext: ".wav", mime: "audio/wav", category: "Audio", desc: "Waveform audio" },
  { ext: ".ogg", mime: "audio/ogg", category: "Audio", desc: "Ogg Vorbis/Opus audio" },
  { ext: ".mp4", mime: "video/mp4", category: "Video", desc: "MPEG-4 video" },
  { ext: ".webm", mime: "video/webm", category: "Video", desc: "WebM video" },
  { ext: ".woff2", mime: "font/woff2", category: "Font", desc: "WOFF2 web font" },
  { ext: ".ttf", mime: "font/ttf", category: "Font", desc: "TrueType font" },
  { ext: ".bin", mime: "application/octet-stream", category: "Binary", desc: "Arbitrary binary stream" },
];

export const HTTP_HEADERS_DB = [
  { name: "Authorization", kind: "Request", desc: "Carries credentials (Bearer JWT, Basic, API token) to authenticate a request.", example: "Authorization: Bearer <token>" },
  { name: "Content-Type", kind: "Both", desc: "Indicates the media type of the request or response body.", example: "Content-Type: application/json; charset=utf-8" },
  { name: "Accept", kind: "Request", desc: "Advertises which response MIME types the client understands.", example: "Accept: application/json" },
  { name: "Cache-Control", kind: "Both", desc: "Controls browser and CDN caching policies (max-age, no-store, immutable).", example: "Cache-Control: public, max-age=31536000, immutable" },
  { name: "ETag", kind: "Response", desc: "Version identifier for a resource enabling conditional GET (If-None-Match).", example: 'ETag: "33a64df551425fcc55e4d42a148795d9"' },
  { name: "Content-Security-Policy", kind: "Response", desc: "Restricts script, style, frame, and fetch origins to prevent XSS.", example: "Content-Security-Policy: default-src 'self'" },
  { name: "Strict-Transport-Security", kind: "Response", desc: "Forces browsers to connect exclusively over HTTPS (HSTS).", example: "Strict-Transport-Security: max-age=63072000; includeSubDomains" },
  { name: "Access-Control-Allow-Origin", kind: "Response", desc: "Specifies which browser origins may read the response via CORS.", example: "Access-Control-Allow-Origin: https://app.example.com" },
  { name: "Set-Cookie", kind: "Response", desc: "Sends a cookie from server to browser with HttpOnly, Secure, and SameSite flags.", example: "Set-Cookie: sid=abc; HttpOnly; Secure; SameSite=Lax" },
  { name: "X-Content-Type-Options", kind: "Response", desc: "Prevents MIME-type sniffing attacks when set to nosniff.", example: "X-Content-Type-Options: nosniff" },
  { name: "X-Frame-Options", kind: "Response", desc: "Protects against clickjacking by blocking iframe embedding.", example: "X-Frame-Options: DENY" },
  { name: "Retry-After", kind: "Response", desc: "Tells clients how long to wait before retrying a 429 or 503 response.", example: "Retry-After: 120" },
  { name: "Location", kind: "Response", desc: "Target URL for 3xx redirects or newly created 201 resources.", example: "Location: /api/v1/items/42" },
  { name: "User-Agent", kind: "Request", desc: "Identifies the client application, operating system, and rendering engine.", example: "User-Agent: Mozilla/5.0 ..." },
  { name: "Content-Encoding", kind: "Both", desc: "Compression algorithms applied to the payload (br, gzip, zstd).", example: "Content-Encoding: br" },
  { name: "Vary", kind: "Response", desc: "Lists request headers that caches must key on alongside the URL.", example: "Vary: Accept-Encoding, Origin" },
];

export const GIT_COMMANDS_DB = [
  { group: "Undo & Fix", title: "Undo last commit (keep changes staged)", cmd: "git reset --soft HEAD~1", note: "Safe on unpushed local commits." },
  { group: "Undo & Fix", title: "Amend last commit message or files", cmd: "git commit --amend", note: "Rewrites HEAD; avoid after pushing to shared branches." },
  { group: "Undo & Fix", title: "Safely revert a pushed commit", cmd: "git revert <commit-sha>", note: "Creates a new inverse commit without rewriting history." },
  { group: "Undo & Fix", title: "Discard unstaged edits to a file", cmd: "git restore path/to/file", note: "Restores file from index." },
  { group: "Undo & Fix", title: "Recover lost commit via reflog", cmd: "git reflog && git checkout -b rescue <sha>", note: "Reflog retains HEAD moves for ~90 days." },
  { group: "Branching", title: "Create and switch to a new branch", cmd: "git switch -c feat/my-feature", note: "Modern replacement for checkout -b." },
  { group: "Branching", title: "Interactive rebase last 3 commits", cmd: "git rebase -i HEAD~3", note: "Squash, reword, or reorder local commits." },
  { group: "Branching", title: "Delete merged local & remote branch", cmd: "git branch -d feat/old && git push origin --delete feat/old", note: "Safe delete refuses unmerged branches." },
  { group: "Stashing", title: "Stash with a descriptive message (including untracked)", cmd: 'git stash push -u -m "wip: auth check"', note: "List with git stash list; restore with git stash pop." },
  { group: "Inspect", title: "Compact branch graph log", cmd: "git log --oneline --graph --decorate -n 20", note: "Quick visual overview of recent history." },
  { group: "Inspect", title: "Find which commit introduced a bug", cmd: "git bisect start && git bisect bad && git bisect good <tag>", note: "Binary-searches commit history automatically." },
  { group: "Sync", title: "Pull with rebase & prune stale remote branches", cmd: "git pull --rebase --prune", note: "Keeps history linear and cleans deleted refs." },
];

export const GITIGNORE_TEMPLATES: Record<string, string> = {
  Node: "node_modules/\nnpm-debug.log*\nyarn-error.log*\npnpm-debug.log*\n.env\n.env.local\ndist/\ncoverage/",
  "Next.js": ".next/\nout/\nnext-env.d.ts\n.vercel/",
  Python: "__pycache__/\n*.py[cod]\n.venv/\nvenv/\n.pytest_cache/\n.mypy_cache/\ndist/\n*.egg-info/",
  Go: "bin/\n*.exe\n*.test\n*.out\nvendor/",
  Rust: "/target/\n**/*.rs.bk\nCargo.lock",
  Java: "target/\n*.class\n*.jar\n*.war\n.gradle/\nbuild/",
  macOS: ".DS_Store\n.AppleDouble\n.LSOverride\n._*",
  Windows: "Thumbs.db\nehthumbs.db\nDesktop.ini\n$RECYCLE.BIN/",
  VSCode: ".vscode/*\n!.vscode/extensions.json\n!.vscode/settings.json",
  JetBrains: ".idea/\n*.iml\n*.iws",
};
