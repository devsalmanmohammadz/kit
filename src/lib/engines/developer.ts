// Pure browser-local developer & security processing engines

export interface ToolResult {
  output: string;
  meta?: Record<string, string | number>;
  error?: string;
}

// --- JSON Engines ---

export function formatJson(input: string, indent = 2): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter JSON to format." };
  try {
    const parsed = JSON.parse(input);
    const formatted = JSON.stringify(parsed, null, indent);
    const keys = typeof parsed === "object" && parsed !== null ? Object.keys(parsed).length : 0;
    return {
      output: formatted,
      meta: {
        Type: Array.isArray(parsed) ? `Array (${parsed.length} items)` : typeof parsed === "object" && parsed !== null ? `Object (${keys} keys)` : typeof parsed,
        Size: `${new TextEncoder().encode(formatted).length} bytes`,
      },
    };
  } catch (err) {
    return { output: "", error: err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON." };
  }
}

export function minifyJson(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter JSON to minify." };
  try {
    const parsed = JSON.parse(input);
    const minified = JSON.stringify(parsed);
    const origBytes = new TextEncoder().encode(input).length;
    const minBytes = new TextEncoder().encode(minified).length;
    const saved = origBytes > 0 ? Math.max(0, Math.round(((origBytes - minBytes) / origBytes) * 100)) : 0;
    return {
      output: minified,
      meta: { Original: `${origBytes} B`, Minified: `${minBytes} B`, Saved: `${saved}%` },
    };
  } catch (err) {
    return { output: "", error: err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON." };
  }
}

export function validateJson(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter JSON to validate." };
  try {
    const parsed = JSON.parse(input);
    const kind = Array.isArray(parsed) ? "Array" : parsed === null ? "null" : typeof parsed;
    return {
      output: `Valid JSON (${kind}).\n\n${JSON.stringify(parsed, null, 2)}`,
      meta: { Status: "Valid", RootType: kind },
    };
  } catch (err) {
    return { output: "", error: err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON." };
  }
}

function deepSortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(deepSortKeys);
  if (value !== null && typeof value === "object") {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort((a, b) => a.localeCompare(b))) {
      sorted[key] = deepSortKeys((value as Record<string, unknown>)[key]);
    }
    return sorted;
  }
  return value;
}

export function sortJsonKeys(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter JSON to sort keys." };
  try {
    const parsed = JSON.parse(input);
    return { output: JSON.stringify(deepSortKeys(parsed), null, 2) };
  } catch (err) {
    return { output: "", error: err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON." };
  }
}

export function flattenJson(input: string, separator = "."): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter JSON object to flatten." };
  try {
    const parsed = JSON.parse(input);
    const out: Record<string, unknown> = {};
    const walk = (obj: unknown, prefix: string) => {
      if (obj !== null && typeof obj === "object" && !Array.isArray(obj)) {
        const entries = Object.entries(obj as Record<string, unknown>);
        if (!entries.length && prefix) out[prefix] = {};
        for (const [k, v] of entries) {
          walk(v, prefix ? `${prefix}${separator}${k}` : k);
        }
      } else if (Array.isArray(obj)) {
        if (!obj.length && prefix) out[prefix] = [];
        obj.forEach((item, idx) => walk(item, prefix ? `${prefix}[${idx}]` : `[${idx}]`));
      } else {
        out[prefix || "value"] = obj;
      }
    };
    walk(parsed, "");
    return { output: JSON.stringify(out, null, 2), meta: { Keys: Object.keys(out).length } };
  } catch (err) {
    return { output: "", error: err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON." };
  }
}

export function unflattenJson(input: string, separator = "."): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter a flat JSON object to unflatten." };
  try {
    const parsed = JSON.parse(input);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { output: "", error: "Input must be a flat JSON object." };
    }
    const result: Record<string, unknown> = {};
    for (const [flatKey, val] of Object.entries(parsed as Record<string, unknown>)) {
      const parts = flatKey.split(separator).filter(Boolean);
      let cursor: Record<string, unknown> = result;
      parts.forEach((part, idx) => {
        if (idx === parts.length - 1) {
          cursor[part] = val;
        } else {
          if (typeof cursor[part] !== "object" || cursor[part] === null) {
            cursor[part] = {};
          }
          cursor = cursor[part] as Record<string, unknown>;
        }
      });
    }
    return { output: JSON.stringify(result, null, 2) };
  } catch (err) {
    return { output: "", error: err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON." };
  }
}

