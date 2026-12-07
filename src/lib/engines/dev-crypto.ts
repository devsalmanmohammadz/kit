// Pure Web Crypto API engines (zero external crypto dependencies):
// - RFC 6238 / RFC 4226 TOTP generator (SHA-1 / SHA-256 / SHA-512)
// - Real JWT cryptographic signer & HMAC verifier (HS256/384/512, RS256, PS256, ES256, EdDSA)
// - Real RSA / ECDSA / Ed25519 key pair generator exporting SPKI PEM, PKCS#8 PEM, JWK & OpenSSH public keys.

import { decodeBase32ToBytes, encodeBase32Bytes } from "./dev-code";

function getSubtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s) throw new Error("Web Crypto API (crypto.subtle) is not available in this context.");
  return s;
}

export function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64");
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

export function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function base64UrlToBytes(b64u: string): Uint8Array {
  const pad = b64u.length % 4 === 0 ? "" : "=".repeat(4 - (b64u.length % 4));
  return base64ToBytes(b64u.replace(/-/g, "+").replace(/_/g, "/") + pad);
}

function wrapPem(label: string, bytes: Uint8Array): string {
  const b64 = bytesToBase64(bytes);
  const lines = b64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join("\n")}\n-----END ${label}-----`;
}

// ============================================================================
// 1. RFC 6238 / RFC 4226 TOTP Generator
// ============================================================================

export type TotpAlgorithm = "SHA-1" | "SHA-256" | "SHA-512";

export function generateRandomTotpSecret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return encodeBase32Bytes(bytes, false);
}

export async function generateTotp(options: {
  secret: string;
  digits?: 6 | 8;
  period?: number;
  algorithm?: TotpAlgorithm;
  timestampMs?: number;
}): Promise<{ code: string; remainingSeconds: number; counter: number; error?: string }> {
  const decoded = decodeBase32ToBytes(options.secret);
  if (decoded.error || !decoded.bytes || decoded.bytes.length === 0) {
    return {
      code: "",
      remainingSeconds: 0,
      counter: 0,
      error: decoded.error || "Enter a Base32 TOTP secret.",
    };
  }

  const period = Math.max(5, Math.min(300, Math.round(options.period ?? 30)));
  const digits = options.digits === 8 ? 8 : 6;
  const alg = options.algorithm ?? "SHA-1";
  const nowSec = Math.floor((options.timestampMs ?? Date.now()) / 1000);
  const counter = Math.floor(nowSec / period);
  const remainingSeconds = period - (nowSec % period);

  // 8-byte big-endian counter
  const counterBytes = new Uint8Array(8);
  let c = BigInt(counter);
  const maskFF = BigInt(0xff);
  const shift8 = BigInt(8);
  for (let i = 7; i >= 0; i--) {
    counterBytes[i] = Number(c & maskFF);
    c >>= shift8;
  }

  const subtle = getSubtle();
  const key = await subtle.importKey(
    "raw",
    decoded.bytes as unknown as BufferSource,
    { name: "HMAC", hash: alg },
    false,
    ["sign"],
  );
  const hmac = new Uint8Array(await subtle.sign("HMAC", key, counterBytes));
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const mod = Math.pow(10, digits);
  const code = String(binary % mod).padStart(digits, "0");

  return { code, remainingSeconds, counter };
}

export function parseOtpAuthUri(uri: string): {
  secret?: string;
  issuer?: string;
  account?: string;
  digits?: 6 | 8;
  period?: number;
  algorithm?: TotpAlgorithm;
  error?: string;
} {
  try {
    const u = new URL(uri.trim());
    if (u.protocol !== "otpauth:") return { error: "URI must start with otpauth://" };
    const label = decodeURIComponent(u.pathname.replace(/^\/+/, ""));
    const [labelIssuer, labelAccount] = label.includes(":") ? label.split(":", 2) : ["", label];
    const secret = u.searchParams.get("secret") ?? "";
    if (!secret) return { error: "Missing 'secret' parameter in otpauth URI." };
    const rawAlg = (u.searchParams.get("algorithm") ?? "SHA1").toUpperCase();
    const algorithm: TotpAlgorithm =
      rawAlg === "SHA256" || rawAlg === "SHA-256"
        ? "SHA-256"
        : rawAlg === "SHA512" || rawAlg === "SHA-512"
          ? "SHA-512"
          : "SHA-1";
    const digits = u.searchParams.get("digits") === "8" ? 8 : 6;
    const period = Number(u.searchParams.get("period")) || 30;
    return {
      secret,
      issuer: u.searchParams.get("issuer") || labelIssuer || "ALLKIT",
      account: labelAccount || "user@example.com",
      digits,
      period,
      algorithm,
    };
  } catch {
    return { error: "Invalid otpauth:// URI." };
  }
}

export function buildOtpAuthUri(opts: {
  secret: string;
  issuer: string;
  account: string;
  digits: 6 | 8;
  period: number;
  algorithm: TotpAlgorithm;
}): string {
  const issuer = opts.issuer.trim() || "ALLKIT";
  const account = opts.account.trim() || "user@example.com";
  const label = encodeURIComponent(`${issuer}:${account}`);
  const cleanSecret = opts.secret.toUpperCase().replace(/[^A-Z2-7]/g, "");
  const algParam = opts.algorithm.replace("-", "");
  return `otpauth://totp/${label}?secret=${cleanSecret}&issuer=${encodeURIComponent(issuer)}&algorithm=${algParam}&digits=${opts.digits}&period=${opts.period}`;
}

