// Pure Web Crypto AES-256-GCM + PBKDF2-SHA256 encryption/decryption for text and binary files,
// plus batch file renaming, SHA-256 duplicate detection, byte comparison, and folder summaries.

import { base64ToBytes, bytesToBase64 } from "./dev-crypto";

const TEXT_PREFIX = "ALLKIT1.";
const FILE_MAGIC = new Uint8Array([0x41, 0x4b, 0x45, 0x31]); // "AKE1"
const PBKDF2_ITERATIONS = 250000;

function getCrypto(): Crypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto API is unavailable in this runtime.");
  }
  return globalThis.crypto;
}

async function deriveAesKey(password: string, salt: Uint8Array, usage: "encrypt" | "decrypt"): Promise<CryptoKey> {
  const subtle = getCrypto().subtle;
  const keyMaterial = await subtle.importKey(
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
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    [usage],
  );
}

// ============================================================================
// 1. Authenticated AES-256-GCM Text Encryption & Decryption
// ============================================================================

export async function encryptTextAesGcm(plaintext: string, password: string): Promise<{ output: string; error?: string }> {
  if (!password) return { output: "", error: "Enter a password to encrypt this message." };
  try {
    const cryptoApi = getCrypto();
    const salt = cryptoApi.getRandomValues(new Uint8Array(16));
    const iv = cryptoApi.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt, "encrypt");
    const cipherBuf = await cryptoApi.subtle.encrypt(
      { name: "AES-GCM", iv: iv as unknown as BufferSource },
      key,
      new TextEncoder().encode(plaintext),
    );
    const cipherBytes = new Uint8Array(cipherBuf);
    const packed = new Uint8Array(16 + 12 + cipherBytes.length);
    packed.set(salt, 0);
    packed.set(iv, 16);
    packed.set(cipherBytes, 28);
    return { output: `${TEXT_PREFIX}${bytesToBase64(packed)}` };
  } catch (e) {
    return { output: "", error: e instanceof Error ? e.message : "Text encryption failed." };
  }
}

export async function decryptTextAesGcm(ciphertext: string, password: string): Promise<{ output: string; error?: string }> {
  if (!password) return { output: "", error: "Enter the password used to encrypt this message." };
  const trimmed = ciphertext.trim();
  if (!trimmed) return { output: "", error: "Paste an encrypted ALLKIT1 payload to decrypt." };
  try {
    const b64 = trimmed.startsWith(TEXT_PREFIX) ? trimmed.slice(TEXT_PREFIX.length) : trimmed;
    const packed = base64ToBytes(b64);
    if (packed.length < 29) return { output: "", error: "Encrypted payload is truncated or invalid." };
    const salt = packed.slice(0, 16);
    const iv = packed.slice(16, 28);
    const cipherBytes = packed.slice(28);
    const key = await deriveAesKey(password, salt, "decrypt");
    const plainBuf = await getCrypto().subtle.decrypt(
      { name: "AES-GCM", iv: iv as unknown as BufferSource },
      key,
      cipherBytes as unknown as BufferSource,
    );
    return { output: new TextDecoder().decode(plainBuf) };
  } catch {
    return { output: "", error: "Decryption failed — incorrect password or corrupted ciphertext." };
  }
}

// ============================================================================
// 2. Authenticated AES-256-GCM Binary File Encryption & Decryption (.enc)
// ============================================================================