export function escapeJsonString(input: string): ToolResult {
  return { output: JSON.stringify(input) };
}

export function unescapeJsonString(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter an escaped JSON string." };
  try {
    const trimmed = input.trim();
    const wrapped = trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed : `"${trimmed}"`;
    const parsed = JSON.parse(wrapped);
    if (typeof parsed !== "string") return { output: "", error: "Input did not resolve to a string." };
    return { output: parsed };
  } catch (err) {
    return { output: "", error: err instanceof Error ? `Cannot unescape string: ${err.message}` : "Invalid escaped string." };
  }
}

export function jsonToTypeScript(input: string, rootName = "RootObject"): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter JSON to generate TypeScript interfaces." };
  try {
    const parsed = JSON.parse(input);
    const interfaces: string[] = [];
    const capitalize = (s: string) => s.replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase()).replace(/^[a-z]/, (c) => c.toUpperCase()) || "Item";

    const infer = (val: unknown, name: string): string => {
      if (val === null) return "null";
      if (Array.isArray(val)) {
        if (val.length === 0) return "unknown[]";
        const types = [...new Set(val.map((item) => infer(item, `${name}Item`)))];
        return types.length === 1 ? `${types[0]}[]` : `(${types.join(" | ")})[]`;
      }
      if (typeof val === "object") {
        const ifaceName = capitalize(name);
        const lines = Object.entries(val as Record<string, unknown>).map(([k, v]) => {
          const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k);
          return `  ${safeKey}: ${infer(v, k)};`;
        });
        interfaces.push(`export interface ${ifaceName} {\n${lines.join("\n")}\n}`);
        return ifaceName;
      }
      return typeof val;
    };

    const rootType = infer(parsed, rootName);
    if (!interfaces.length) {
      return { output: `export type ${rootName} = ${rootType};` };
    }
    return { output: interfaces.reverse().join("\n\n") };
  } catch (err) {
    return { output: "", error: err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON." };
  }
}

// --- Encoding & Decoding Engines ---

export function encodeBase64(input: string): ToolResult {
  try {
    const bytes = new TextEncoder().encode(input);
    let binary = "";
    bytes.forEach((b) => { binary += String.fromCharCode(b); });
    return { output: btoa(binary), meta: { InputBytes: bytes.length } };
  } catch {
    return { output: "", error: "Failed to encode Base64." };
  }
}

export function decodeBase64(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter a Base64 string to decode." };
  try {
    const cleaned = input.trim().replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    const padded = cleaned.padEnd(Math.ceil(cleaned.length / 4) * 4, "=");
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const decoded = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    return { output: decoded, meta: { OutputBytes: bytes.length } };
  } catch {
    return { output: "", error: "Invalid Base64 input. Ensure characters are valid Base64." };
  }
}

export function encodeUrl(input: string): ToolResult {
  return { output: encodeURIComponent(input) };
}

export function decodeUrl(input: string): ToolResult {
  try {
    return { output: decodeURIComponent(input) };
  } catch {
    return { output: "", error: "Invalid percent-encoded URL string." };
  }
}

