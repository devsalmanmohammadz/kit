// Pure Browser-Local Web Crypto AES-256-GCM File & Text Encryption + File Utilities Engine.
// Uses PBKDF2-HMAC-SHA256 (250,000 iterations) + AES-256-GCM authenticated encryption.

import { base64ToBytes, bytesToBase64 } from "./dev-crypto";

const MAGIC = new Uint8Array([0x41, 0x4b, 0x45, 0x4e, 0x43, 0x31]); // "AKENC1"
const VERSION = 1;
const SALT_LEN = 16;
const IV_LEN = 12;
const PBKDF2_ITERATIONS = 250_000;

function getSubtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error("Web Crypto API is not available in this browser context.");
  return s;
}

async function deriveAesKey(password: string, salt: Uint8Array, usage: KeyUsage[]): Promise<CryptoKey> {
  const subtle = getSubtle();
  const baseKey = await subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: salt as unknown as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    usage,
  );
}

export async function encryptBytesAesGcm(
  plainBytes: Uint8Array,
  password: string,
  originalFilename = "",
): Promise<Uint8Array> {
  if (!password) throw new Error("Enter a password to encrypt.");
  const salt = new Uint8Array(SALT_LEN);
  const iv = new Uint8Array(IV_LEN);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const nameBytes = new TextEncoder().encode(originalFilename.slice(0, 255));
  const payload = new Uint8Array(2 + nameBytes.length + plainBytes.length);
  new DataView(payload.buffer).setUint16(0, nameBytes.length, false);
  payload.set(nameBytes, 2);
  payload.set(plainBytes, 2 + nameBytes.length);

  const key = await deriveAesKey(password, salt, ["encrypt"]);
  const cipher = new Uint8Array(
    await getSubtle().encrypt(
      { name: "AES-GCM", iv: iv as unknown as BufferSource, additionalData: MAGIC as unknown as BufferSource },
      key,
      payload as unknown as BufferSource,
    ),
  );

  const out = new Uint8Array(MAGIC.length + 1 + SALT_LEN + IV_LEN + cipher.length);
  let off = 0;
  out.set(MAGIC, off); off += MAGIC.length;
  out[off++] = VERSION;
  out.set(salt, off); off += SALT_LEN;
  out.set(iv, off); off += IV_LEN;
  out.set(cipher, off);
  return out;
}

export async function decryptBytesAesGcm(
  encryptedBytes: Uint8Array,
  password: string,
): Promise<{ plainBytes: Uint8Array; originalFilename: string }> {
  if (!password) throw new Error("Enter the password used to encrypt this payload.");
  const minLen = MAGIC.length + 1 + SALT_LEN + IV_LEN + 16;
  if (encryptedBytes.length < minLen) {
    throw new Error("Invalid encrypted file: payload is too short or corrupted.");
  }
  for (let i = 0; i < MAGIC.length; i++) {
    if (encryptedBytes[i] !== MAGIC[i]) {
      throw new Error("Unrecognized format: expected an ALLKIT AES-256-GCM (.enc) payload.");
    }
  }
  const version = encryptedBytes[MAGIC.length];
  if (version !== VERSION) {
    throw new Error(`Unsupported encryption format version (${version}).`);
  }

  let off = MAGIC.length + 1;
  const salt = encryptedBytes.slice(off, off + SALT_LEN); off += SALT_LEN;
  const iv = encryptedBytes.slice(off, off + IV_LEN); off += IV_LEN;
  const cipher = encryptedBytes.slice(off);

  const key = await deriveAesKey(password, salt, ["decrypt"]);
  let decrypted: Uint8Array;
  try {
    decrypted = new Uint8Array(
      await getSubtle().decrypt(
        { name: "AES-GCM", iv: iv as unknown as BufferSource, additionalData: MAGIC as unknown as BufferSource },
        key,
        cipher as unknown as BufferSource,
      ),
    );
  } catch {
    throw new Error("Decryption failed: wrong password or encrypted data was modified.");
  }

  if (decrypted.length < 2) throw new Error("Decrypted payload header is truncated.");
  const nameLen = new DataView(decrypted.buffer, decrypted.byteOffset, decrypted.byteLength).getUint16(0, false);
  const originalFilename = new TextDecoder().decode(decrypted.slice(2, 2 + nameLen));
  const plainBytes = decrypted.slice(2 + nameLen);
  return { plainBytes, originalFilename };
}

export async function encryptTextAesGcm(plainText: string, password: string): Promise<string> {
  if (!plainText) throw new Error("Enter text to encrypt.");
  const enc = await encryptBytesAesGcm(new TextEncoder().encode(plainText), password, "");
  return bytesToBase64(enc);
}

export async function decryptTextAesGcm(base64Payload: string, password: string): Promise<string> {
  const clean = base64Payload.trim().replace(/\s+/g, "");
  if (!clean) throw new Error("Paste encrypted Base64 text to decrypt.");
  let bytes: Uint8Array;
  try {
    bytes = base64ToBytes(clean);
  } catch {
    throw new Error("Invalid Base64 ciphertext.");
  }
  const { plainBytes } = await decryptBytesAesGcm(bytes, password);
  return new TextDecoder().decode(plainBytes);
}

// ============================================================================
// 2. Batch Rename, SHA-256 Duplicate Finder, Binary File Compare & Folder Stats
// ============================================================================

export interface BatchRenameOptions {
  findText: string;
  replaceText: string;
  useRegex: boolean;
  prefix: string;
  suffix: string;
  caseMode: "keep" | "lower" | "upper" | "slug";
  addCounter: boolean;
  counterStart: number;
  counterPad: number;
  newExtension: string;
}

export interface RenamedItemPreview {
  original: string;
  renamed: string;
  collision: boolean;
}