export async function encryptFileAesGcm(
  fileBytes: Uint8Array,
  metadata: { name: string; type: string },
  password: string,
): Promise<{ bytes?: Uint8Array; error?: string }> {
  if (!password) return { error: "Enter a password to encrypt the file." };
  try {
    const cryptoApi = getCrypto();
    const salt = cryptoApi.getRandomValues(new Uint8Array(16));
    const iv = cryptoApi.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(password, salt, "encrypt");

    // Pack metadata JSON inside the encrypted payload so filename/type are also confidential + authenticated
    const metaBytes = new TextEncoder().encode(JSON.stringify({ name: metadata.name, type: metadata.type }));
    const plain = new Uint8Array(4 + metaBytes.length + fileBytes.length);
    new DataView(plain.buffer).setUint32(0, metaBytes.length, false);
    plain.set(metaBytes, 4);
    plain.set(fileBytes, 4 + metaBytes.length);

    const cipherBuf = await cryptoApi.subtle.encrypt(
      { name: "AES-GCM", iv: iv as unknown as BufferSource },
      key,
      plain as unknown as BufferSource,
    );
    const cipherBytes = new Uint8Array(cipherBuf);
    const out = new Uint8Array(4 + 16 + 12 + cipherBytes.length);
    out.set(FILE_MAGIC, 0);
    out.set(salt, 4);
    out.set(iv, 20);
    out.set(cipherBytes, 32);
    return { bytes: out };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "File encryption failed." };
  }
}

export async function decryptFileAesGcm(
  encBytes: Uint8Array,
  password: string,
): Promise<{ bytes?: Uint8Array; name?: string; type?: string; error?: string }> {
  if (!password) return { error: "Enter the decryption password." };
  if (encBytes.length < 37) return { error: "File is too small to be a valid ALLKIT .enc archive." };
  for (let i = 0; i < 4; i++) {
    if (encBytes[i] !== FILE_MAGIC[i]) {
      return { error: "Unrecognized file header. Select a .enc file created with Encrypt File." };
    }
  }
  try {
    const salt = encBytes.slice(4, 20);
    const iv = encBytes.slice(20, 32);
    const cipher = encBytes.slice(32);
    const key = await deriveAesKey(password, salt, "decrypt");
    const plainBuf = await getCrypto().subtle.decrypt(
      { name: "AES-GCM", iv: iv as unknown as BufferSource },
      key,
      cipher as unknown as BufferSource,
    );
    const plain = new Uint8Array(plainBuf);
    const metaLen = new DataView(plain.buffer, plain.byteOffset, plain.byteLength).getUint32(0, false);
    if (4 + metaLen > plain.length) return { error: "Corrupted decrypted metadata header." };
    const meta = JSON.parse(new TextDecoder().decode(plain.slice(4, 4 + metaLen))) as { name?: string; type?: string };
    return {
      bytes: plain.slice(4 + metaLen),
      name: meta.name || "decrypted.bin",
      type: meta.type || "application/octet-stream",
    };
  } catch {
    return { error: "Decryption failed — incorrect password or tampered .enc file." };
  }
}

// ============================================================================
// 3. Batch File Renamer, SHA-256 Duplicate Finder, File Compare & Folder Stats
// ============================================================================

export interface BatchRenameOptions {
  prefix?: string;
  suffix?: string;
  find?: string;
  replace?: string;
  useRegex?: boolean;
  caseMode?: "keep" | "lower" | "upper" | "slug";
  addIndex?: boolean;
  startIndex?: number;
  padDigits?: number;
}