export function parseUrl(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter a URL to inspect (e.g. https://example.com/path?a=1#top)." };
  try {
    const u = new URL(input.trim());
    const params: Record<string, string | string[]> = {};
    u.searchParams.forEach((v, k) => {
      if (k in params) {
        const cur = params[k];
        params[k] = Array.isArray(cur) ? [...cur, v] : [cur, v];
      } else {
        params[k] = v;
      }
    });
    return {
      output: JSON.stringify({
        href: u.href,
        protocol: u.protocol,
        origin: u.origin,
        hostname: u.hostname,
        port: u.port || "(default)",
        pathname: u.pathname,
        search: u.search,
        hash: u.hash,
        queryParams: params,
      }, null, 2),
      meta: { Host: u.hostname, Params: [...u.searchParams.keys()].length },
    };
  } catch {
    return { output: "", error: "Invalid URL. Include the protocol (e.g. https://)." };
  }
}

const TRACKING_PARAMS = new Set([
  "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id",
  "fbclid", "gclid", "dclid", "msclkid", "mc_cid", "mc_eid", "ref", "igsh", "si",
]);

export function cleanUrl(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter a URL with tracking parameters." };
  try {
    const u = new URL(input.trim());
    let removed = 0;
    for (const key of [...u.searchParams.keys()]) {
      if (TRACKING_PARAMS.has(key.toLowerCase()) || key.toLowerCase().startsWith("utm_")) {
        u.searchParams.delete(key);
        removed++;
      }
    }
    return { output: u.toString(), meta: { RemovedParams: removed } };
  } catch {
    return { output: "", error: "Invalid URL. Include https:// or http://." };
  }
}

const HTML_ENCODE_MAP: Record<string, string> = {
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
};

export function encodeHtmlEntities(input: string): ToolResult {
  return { output: input.replace(/[&<>"']/g, (ch) => HTML_ENCODE_MAP[ch] || ch) };
}

export function decodeHtmlEntities(input: string): ToolResult {
  const named: Record<string, string> = {
    "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'", "&nbsp;": " ", "&copy;": "©", "&reg;": "®", "&mdash;": "—", "&ndash;": "–",
  };
  const decoded = input
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&[a-z]+;/gi, (entity) => named[entity.toLowerCase()] ?? entity);
  return { output: decoded };
}

export function encodeHex(input: string): ToolResult {
  const bytes = new TextEncoder().encode(input);
  return { output: Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(" ") };
}

export function decodeHex(input: string): ToolResult {
  const cleaned = input.replace(/[^0-9a-f]/gi, "");
  if (!cleaned || cleaned.length % 2 !== 0) {
    return { output: "", error: "Enter valid hexadecimal pairs (e.g. 48 65 6c 6c 6f)." };
  }
  const bytes = new Uint8Array(cleaned.length / 2);
  for (let i = 0; i < cleaned.length; i += 2) {
    bytes[i / 2] = parseInt(cleaned.slice(i, i + 2), 16);
  }
  return { output: new TextDecoder().decode(bytes) };
}

export function textToBinary(input: string): ToolResult {
  const bytes = new TextEncoder().encode(input);
  return { output: Array.from(bytes, (b) => b.toString(2).padStart(8, "0")).join(" ") };
}

export function binaryToText(input: string): ToolResult {
  const chunks = input.trim().split(/\s+/).filter(Boolean);
  if (!chunks.length || chunks.some((c) => !/^[01]{1,8}$/.test(c))) {
    return { output: "", error: "Enter space-separated binary bytes (e.g. 01001000 01101001)." };
  }
  const bytes = Uint8Array.from(chunks, (c) => parseInt(c, 2));
  return { output: new TextDecoder().decode(bytes) };
}

export function rot13(input: string): ToolResult {
  return {
    output: input.replace(/[a-zA-Z]/g, (c) => {
      const base = c <= "Z" ? 65 : 97;
      return String.fromCharCode(((c.charCodeAt(0) - base + 13) % 26) + base);
    }),
  };
}

const MORSE_TABLE: Record<string, string> = {
  A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.", G: "--.", H: "....",
  I: "..", J: ".---", K: "-.-", L: ".-..", M: "--", N: "-.", O: "---", P: ".--.",
  Q: "--.-", R: ".-.", S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-",
  Y: "-.--", Z: "--..", "0": "-----", "1": ".----", "2": "..---", "3": "...--",
  "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
  " ": "/",
};
const MORSE_REVERSE = Object.fromEntries(Object.entries(MORSE_TABLE).map(([k, v]) => [v, k]));

export function convertMorse(input: string, mode: "encode" | "decode"): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter text or Morse code." };
  if (mode === "encode") {
    return {
      output: [...input.toUpperCase()].map((ch) => MORSE_TABLE[ch] ?? "").filter(Boolean).join(" "),
    };
  }
  return {
    output: input.trim().split(/\s+/).map((code) => MORSE_REVERSE[code] ?? "?").join("").replace(/\//g, " "),
  };
}

// --- JWT Decoder ---

export interface DecodedJwt {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signature: string;
  isExpired: boolean | null;
  expiresAt?: string;
  issuedAt?: string;
}

export function decodeJwt(token: string): { data?: DecodedJwt; error?: string } {
  const trimmed = token.trim();
  if (!trimmed) return { error: "Paste a JWT token (header.payload.signature)." };
  const parts = trimmed.split(".");
  if (parts.length < 2 || parts.length > 3) {
    return { error: "A valid JWT must have 3 dot-separated parts (header.payload.signature)." };
  }
  try {
    const parsePart = (part: string) => {
      const b64 = part.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(part.length / 4) * 4, "=");
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      return JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>;
    };
    const header = parsePart(parts[0]);
    const payload = parsePart(parts[1]);
    const exp = typeof payload.exp === "number" ? payload.exp : null;
    const iat = typeof payload.iat === "number" ? payload.iat : null;
    return {
      data: {
        header,
        payload,
        signature: parts[2] || "",
        isExpired: exp !== null ? Date.now() >= exp * 1000 : null,
        expiresAt: exp !== null ? new Date(exp * 1000).toISOString() : undefined,
        issuedAt: iat !== null ? new Date(iat * 1000).toISOString() : undefined,
      },
    };
  } catch {
    return { error: "Could not decode JWT header or payload. Verify the token is valid Base64URL JSON." };
  }
}

// --- Regex Tester ---

export interface RegexMatchItem {
  match: string;
  index: number;
  groups: string[];
}

export function testRegex(pattern: string, flags: string, text: string): { matches: RegexMatchItem[]; error?: string } {
  if (!pattern) return { matches: [] };
  try {
    const cleanFlags = [...new Set(flags.replace(/[^gimsuyd]/g, "").split(""))].join("");
    const effectiveFlags = cleanFlags.includes("g") ? cleanFlags : `${cleanFlags}g`;
    const regex = new RegExp(pattern, effectiveFlags);
    const matches: RegexMatchItem[] = [];
    let guard = 0;
    for (const m of text.matchAll(regex)) {
      matches.push({ match: m[0], index: m.index ?? 0, groups: m.slice(1).map((g) => g ?? "") });
      if (++guard >= 500) break;
    }
    return { matches };
  } catch (err) {
    return { matches: [], error: err instanceof Error ? err.message : "Invalid regular expression." };
  }
}

export function escapeRegex(input: string): ToolResult {
  return { output: input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") };
}

// --- Diff Checker (Real LCS Line Diff) ---

export type DiffLine = { type: "same" | "add" | "remove"; text: string; leftLine?: number; rightLine?: number };

export function computeLineDiff(leftText: string, rightText: string): { lines: DiffLine[]; added: number; removed: number; unchanged: number } {
  const a = leftText ? leftText.split(/\r?\n/) : [];
  const b = rightText ? rightText.split(/\r?\n/) : [];
  const m = a.length;
  const n = b.length;

  // LCS dynamic programming table (capped cleanly for very large inputs)
  if (m * n > 250000) {
    const lines: DiffLine[] = [];
    let added = 0, removed = 0, unchanged = 0;
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i++) {
      if (i < m && i < n && a[i] === b[i]) {
        lines.push({ type: "same", text: a[i], leftLine: i + 1, rightLine: i + 1 });
        unchanged++;
      } else {
        if (i < m) { lines.push({ type: "remove", text: a[i], leftLine: i + 1 }); removed++; }
        if (i < n) { lines.push({ type: "add", text: b[i], rightLine: i + 1 }); added++; }
      }
    }
    return { lines, added, removed, unchanged };
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const lines: DiffLine[] = [];
  let i = 0, j = 0, added = 0, removed = 0, unchanged = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: "same", text: a[i], leftLine: i + 1, rightLine: j + 1 });
      i++; j++; unchanged++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: "remove", text: a[i], leftLine: i + 1 });
      i++; removed++;
    } else {
      lines.push({ type: "add", text: b[j], rightLine: j + 1 });
      j++; added++;
    }
  }
  while (i < m) { lines.push({ type: "remove", text: a[i], leftLine: i + 1 }); i++; removed++; }
  while (j < n) { lines.push({ type: "add", text: b[j], rightLine: j + 1 }); j++; added++; }
  return { lines, added, removed, unchanged };
}