// ============================================================================
// 2. Real Cryptographic JWT Signer & Verifier (HS256, RS256, PS256, ES256, EdDSA)
// ============================================================================

export type JwtSignAlg = "HS256" | "HS384" | "HS512" | "RS256" | "PS256" | "ES256" | "EdDSA";

export async function signJwt(options: {
  alg: JwtSignAlg;
  payloadJson: string;
  secret?: string;
}): Promise<{
  token: string;
  publicKeyPem?: string;
  privateKeyPem?: string;
  error?: string;
}> {
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(options.payloadJson) as Record<string, unknown>;
  } catch (e) {
    return { token: "", error: `Invalid payload JSON: ${e instanceof Error ? e.message : "Parse error"}` };
  }

  const header = { alg: options.alg, typ: "JWT" };
  const enc = new TextEncoder();
  const signingInput = `${bytesToBase64Url(enc.encode(JSON.stringify(header)))}.${bytesToBase64Url(enc.encode(JSON.stringify(payload)))}`;
  const data = enc.encode(signingInput);
  const subtle = getSubtle();

  try {
    if (options.alg.startsWith("HS")) {
      const secret = options.secret ?? "";
      if (!secret) return { token: "", error: "Enter an HMAC secret key for symmetric JWT signing." };
      const hash = options.alg === "HS512" ? "SHA-512" : options.alg === "HS384" ? "SHA-384" : "SHA-256";
      const key = await subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash }, false, ["sign"]);
      const sig = new Uint8Array(await subtle.sign("HMAC", key, data));
      return { token: `${signingInput}.${bytesToBase64Url(sig)}` };
    }

    if (options.alg === "RS256" || options.alg === "PS256") {
      const name = options.alg === "PS256" ? "RSA-PSS" : "RSASSA-PKCS1-v1_5";
      const pair = await subtle.generateKey(
        { name, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
        true,
        ["sign", "verify"],
      );
      const signAlgo = options.alg === "PS256" ? { name: "RSA-PSS", saltLength: 32 } : { name: "RSASSA-PKCS1-v1_5" };
      const sig = new Uint8Array(await subtle.sign(signAlgo, pair.privateKey, data));
      const spki = new Uint8Array(await subtle.exportKey("spki", pair.publicKey));
      const pkcs8 = new Uint8Array(await subtle.exportKey("pkcs8", pair.privateKey));
      return {
        token: `${signingInput}.${bytesToBase64Url(sig)}`,
        publicKeyPem: wrapPem("PUBLIC KEY", spki),
        privateKeyPem: wrapPem("PRIVATE KEY", pkcs8),
      };
    }

    if (options.alg === "ES256") {
      const pair = await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
      const sig = new Uint8Array(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, data));
      const spki = new Uint8Array(await subtle.exportKey("spki", pair.publicKey));
      const pkcs8 = new Uint8Array(await subtle.exportKey("pkcs8", pair.privateKey));
      return {
        token: `${signingInput}.${bytesToBase64Url(sig)}`,
        publicKeyPem: wrapPem("PUBLIC KEY", spki),
        privateKeyPem: wrapPem("PRIVATE KEY", pkcs8),
      };
    }

    // EdDSA (Ed25519)
    const pair = (await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const sig = new Uint8Array(await subtle.sign({ name: "Ed25519" }, pair.privateKey, data));
    const spki = new Uint8Array(await subtle.exportKey("spki", pair.publicKey));
    const pkcs8 = new Uint8Array(await subtle.exportKey("pkcs8", pair.privateKey));
    return {
      token: `${signingInput}.${bytesToBase64Url(sig)}`,
      publicKeyPem: wrapPem("PUBLIC KEY", spki),
      privateKeyPem: wrapPem("PRIVATE KEY", pkcs8),
    };
  } catch (e) {
    return {
      token: "",
      error: e instanceof Error ? e.message : `Could not sign JWT with ${options.alg} in this runtime.`,
    };
  }
}