export function previewBatchRename(filenames: string[], opts: BatchRenameOptions): {
  items: RenamedItemPreview[];
  error?: string;
} {
  let rx: RegExp | null = null;
  if (opts.findText) {
    if (opts.useRegex) {
      try {
        rx = new RegExp(opts.findText, "g");
      } catch (e) {
        return { items: [], error: e instanceof Error ? e.message : "Invalid regex pattern." };
      }
    }
  }

  const rawNames = filenames.map((orig, idx) => {
    const dot = orig.lastIndexOf(".");
    const hasExt = dot > 0;
    let stem = hasExt ? orig.slice(0, dot) : orig;
    let ext = hasExt ? orig.slice(dot) : "";

    if (opts.findText) {
      stem = rx ? stem.replace(rx, opts.replaceText) : stem.split(opts.findText).join(opts.replaceText);
    }

    if (opts.caseMode === "lower") stem = stem.toLowerCase();
    else if (opts.caseMode === "upper") stem = stem.toUpperCase();
    else if (opts.caseMode === "slug") {
      stem = stem
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    }

    const counter = opts.addCounter
      ? String(opts.counterStart + idx).padStart(Math.max(1, opts.counterPad), "0")
      : "";

    const finalStem = `${opts.prefix}${stem}${opts.suffix}${counter ? `-${counter}` : ""}` || `file-${idx + 1}`;
    const cleanNewExt = opts.newExtension.trim().replace(/^\.+/, "");
    if (cleanNewExt) ext = `.${cleanNewExt}`;

    return `${finalStem}${ext}`;
  });

  const counts = new Map<string, number>();
  for (const n of rawNames) counts.set(n, (counts.get(n) ?? 0) + 1);

  return {
    items: filenames.map((original, i) => ({
      original,
      renamed: rawNames[i],
      collision: (counts.get(rawNames[i]) ?? 0) > 1,
    })),
  };
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await getSubtle().digest("SHA-256", bytes as unknown as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function compareBinaryBuffers(
  a: Uint8Array,
  b: Uint8Array,
): Promise<{
  identical: boolean;
  sizeA: number;
  sizeB: number;
  sha256A: string;
  sha256B: string;
  firstDiffOffset: number | null;
  firstDiffByteA: number | null;
  firstDiffByteB: number | null;
  totalDiffBytes: number;
}> {
  const [sha256A, sha256B] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  const maxLen = Math.max(a.length, b.length);
  let firstDiffOffset: number | null = null;
  let totalDiffBytes = 0;

  for (let i = 0; i < maxLen; i++) {
    const ba = i < a.length ? a[i] : -1;
    const bb = i < b.length ? b[i] : -1;
    if (ba !== bb) {
      if (firstDiffOffset === null) firstDiffOffset = i;
      totalDiffBytes++;
    }
  }

  return {
    identical: a.length === b.length && totalDiffBytes === 0,
    sizeA: a.length,
    sizeB: b.length,
    sha256A,
    sha256B,
    firstDiffOffset,
    firstDiffByteA: firstDiffOffset !== null && firstDiffOffset < a.length ? a[firstDiffOffset] : null,
    firstDiffByteB: firstDiffOffset !== null && firstDiffOffset < b.length ? b[firstDiffOffset] : null,
    totalDiffBytes,
  };
}

export interface DuplicateGroup {
  hash: string;
  size: number;
  files: Array<{ name: string; path: string }>;
  wastedBytes: number;
}

export async function findDuplicateEntries(
  entries: Array<{ name: string; path: string; bytes: Uint8Array }>,
): Promise<{ groups: DuplicateGroup[]; uniqueCount: number; duplicateCount: number; wastedBytes: number }> {
  const map = new Map<string, { size: number; files: Array<{ name: string; path: string }> }>();
  for (const e of entries) {
    const hash = await sha256Hex(e.bytes);
    const key = `${e.bytes.length}:${hash}`;
    const existing = map.get(key);
    if (existing) existing.files.push({ name: e.name, path: e.path });
    else map.set(key, { size: e.bytes.length, files: [{ name: e.name, path: e.path }] });
  }

  const groups: DuplicateGroup[] = [];
  let duplicateCount = 0;
  let wastedBytes = 0;
  for (const [key, val] of map.entries()) {
    if (val.files.length > 1) {
      const hash = key.split(":")[1];
      const wasted = val.size * (val.files.length - 1);
      groups.push({ hash, size: val.size, files: val.files, wastedBytes: wasted });
      duplicateCount += val.files.length - 1;
      wastedBytes += wasted;
    }
  }
  groups.sort((a, b) => b.wastedBytes - a.wastedBytes);
  return { groups, uniqueCount: map.size, duplicateCount, wastedBytes };
}

export function summarizeFolderEntries(entries: Array<{ name: string; path: string; size: number }>) {
  const byExt = new Map<string, { count: number; bytes: number }>();
  let totalBytes = 0;
  for (const e of entries) {
    totalBytes += e.size;
    const dot = e.name.lastIndexOf(".");
    const ext = dot > 0 ? e.name.slice(dot).toLowerCase() : "(no ext)";
    const cur = byExt.get(ext) ?? { count: 0, bytes: 0 };
    cur.count++;
    cur.bytes += e.size;
    byExt.set(ext, cur);
  }
  const extensions = Array.from(byExt.entries())
    .map(([ext, stats]) => ({ ext, ...stats, pct: totalBytes > 0 ? +((stats.bytes / totalBytes) * 100).toFixed(1) : 0 }))
    .sort((a, b) => b.bytes - a.bytes);
  const largest = [...entries].sort((a, b) => b.size - a.size).slice(0, 10);
  return { fileCount: entries.length, totalBytes, extensions, largest };
}