// --- Timestamp Converter ---

export function convertTimestamp(input: string): ToolResult {
  const raw = input.trim();
  const date = !raw
    ? new Date()
    : /^-?\d+(\.\d+)?$/.test(raw)
      ? new Date(Math.abs(Number(raw)) >= 1e12 ? Number(raw) : Number(raw) * 1000)
      : new Date(raw);

  if (Number.isNaN(date.getTime())) {
    return { output: "", error: "Enter a Unix timestamp (seconds or milliseconds) or an ISO 8601 date string." };
  }

  const seconds = Math.floor(date.getTime() / 1000);
  const ms = date.getTime();
  return {
    output: [
      `Unix (seconds):      ${seconds}`,
      `Unix (milliseconds): ${ms}`,
      `ISO 8601 (UTC):      ${date.toISOString()}`,
      `UTC String:          ${date.toUTCString()}`,
      `Local String:        ${date.toString()}`,
    ].join("\n"),
    meta: { Seconds: seconds, Milliseconds: ms },
  };
}

// --- Color & WCAG Contrast Engines ---

export interface ColorBreakdown {
  hex: string;
  rgb: { r: number; g: number; b: number };
  hsl: { h: number; s: number; l: number };
  cmyk: { c: number; m: number; y: number; k: number };
  cssRgb: string;
  cssHsl: string;
  cssCmyk: string;
}