export async function verifyJwtHmac(token: string, secret: string): Promise<{ valid: boolean; error?: string }> {
  const parts = token.trim().split(".");
  if (parts.length !== 3) return { valid: false, error: "JWT must contain 3 dot-separated segments." };
  try {
    const header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(parts[0]))) as { alg?: string };
    const alg = header.alg ?? "";
    if (!alg.startsWith("HS")) {
      return { valid: false, error: `HMAC verification requires HS256/HS384/HS512 (found ${alg || "unknown"}).` };
    }
    const hash = alg === "HS512" ? "SHA-512" : alg === "HS384" ? "SHA-384" : "SHA-256";
    const subtle = getSubtle();
    const enc = new TextEncoder();
    const key = await subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash }, false, ["verify"]);
    const sigBytes = base64UrlToBytes(parts[2]);
    const valid = await subtle.verify("HMAC", key, sigBytes as unknown as BufferSource, enc.encode(`${parts[0]}.${parts[1]}`));
    return { valid };
  } catch (e) {
    return { valid: false, error: e instanceof Error ? e.message : "Verification failed." };
  }
}

// ============================================================================
// 3. Asymmetric Key Pair & OpenSSH Public Key Generator (RSA, ECDSA, Ed25519)
// ============================================================================

function sshString(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + bytes.length);
  new DataView(out.buffer).setUint32(0, bytes.length, false);
  out.set(bytes, 4);
  return out;
}

function sshMpint(unsignedBigEndian: Uint8Array): Uint8Array {
  // Trim leading zeros; prepend 0x00 if MSB is set so it remains positive per RFC 4251
  let start = 0;
  while (start < unsignedBigEndian.length - 1 && unsignedBigEndian[start] === 0) start++;
  const trimmed = unsignedBigEndian.subarray(start);
  const needsZero = trimmed.length > 0 && (trimmed[0] & 0x80) !== 0;
  const payload = needsZero ? new Uint8Array([0, ...trimmed]) : trimmed;
  return sshString(payload);
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

export interface GeneratedKeyBundle {
  algorithm: string;
  publicPem: string;
  privatePem: string;
  publicJwk: string;
  privateJwk: string;
  openSshPublic: string;
  fingerprintSha256: string;
}

export async function generateAsymmetricKeys(options: {
  algorithm: "RSA-2048" | "RSA-3072" | "RSA-4096" | "ECDSA-P256" | "ECDSA-P384" | "Ed25519";
  comment?: string;
}): Promise<GeneratedKeyBundle> {
  const subtle = getSubtle();
  const comment = options.comment?.trim() || "allkit-local-key";
  let pair: CryptoKeyPair;

  if (options.algorithm.startsWith("RSA-")) {
    const bits = Number(options.algorithm.split("-")[1]) || 2048;
    pair = await subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    );
  } else if (options.algorithm.startsWith("ECDSA-")) {
    const namedCurve = options.algorithm === "ECDSA-P384" ? "P-384" : "P-256";
    pair = await subtle.generateKey({ name: "ECDSA", namedCurve }, true, ["sign", "verify"]);
  } else {
    pair = (await subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
  }

  const spki = new Uint8Array(await subtle.exportKey("spki", pair.publicKey));
  const pkcs8 = new Uint8Array(await subtle.exportKey("pkcs8", pair.privateKey));
  const pubJwk = await subtle.exportKey("jwk", pair.publicKey);
  const privJwk = await subtle.exportKey("jwk", pair.privateKey);

  // Build real RFC 4253 / RFC 8709 OpenSSH public key wire format
  const enc = new TextEncoder();
  let sshType = "";
  let sshBlob: Uint8Array;

  if (options.algorithm.startsWith("RSA-")) {
    sshType = "ssh-rsa";
    const eBytes = base64UrlToBytes(pubJwk.e ?? "");
    const nBytes = base64UrlToBytes(pubJwk.n ?? "");
    sshBlob = concatBytes([sshString(enc.encode(sshType)), sshMpint(eBytes), sshMpint(nBytes)]);
  } else if (options.algorithm.startsWith("ECDSA-")) {
    const curveId = options.algorithm === "ECDSA-P384" ? "nistp384" : "nistp256";
    sshType = `ecdsa-sha2-${curveId}`;
    const rawPoint = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
    sshBlob = concatBytes([sshString(enc.encode(sshType)), sshString(enc.encode(curveId)), sshString(rawPoint)]);
  } else {
    sshType = "ssh-ed25519";
    const rawPub = new Uint8Array(await subtle.exportKey("raw", pair.publicKey));
    sshBlob = concatBytes([sshString(enc.encode(sshType)), sshString(rawPub)]);
  }

  const fpDigest = new Uint8Array(await subtle.digest("SHA-256", sshBlob as unknown as BufferSource));
  const fingerprintSha256 = `SHA256:${bytesToBase64(fpDigest).replace(/=+$/, "")}`;

  return {
    algorithm: options.algorithm,
    publicPem: wrapPem("PUBLIC KEY", spki),
    privatePem: wrapPem("PRIVATE KEY", pkcs8),
    publicJwk: JSON.stringify(pubJwk, null, 2),
    privateJwk: JSON.stringify(privJwk, null, 2),
    openSshPublic: `${sshType} ${bytesToBase64(sshBlob)} ${comment}`,
    fingerprintSha256,
  };
}