export function applyBatchRenameRules(filenames: string[], opts: BatchRenameOptions): string[] {
  const start = opts.startIndex ?? 1;
  const pad = Math.max(1, Math.min(6, opts.padDigits ?? 2));
  const used = new Set<string>();

  return filenames.map((original, idx) => {
    const dot = original.lastIndexOf(".");
    const hasExt = dot > 0 && dot < original.length - 1;
    let stem = hasExt ? original.slice(0, dot) : original;
    const ext = hasExt ? original.slice(dot) : "";

    if (opts.find) {
      if (opts.useRegex) {
        try {
          stem = stem.replace(new RegExp(opts.find, "g"), opts.replace ?? "");
        } catch {
          // ignore invalid regex while typing
        }
      } else {
        stem = stem.split(opts.find).join(opts.replace ?? "");
      }
    }

    if (opts.caseMode === "lower") stem = stem.toLowerCase();
    else if (opts.caseMode === "upper") stem = stem.toUpperCase();
    else if (opts.caseMode === "slug") {
      stem = stem
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
    }

    const numToken = opts.addIndex ? String(start + idx).padStart(pad, "0") : "";
    let candidate = `${opts.prefix ?? ""}${stem}${opts.suffix ?? ""}${numToken ? `-${numToken}` : ""}${ext}`;
    if (!candidate.replace(ext, "").trim()) candidate = `file-${start + idx}${ext}`;

    // Guarantee unique filenames inside ZIP archive
    let finalName = candidate;
    let dup = 2;
    while (used.has(finalName.toLowerCase())) {
      finalName = `${candidate.slice(0, candidate.length - ext.length)}_${dup}${ext}`;
      dup++;
    }
    used.add(finalName.toLowerCase());
    return finalName;
  });
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await getCrypto().subtle.digest("SHA-256", bytes as unknown as BufferSource);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface FileHashEntry {
  name: string;
  size: number;
  hash: string;
}

export function groupDuplicateEntries(entries: FileHashEntry[]): {
  groups: Array<{ hash: string; size: number; files: FileHashEntry[] }>;
  wastedBytes: number;
} {
  const byHash = new Map<string, FileHashEntry[]>();
  for (const e of entries) {
    const list = byHash.get(e.hash) ?? [];
    list.push(e);
    byHash.set(e.hash, list);
  }
  const groups: Array<{ hash: string; size: number; files: FileHashEntry[] }> = [];
  let wastedBytes = 0;
  for (const [hash, files] of byHash.entries()) {
    if (files.length > 1) {
      groups.push({ hash, size: files[0].size, files });
      wastedBytes += files[0].size * (files.length - 1);
    }
  }
  groups.sort((a, b) => b.size * b.files.length - a.size * a.files.length);
  return { groups, wastedBytes };
}

export async function compareByteArrays(a: Uint8Array, b: Uint8Array): Promise<{
  identical: boolean;
  sizeA: number;
  sizeB: number;
  hashA: string;
  hashB: string;
  firstDiffOffset: number | null;
  diffByteCount: number;
}> {
  const [hashA, hashB] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  const minLen = Math.min(a.length, b.length);
  let firstDiffOffset: number | null = null;
  let diffByteCount = Math.abs(a.length - b.length);
  for (let i = 0; i < minLen; i++) {
    if (a[i] !== b[i]) {
      if (firstDiffOffset === null) firstDiffOffset = i;
      diffByteCount++;
    }
  }
  if (firstDiffOffset === null && a.length !== b.length) {
    firstDiffOffset = minLen;
  }
  return {
    identical: a.length === b.length && diffByteCount === 0,
    sizeA: a.length,
    sizeB: b.length,
    hashA,
    hashB,
    firstDiffOffset,
    diffByteCount,
  };
}

export function summarizeFolderEntries(files: Array<{ path: string; size: number }>): {
  totalFiles: number;
  totalBytes: number;
  byExtension: Array<{ ext: string; count: number; bytes: number }>;
  largestFiles: Array<{ path: string; size: number }>;
} {
  const extMap = new Map<string, { count: number; bytes: number }>();
  let totalBytes = 0;
  for (const f of files) {
    totalBytes += f.size;
    const base = f.path.split("/").pop() || f.path;
    const dot = base.lastIndexOf(".");
    const ext = dot > 0 ? base.slice(dot).toLowerCase() : "(no extension)";
    const cur = extMap.get(ext) ?? { count: 0, bytes: 0 };
    cur.count++;
    cur.bytes += f.size;
    extMap.set(ext, cur);
  }
  const byExtension = Array.from(extMap.entries())
    .map(([ext, v]) => ({ ext, ...v }))
    .sort((a, b) => b.bytes - a.bytes);
  const largestFiles = [...files].sort((a, b) => b.size - a.size).slice(0, 15);
  return { totalFiles: files.length, totalBytes, byExtension, largestFiles };
}