export function parseColor(input: string): { color?: ColorBreakdown; error?: string } {
  const s = input.trim();
  let r = 0, g = 0, b = 0;

  const hex3 = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
  const hex6 = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s);
  const rgbMatch = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/i.exec(s);

  if (hex6) {
    r = parseInt(hex6[1], 16);
    g = parseInt(hex6[2], 16);
    b = parseInt(hex6[3], 16);
  } else if (hex3) {
    r = parseInt(hex3[1] + hex3[1], 16);
    g = parseInt(hex3[2] + hex3[2], 16);
    b = parseInt(hex3[3] + hex3[3], 16);
  } else if (rgbMatch) {
    r = Math.min(255, Number(rgbMatch[1]));
    g = Math.min(255, Number(rgbMatch[2]));
    b = Math.min(255, Number(rgbMatch[3]));
  } else {
    return { error: "Enter a valid HEX (#2563EB) or RGB (rgb(37, 99, 235)) color." };
  }

  const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;

  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  const l = (max + min) / 2;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h = Math.round(h * 60);
    if (h < 0) h += 360;
  }

  const k = 1 - Math.max(rn, gn, bn);
  const c = k === 1 ? 0 : Math.round(((1 - rn - k) / (1 - k)) * 100);
  const m = k === 1 ? 0 : Math.round(((1 - gn - k) / (1 - k)) * 100);
  const y = k === 1 ? 0 : Math.round(((1 - bn - k) / (1 - k)) * 100);
  const kPct = Math.round(k * 100);

  const hsl = { h, s: Math.round(sat * 100), l: Math.round(l * 100) };
  return {
    color: {
      hex,
      rgb: { r, g, b },
      hsl,
      cmyk: { c, m, y, k: kPct },
      cssRgb: `rgb(${r}, ${g}, ${b})`,
      cssHsl: `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`,
      cssCmyk: `cmyk(${c}%, ${m}%, ${y}%, ${kPct}%)`,
    },
  };
}

function relativeLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

export function contrastRatio(hexA: string, hexB: string): { ratio?: number; aaNormal?: boolean; aaLarge?: boolean; aaaNormal?: boolean; error?: string } {
  const a = parseColor(hexA);
  const b = parseColor(hexB);
  if (!a.color || !b.color) return { error: "Provide two valid HEX or RGB colors." };
  const l1 = relativeLuminance(a.color.rgb.r, a.color.rgb.g, a.color.rgb.b);
  const l2 = relativeLuminance(b.color.rgb.r, b.color.rgb.g, b.color.rgb.b);
  const ratio = Number(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)).toFixed(2));
  return { ratio, aaNormal: ratio >= 4.5, aaLarge: ratio >= 3, aaaNormal: ratio >= 7 };
}

// --- Generators & Security ---

export interface PasswordOptions {
  length: number;
  upper: boolean;
  lower: boolean;
  numbers: boolean;
  symbols: boolean;
  count?: number;
}

export function generatePasswords(opts: PasswordOptions): { passwords: string[]; entropyBits: number; strength: "Weak" | "Fair" | "Strong" | "Very strong"; error?: string } {
  const length = Math.max(4, Math.min(128, Math.floor(opts.length)));
  const count = Math.max(1, Math.min(50, Math.floor(opts.count ?? 1)));
  let pool = "";
  if (opts.upper) pool += "ABCDEFGHJKLMNPQRSTUVWXYZ";
  if (opts.lower) pool += "abcdefghijkmnopqrstuvwxyz";
  if (opts.numbers) pool += "23456789";
  if (opts.symbols) pool += "!@#$%^&*()-_=+[]{}:;?";
  if (!pool) return { passwords: [], entropyBits: 0, strength: "Weak", error: "Select at least one character set." };

  const passwords: string[] = [];
  for (let i = 0; i < count; i++) {
    const arr = new Uint32Array(length);
    crypto.getRandomValues(arr);
    passwords.push(Array.from(arr, (v) => pool[v % pool.length]).join(""));
  }
  const entropyBits = Math.round(length * Math.log2(pool.length));
  const strength = entropyBits < 40 ? "Weak" : entropyBits < 65 ? "Fair" : entropyBits < 90 ? "Strong" : "Very strong";
  return { passwords, entropyBits, strength };
}

const PASSPHRASE_WORDS = [
  "amber", "anchor", "atlas", "aurora", "badger", "bamboo", "beacon", "birch", "breeze", "canyon",
  "cedar", "cinder", "cobalt", "comet", "copper", "coral", "crane", "crimson", "cypress", "delta",
  "drift", "ember", "falcon", "fern", "fjord", "flint", "forest", "garnet", "glacier", "granite",
  "harbor", "hazel", "horizon", "indigo", "island", "jasper", "juniper", "kayak", "kestrel", "lagoon",
  "lantern", "laurel", "linden", "lynx", "maple", "marble", "meadow", "meteor", "mineral", "monsoon",
  "nebula", "nectar", "nordic", "oak", "obsidian", "ochre", "olive", "onyx", "orbit", "osprey",
  "otter", "pebble", "pelican", "phoenix", "pine", "plume", "prairie", "prism", "quartz", "raven",
  "redwood", "reef", "ridge", "river", "saffron", "sage", "sapphire", "sequoia", "sierra", "silver",
  "slate", "solstice", "spruce", "starling", "summit", "thistle", "timber", "topaz", "tundra", "valley",
  "velvet", "vermilion", "voyager", "walnut", "willow", "zephyr",
];

export function generatePassphrase(wordCount = 5, separator = "-", capitalize = false): string {
  const count = Math.max(3, Math.min(12, Math.floor(wordCount)));
  const arr = new Uint32Array(count);
  crypto.getRandomValues(arr);
  return Array.from(arr, (v) => {
    const w = PASSPHRASE_WORDS[v % PASSPHRASE_WORDS.length];
    return capitalize ? w[0].toUpperCase() + w.slice(1) : w;
  }).join(separator);
}

export function generateNanoIds(count = 10, size = 21): string[] {
  const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz-";
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const bytes = new Uint8Array(size);
    crypto.getRandomValues(bytes);
    out.push(Array.from(bytes, (b) => alphabet[b & 63]).join(""));
  }
  return out;
}

export function generateRandomHex(bytesLength = 32): string {
  const bytes = new Uint8Array(Math.max(4, Math.min(256, bytesLength)));
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function generateRandomBase64(bytesLength = 32): string {
  const bytes = new Uint8Array(Math.max(4, Math.min(256, bytesLength)));
  crypto.getRandomValues(bytes);
  let bin = "";
  bytes.forEach((b) => { bin += String.fromCharCode(b); });
  return btoa(bin);
}

export function generatePin(digits = 6, count = 5): string[] {
  const d = Math.max(4, Math.min(12, digits));
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const arr = new Uint32Array(d);
    crypto.getRandomValues(arr);
    out.push(Array.from(arr, (v) => String(v % 10)).join(""));
  }
  return out;
}

export async function digestText(input: string, algorithm: "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512"): Promise<string> {
  const bytes = await crypto.subtle.digest(algorithm, new TextEncoder().encode(input));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

// --- Code & System Developer Utilities ---

export function convertIdentifierCase(input: string, target: string): ToolResult {
  const words = input
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-./\\]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());

  if (!words.length) return { output: "" };
  const cap = (w: string) => w[0].toUpperCase() + w.slice(1);

  switch (target) {
    case "camel-case": return { output: words[0] + words.slice(1).map(cap).join("") };
    case "pascal-case": return { output: words.map(cap).join("") };
    case "snake-case": return { output: words.join("_") };
    case "kebab-case": return { output: words.join("-") };
    case "constant-case": return { output: words.map((w) => w.toUpperCase()).join("_") };
    case "dot-case": return { output: words.join(".") };
    case "path-case": return { output: words.join("/") };
    case "slug-generator":
      return {
        output: input
          .normalize("NFKD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase()
          .trim()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, ""),
      };
    case "uppercase": return { output: input.toUpperCase() };
    case "lowercase": return { output: input.toLowerCase() };
    case "title-case": return { output: input.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) };
    case "sentence-case":
      return { output: input.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase()) };
    default:
      return { output: input };
  }
}

export function calculateChmod(perms: {
  owner: { r: boolean; w: boolean; x: boolean };
  group: { r: boolean; w: boolean; x: boolean };
  public: { r: boolean; w: boolean; x: boolean };
}) {
  const digit = (p: { r: boolean; w: boolean; x: boolean }) => (p.r ? 4 : 0) + (p.w ? 2 : 0) + (p.x ? 1 : 0);
  const sym = (p: { r: boolean; w: boolean; x: boolean }) => `${p.r ? "r" : "-"}${p.w ? "w" : "-"}${p.x ? "x" : "-"}`;
  const octal = `${digit(perms.owner)}${digit(perms.group)}${digit(perms.public)}`;
  const symbolic = `${sym(perms.owner)}${sym(perms.group)}${sym(perms.public)}`;
  return { octal, symbolic, command: `chmod ${octal} filename` };
}

export function explainCron(expr: string): ToolResult {
  const parts = expr.trim().split(/\s+/);
  if (parts.length !== 5) {
    return { output: "", error: "Enter a standard 5-field cron expression: minute hour day-of-month month day-of-week (e.g. */15 * * * *)." };
  }
  const [min, hour, dom, month, dow] = parts;
  const desc = (val: string, unit: string) => {
    if (val === "*") return `every ${unit}`;
    if (val.startsWith("*/")) return `every ${val.slice(2)} ${unit}s`;
    if (val.includes(",")) return `at ${unit}s ${val}`;
    if (val.includes("-")) return `${unit}s ${val}`;
    return `at ${unit} ${val}`;
  };
  return {
    output: [
      `Expression: ${parts.join(" ")}`,
      `Summary: Runs ${desc(min, "minute")}, ${desc(hour, "hour")}, ${desc(dom, "day of month")}, ${desc(month, "month")}, ${desc(dow, "day of week")}.`,
      "",
      `Minute:       ${min}`,
      `Hour:         ${hour}`,
      `Day of Month: ${dom}`,
      `Month:        ${month}`,
      `Day of Week:  ${dow}`,
    ].join("\n"),
  };
}

export function formatSql(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter SQL to format." };
  const keywords = [
    "SELECT", "FROM", "WHERE", "INNER JOIN", "LEFT JOIN", "RIGHT JOIN", "FULL JOIN", "JOIN",
    "ON", "GROUP BY", "ORDER BY", "HAVING", "LIMIT", "OFFSET", "INSERT INTO", "VALUES",
    "UPDATE", "SET", "DELETE FROM", "AND", "OR", "UNION", "CASE", "WHEN", "THEN", "ELSE", "END",
  ];
  let out = input.replace(/\s+/g, " ").trim();
  for (const kw of keywords) {
    const regex = new RegExp(`\\b${kw.replace(/ /g, "\\s+")}\\b`, "gi");
    const indent = ["AND", "OR", "ON", "WHEN", "THEN", "ELSE"].includes(kw) ? "\n  " : "\n";
    out = out.replace(regex, `${indent}${kw}`);
  }
  return { output: out.trim() };
}

export function minifySql(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter SQL to minify." };
  const out = input
    .replace(/--.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .trim();
  return { output: out };
}

export function formatXml(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter XML to format." };
  const cleaned = input.replace(/>\s*</g, "><").trim();
  const tokens = cleaned.replace(/(>)(<)(\/*)/g, "$1\n$2$3").split("\n");
  let depth = 0;
  const lines = tokens.map((token) => {
    if (/^<\/.+>/.test(token)) depth = Math.max(0, depth - 1);
    const line = `${"  ".repeat(depth)}${token}`;
    if (/^<[^!?/][^>]*>$/.test(token) && !token.endsWith("/>") && !/<\/[^>]+>$/.test(token)) depth++;
    return line;
  });
  return { output: lines.join("\n") };
}

export function minifyCss(input: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter CSS to minify." };
  const out = input
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>+~])\s*/g, "$1")
    .replace(/;}/g, "}")
    .trim();
  return { output: out };
}

export function convertNumberBase(value: string, fromBase: number): ToolResult {
  const cleaned = value.trim();
  if (!cleaned) return { output: "", error: "Enter a number to convert." };
  const parsed = parseInt(cleaned, fromBase);
  if (Number.isNaN(parsed)) return { output: "", error: `Invalid base-${fromBase} number.` };
  return {
    output: [
      `Decimal (10):     ${parsed.toString(10)}`,
      `Binary (2):       ${parsed.toString(2)}`,
      `Octal (8):        ${parsed.toString(8)}`,
      `Hexadecimal (16): ${parsed.toString(16).toUpperCase()}`,
    ].join("\n"),
  };
}

export function parseSemver(input: string): ToolResult {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/.exec(input.trim());
  if (!m) return { output: "", error: "Enter a valid SemVer string (e.g. 2.4.1-beta.1+build.42)." };
  const [, major, minor, patch, pre, build] = m;
  return {
    output: JSON.stringify({
      valid: true,
      major: Number(major),
      minor: Number(minor),
      patch: Number(patch),
      prerelease: pre || null,
      buildMetadata: build || null,
      nextPatch: `${major}.${minor}.${Number(patch) + 1}`,
      nextMinor: `${major}.${Number(minor) + 1}.0`,
      nextMajor: `${Number(major) + 1}.0.0`,
    }, null, 2),
  };
}

export const HTTP_STATUS_CODES: Array<{ code: number; text: string; group: string; desc: string }> = [
  { code: 200, text: "OK", group: "2xx Success", desc: "The request succeeded." },
  { code: 201, text: "Created", group: "2xx Success", desc: "A new resource was created." },
  { code: 204, text: "No Content", group: "2xx Success", desc: "Succeeded with no response body." },
  { code: 301, text: "Moved Permanently", group: "3xx Redirection", desc: "URL has permanently moved." },
  { code: 302, text: "Found", group: "3xx Redirection", desc: "Temporary redirect to another URI." },
  { code: 304, text: "Not Modified", group: "3xx Redirection", desc: "Cached resource is still fresh." },
  { code: 400, text: "Bad Request", group: "4xx Client Error", desc: "Malformed syntax or invalid parameters." },
  { code: 401, text: "Unauthorized", group: "4xx Client Error", desc: "Authentication is required." },
  { code: 403, text: "Forbidden", group: "4xx Client Error", desc: "Authenticated but lacking permission." },
  { code: 404, text: "Not Found", group: "4xx Client Error", desc: "Requested resource does not exist." },
  { code: 405, text: "Method Not Allowed", group: "4xx Client Error", desc: "HTTP verb is not supported for this route." },
  { code: 409, text: "Conflict", group: "4xx Client Error", desc: "Request conflicts with current resource state." },
  { code: 422, text: "Unprocessable Content", group: "4xx Client Error", desc: "Request body failed semantic validation." },
  { code: 429, text: "Too Many Requests", group: "4xx Client Error", desc: "Rate limit exceeded." },
  { code: 500, text: "Internal Server Error", group: "5xx Server Error", desc: "Unexpected server-side error." },
  { code: 502, text: "Bad Gateway", group: "5xx Server Error", desc: "Invalid response from upstream server." },
  { code: 503, text: "Service Unavailable", group: "5xx Server Error", desc: "Server overloaded or in maintenance." },
  { code: 504, text: "Gateway Timeout", group: "5xx Server Error", desc: "Upstream server timed out." },
];
