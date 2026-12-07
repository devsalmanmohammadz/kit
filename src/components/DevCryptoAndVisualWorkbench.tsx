/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import { Check, CheckCircle2, Copy, Download, KeyRound, RefreshCw, ShieldCheck, ShieldAlert } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  buildOtpAuthUri,
  generateAsymmetricKeys,
  generateRandomTotpSecret,
  generateTotp,
  parseOtpAuthUri,
  signJwt,
  verifyJwtHmac,
  type GeneratedKeyBundle,
  type JwtSignAlg,
  type TotpAlgorithm,
} from "@/lib/engines/dev-crypto";

export const DEV_CRYPTO_VISUAL_SLUGS = new Set([
  "jwt-generator",
  "totp-generator",
  "key-pair-generator",
  "ssh-key-generator",
  "rsa-key-generator",
  "code-to-image",
  "og-image-maker",
]);

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const TEXTAREA_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

function downloadFile(content: string, filename: string, mime = "text/plain;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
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

export default function DevCryptoAndVisualWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "jwt-generator":
      return <JwtGeneratorTool />;
    case "totp-generator":
      return <TotpGeneratorTool />;
    case "key-pair-generator":
      return <KeyPairGeneratorTool defaultAlg="ECDSA-P256" focusSsh={false} />;
    case "ssh-key-generator":
      return <KeyPairGeneratorTool defaultAlg="Ed25519" focusSsh={true} />;
    case "rsa-key-generator":
      return <KeyPairGeneratorTool defaultAlg="RSA-2048" focusSsh={false} />;
    case "code-to-image":
      return <CodeToImageTool />;
    case "og-image-maker":
      return <OgImageMakerTool />;
    default:
      return null;
  }
}

function JwtGeneratorTool() {
  const [alg, setAlg] = useState<JwtSignAlg>("HS256");
  const [secret, setSecret] = useState("allkit-local-hmac-secret-2026");
  const [payloadJson, setPayloadJson] = useState(
    JSON.stringify({ sub: "usr_42", name: "Ada Lovelace", role: "admin", iat: 1744718400, exp: 1893456000 }, null, 2),
  );
  const [token, setToken] = useState("");
  const [pubPem, setPubPem] = useState("");
  const [privPem, setPrivPem] = useState("");
  const [verifyStatus, setVerifyStatus] = useState<"idle" | "valid" | "invalid">("idle");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSign = useCallback(async () => {
    setBusy(true);
    setError("");
    setVerifyStatus("idle");
    const res = await signJwt({ alg, payloadJson, secret });
    if (res.error) {
      setError(res.error);
      setToken("");
      setPubPem("");
      setPrivPem("");
    } else {
      setToken(res.token);
      setPubPem(res.publicKeyPem ?? "");
      setPrivPem(res.privateKeyPem ?? "");
    }
    setBusy(false);
  }, [alg, payloadJson, secret]);

  useEffect(() => {
    let active = true;
    signJwt({ alg: "HS256", payloadJson, secret }).then((res) => {
      if (active && !res.error) setToken(res.token);
    });
    return () => {
      active = false;
    };
    // Initial auto-sign once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleVerify = async () => {
    if (!token) return;
    const res = await verifyJwtHmac(token, secret);
    if (res.error) {
      setError(res.error);
      setVerifyStatus("invalid");
    } else {
      setError("");
      setVerifyStatus(res.valid ? "valid" : "invalid");
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
        All keys and signatures are computed locally via browser <strong className="text-zinc-900 dark:text-zinc-100">Web Crypto API</strong>. Decoding a JWT payload never proves authenticity — use Verify Signature to validate HMAC cryptographic integrity.
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select value={alg} onChange={(e) => setAlg(e.target.value as JwtSignAlg)} className={`${INPUT_CLS} font-mono font-semibold`}>
          {(["HS256", "HS384", "HS512", "RS256", "PS256", "ES256", "EdDSA"] as JwtSignAlg[]).map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        {alg.startsWith("HS") && (
          <input
            type="text"
            value={secret}
            onChange={(e) => setSecret(e.target.value)}
            placeholder="HMAC Secret"
            className={`${INPUT_CLS} min-w-[14rem] flex-1 font-mono`}
          />
        )}
        <button type="button" onClick={handleSign} disabled={busy} className={PRIMARY_BTN}>
          <KeyRound className="h-4 w-4" /> {busy ? "Signing..." : "Sign JWT"}
        </button>
        {alg.startsWith("HS") && (
          <button type="button" onClick={handleVerify} disabled={!token} className={SECONDARY_BTN}>
            <ShieldCheck className="h-3.5 w-3.5" /> Verify Signature
          </button>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {verifyStatus !== "idle" && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
            verifyStatus === "valid"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
              : "border-red-200 bg-red-50 text-red-800 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          }`}
        >
          {verifyStatus === "valid" ? (
            <>
              <CheckCircle2 className="h-4 w-4" /> Signature verified with current HMAC secret.
            </>
          ) : (
            <>
              <ShieldAlert className="h-4 w-4" /> Signature invalid — token was tampered with or signed with a different secret.
            </>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Payload Claims (JSON)</label>
          <textarea rows={10} value={payloadJson} onChange={(e) => setPayloadJson(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-zinc-500">Signed JWT (editable to test verification)</label>
            <CopyButton text={token} label="Copy JWT" />
          </div>
          <textarea rows={10} value={token} onChange={(e) => { setToken(e.target.value); setVerifyStatus("idle"); }} className={`${TEXTAREA_CLS} break-all`} spellCheck={false} />
        </div>
      </div>

      {pubPem && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-500">Generated Public Key (SPKI PEM)</label>
              <CopyButton text={pubPem} />
            </div>
            <pre className={`${TEXTAREA_CLS} max-h-40 overflow-auto whitespace-pre`}>{pubPem}</pre>
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-500">Generated Private Key (PKCS#8 PEM)</label>
              <CopyButton text={privPem} />
            </div>
            <pre className={`${TEXTAREA_CLS} max-h-40 overflow-auto whitespace-pre`}>{privPem}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

function TotpGeneratorTool() {
  const [secret, setSecret] = useState("JBSWY3DPEHPK3PXP");
  const [issuer, setIssuer] = useState("ALLKIT");
  const [account, setAccount] = useState("ada@example.com");
  const [digits, setDigits] = useState<6 | 8>(6);
  const [period, setPeriod] = useState(30);
  const [algorithm, setAlgorithm] = useState<TotpAlgorithm>("SHA-1");
  const [uriInput, setUriInput] = useState("");
  const [code, setCode] = useState("------");
  const [remaining, setRemaining] = useState(30);
  const [error, setError] = useState("");
  const [qrUrl, setQrUrl] = useState("");

  const otpauthUri = useMemo(
    () => buildOtpAuthUri({ secret, issuer, account, digits, period, algorithm }),
    [secret, issuer, account, digits, period, algorithm],
  );

  useEffect(() => {
    let active = true;
    const tick = async () => {
      const res = await generateTotp({ secret, digits, period, algorithm });
      if (!active) return;
      if (res.error) {
        setError(res.error);
        setCode("------");
      } else {
        setError("");
        setCode(res.code);
        setRemaining(res.remainingSeconds);
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [secret, digits, period, algorithm]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(otpauthUri, { width: 196, margin: 2 })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl("");
      });
    return () => {
      active = false;
    };
  }, [otpauthUri]);

  const progressPct = Math.max(0, Math.min(100, (remaining / Math.max(1, period)) * 100));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="Base32 Secret (e.g. JBSWY3DPEHPK3PXP)"
              className={`${INPUT_CLS} min-w-[14rem] flex-1 font-mono`}
            />
            <button
              type="button"
              onClick={() => setSecret(generateRandomTotpSecret(20))}
              className={PRIMARY_BTN}
            >
              <RefreshCw className="h-4 w-4" /> Random Secret
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            <input type="text" value={issuer} onChange={(e) => setIssuer(e.target.value)} placeholder="Issuer" className={`${INPUT_CLS} col-span-2 sm:col-span-1`} />
            <input type="text" value={account} onChange={(e) => setAccount(e.target.value)} placeholder="Account" className={`${INPUT_CLS} col-span-2`} />
            <select value={digits} onChange={(e) => setDigits(Number(e.target.value) === 8 ? 8 : 6)} className={INPUT_CLS}>
              <option value={6}>6 digits</option>
              <option value={8}>8 digits</option>
            </select>
            <select value={algorithm} onChange={(e) => setAlgorithm(e.target.value as TotpAlgorithm)} className={INPUT_CLS}>
              <option value="SHA-1">SHA-1</option>
              <option value="SHA-256">SHA-256</option>
              <option value="SHA-512">SHA-512</option>
            </select>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={uriInput}
              onChange={(e) => setUriInput(e.target.value)}
              placeholder="Or paste otpauth://totp/... URI to import"
              className={`${INPUT_CLS} min-w-0 flex-1 font-mono text-xs`}
            />
            <button
              type="button"
              onClick={() => {
                const parsed = parseOtpAuthUri(uriInput);
                if (parsed.error) {
                  setError(parsed.error);
                } else {
                  setError("");
                  if (parsed.secret) setSecret(parsed.secret);
                  if (parsed.issuer) setIssuer(parsed.issuer);
                  if (parsed.account) setAccount(parsed.account);
                  if (parsed.digits) setDigits(parsed.digits);
                  if (parsed.period) setPeriod(parsed.period);
                  if (parsed.algorithm) setAlgorithm(parsed.algorithm);
                }
              }}
              className={SECONDARY_BTN}
            >
              Import URI
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs text-zinc-500">Current RFC 6238 TOTP Code</div>
                <div className="mt-1 font-mono text-4xl font-bold tracking-[0.2em] text-zinc-950 dark:text-white">
                  {code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <CopyButton text={code} label="Copy Code" />
                <CopyButton text={otpauthUri} label="Copy URI" />
              </div>
            </div>
            <div className="mt-4 space-y-1">
              <div className="flex justify-between text-[11px] text-zinc-500">
                <span>Refreshes in {remaining}s</span>
                <span>Period: {period}s</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white p-5 text-center dark:border-zinc-800 dark:bg-zinc-900">
          {qrUrl ? (
            <img src={qrUrl} alt="TOTP Authenticator QR Code" className="h-44 w-44 rounded-lg border border-zinc-200 bg-white p-1" />
          ) : (
            <div className="h-44 w-44 rounded-lg bg-zinc-100 dark:bg-zinc-800" />
          )}
          <div className="mt-3 text-xs font-medium text-zinc-700 dark:text-zinc-300">Scan with Authenticator App</div>
          <div className="mt-0.5 text-[11px] text-zinc-500">Generated 100% locally in your browser</div>
        </div>
      </div>
    </div>
  );
}

type AsymmetricAlg = "RSA-2048" | "RSA-3072" | "RSA-4096" | "ECDSA-P256" | "ECDSA-P384" | "Ed25519";

function KeyPairGeneratorTool({ defaultAlg, focusSsh }: { defaultAlg: AsymmetricAlg; focusSsh: boolean }) {
  const [algorithm, setAlgorithm] = useState<AsymmetricAlg>(defaultAlg);
  const [comment, setComment] = useState("dev@allkit.local");
  const [bundle, setBundle] = useState<GeneratedKeyBundle | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const generate = useCallback(async (alg: AsymmetricAlg, cmt: string) => {
    setBusy(true);
    setError("");
    try {
      const res = await generateAsymmetricKeys({ algorithm: alg, comment: cmt });
      setBundle(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Key generation failed in this browser.");
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    generateAsymmetricKeys({ algorithm: defaultAlg, comment: "dev@allkit.local" })
      .then((res) => {
        if (active) setBundle(res);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Key generation failed.");
      });
    return () => {
      active = false;
    };
  }, [defaultAlg]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={algorithm}
          onChange={(e) => setAlgorithm(e.target.value as AsymmetricAlg)}
          className={`${INPUT_CLS} font-mono font-semibold`}
        >
          {(["Ed25519", "RSA-2048", "RSA-3072", "RSA-4096", "ECDSA-P256", "ECDSA-P384"] as AsymmetricAlg[]).map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
        <input
          type="text"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="SSH key comment (email or host)"
          className={`${INPUT_CLS} min-w-[12rem] flex-1 font-mono`}
        />
        <button type="button" disabled={busy} onClick={() => generate(algorithm, comment)} className={PRIMARY_BTN}>
          <KeyRound className="h-4 w-4" /> {busy ? "Generating..." : "Generate Key Pair"}
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {bundle && (
        <div className="space-y-4">
          <div className={`space-y-1.5 rounded-xl border p-3.5 ${focusSsh ? "border-blue-300 bg-blue-50/40 dark:border-blue-900 dark:bg-blue-950/20" : "border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                OpenSSH Public Key ({bundle.fingerprintSha256})
              </span>
              <div className="flex items-center gap-2">
                <CopyButton text={bundle.openSshPublic} label="Copy .pub" />
                <button type="button" onClick={() => downloadFile(bundle.openSshPublic + "\n", `id_${bundle.algorithm.toLowerCase()}.pub`)} className={SECONDARY_BTN}>
                  <Download className="h-3.5 w-3.5" /> .pub
                </button>
              </div>
            </div>
            <pre className={`${TEXTAREA_CLS} max-w-full overflow-x-auto whitespace-pre-wrap break-all`}>{bundle.openSshPublic}</pre>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-500">Public Key (SPKI PEM)</label>
                <div className="flex items-center gap-2">
                  <CopyButton text={bundle.publicPem} />
                  <button type="button" onClick={() => downloadFile(bundle.publicPem + "\n", "public.pem")} className={SECONDARY_BTN}>
                    <Download className="h-3.5 w-3.5" /> .pem
                  </button>
                </div>
              </div>
              <pre className={`${TEXTAREA_CLS} max-h-56 overflow-auto whitespace-pre`}>{bundle.publicPem}</pre>
            </div>
            <div className="min-w-0 space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-500">Private Key (PKCS#8 PEM — local only)</label>
                <div className="flex items-center gap-2">
                  <CopyButton text={bundle.privatePem} />
                  <button type="button" onClick={() => downloadFile(bundle.privatePem + "\n", "private.pem")} className={SECONDARY_BTN}>
                    <Download className="h-3.5 w-3.5" /> .pem
                  </button>
                </div>
              </div>
              <pre className={`${TEXTAREA_CLS} max-h-56 overflow-auto whitespace-pre`}>{bundle.privatePem}</pre>
            </div>
          </div>

          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-zinc-500">Public JWK (JSON Web Key)</label>
              <CopyButton text={bundle.publicJwk} label="Copy JWK" />
            </div>
            <pre className={`${TEXTAREA_CLS} max-h-40 overflow-auto whitespace-pre`}>{bundle.publicJwk}</pre>
          </div>
        </div>
      )}
    </div>
  );
}

const CODE_THEMES = {
  midnight: { bg1: "#0f172a", bg2: "#1e293b", card: "#0b1120", text: "#e2e8f0", kw: "#38bdf8", str: "#4ade80", num: "#fbbf24", cmt: "#64748b" },
  aurora: { bg1: "#312e81", bg2: "#0f766e", card: "#111827", text: "#f3f4f6", kw: "#a78bfa", str: "#34d399", num: "#f472b6", cmt: "#9ca3af" },
  sunset: { bg1: "#9a3412", bg2: "#be185d", card: "#18181b", text: "#fafafa", kw: "#fb923c", str: "#fde047", num: "#60a5fa", cmt: "#71717a" },
  slate: { bg1: "#e4e4e7", bg2: "#cbd5e1", card: "#ffffff", text: "#18181b", kw: "#2563eb", str: "#059669", num: "#d97706", cmt: "#94a3b8" },
};

function tokenizeCodeLine(line: string): Array<{ text: string; kind: "kw" | "str" | "num" | "cmt" | "plain" }> {
  const out: Array<{ text: string; kind: "kw" | "str" | "num" | "cmt" | "plain" }> = [];
  const rx = /(\/\/.*$|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|`(?:\\.|[^`])*`|\b(?:const|let|var|function|async|await|return|export|import|from|if|else|for|while|type|interface|new|class)\b|\b\d+(?:\.\d+)?\b)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(line)) !== null) {
    if (m.index > last) out.push({ text: line.slice(last, m.index), kind: "plain" });
    const tok = m[0];
    const kind = tok.startsWith("//")
      ? "cmt"
      : tok.startsWith('"') || tok.startsWith("'") || tok.startsWith("`")
        ? "str"
        : /^\d/.test(tok)
          ? "num"
          : "kw";
    out.push({ text: tok, kind });
    last = m.index + tok.length;
  }
  if (last < line.length) out.push({ text: line.slice(last), kind: "plain" });
  return out;
}

function CodeToImageTool() {
  const [code, setCode] = useState(
    `// Browser-local Web Crypto SHA-256\nexport async function sha256(text: string) {\n  const bytes = new TextEncoder().encode(text);\n  const digest = await crypto.subtle.digest("SHA-256", bytes);\n  return Array.from(new Uint8Array(digest))\n    .map((b) => b.toString(16).padStart(2, "0"))\n    .join("");\n}`,
  );
  const [filename, setFilename] = useState("crypto.ts");
  const [themeKey, setThemeKey] = useState<keyof typeof CODE_THEMES>("aurora");
  const [fontSize, setFontSize] = useState(15);
  const [padding, setPadding] = useState(44);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const theme = CODE_THEMES[themeKey];
    const lines = code.replace(/\r\n/g, "\n").split("\n");
    const lineH = Math.round(fontSize * 1.55);
    const charW = fontSize * 0.62;
    const maxChars = Math.max(36, ...lines.map((l) => l.length));
    const cardW = Math.min(1100, Math.max(540, Math.round(maxChars * charW + 72)));
    const headerH = 44;
    const cardH = headerH + lines.length * lineH + 34;
    const width = cardW + padding * 2;
    const height = cardH + padding * 2;

    canvas.width = width;
    canvas.height = height;

    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, theme.bg1);
    grad.addColorStop(1, theme.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.32)";
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = theme.card;
    ctx.beginPath();
    ctx.roundRect(padding, padding, cardW, cardH, 16);
    ctx.fill();
    ctx.restore();

    const dots = ["#ef4444", "#f59e0b", "#22c55e"];
    dots.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(padding + 22 + i * 18, padding + 22, 5.5, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = theme.cmt;
    ctx.font = "500 13px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(filename || "snippet.ts", padding + cardW / 2, padding + 26);

    ctx.textAlign = "left";
    ctx.font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    lines.forEach((line, idx) => {
      let x = padding + 26;
      const y = padding + headerH + 22 + idx * lineH;
      const tokens = tokenizeCodeLine(line);
      for (const tok of tokens) {
        ctx.fillStyle =
          tok.kind === "kw"
            ? theme.kw
            : tok.kind === "str"
              ? theme.str
              : tok.kind === "num"
                ? theme.num
                : tok.kind === "cmt"
                  ? theme.cmt
                  : theme.text;
        ctx.fillText(tok.text, x, y);
        x += ctx.measureText(tok.text).width;
      }
    });
  }, [code, filename, themeKey, fontSize, padding]);

  const exportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    downloadDataUrl(canvas.toDataURL("image/png"), `${(filename || "code").replace(/[^a-z0-9._-]/gi, "_")}.png`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <input type="text" value={filename} onChange={(e) => setFilename(e.target.value)} className={`${INPUT_CLS} w-36 font-mono text-xs`} />
          <select value={themeKey} onChange={(e) => setThemeKey(e.target.value as keyof typeof CODE_THEMES)} className={INPUT_CLS}>
            <option value="aurora">Aurora</option>
            <option value="midnight">Midnight</option>
            <option value="sunset">Sunset</option>
            <option value="slate">Light Slate</option>
          </select>
          <label className="flex items-center gap-1.5 text-xs text-zinc-500">
            Font
            <input type="number" min={11} max={24} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value) || 15)} className={`${INPUT_CLS} w-16`} />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-zinc-500">
            Pad
            <input type="number" min={16} max={96} value={padding} onChange={(e) => setPadding(Number(e.target.value) || 44)} className={`${INPUT_CLS} w-16`} />
          </label>
        </div>
        <button type="button" onClick={exportPng} className={PRIMARY_BTN}>
          <Download className="h-4 w-4" /> Export PNG
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Code Snippet</label>
          <textarea rows={12} value={code} onChange={(e) => setCode(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Live PNG Preview</label>
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 p-2 dark:border-zinc-800 dark:bg-zinc-950">
            <canvas ref={canvasRef} className="h-auto w-full rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}

const OG_PRESETS = {
  obsidian: { bg1: "#09090b", bg2: "#1e1b4b", accent: "#38bdf8", text: "#ffffff", muted: "#a1a1aa" },
  emerald: { bg1: "#022c22", bg2: "#0f766e", accent: "#34d399", text: "#ffffff", muted: "#a7f3d0" },
  editorial: { bg1: "#fafafa", bg2: "#e4e4e7", accent: "#18181b", text: "#09090b", muted: "#52525b" },
  cobalt: { bg1: "#172554", bg2: "#1d4ed8", accent: "#93c5fd", text: "#ffffff", muted: "#bfdbfe" },
};

function OgImageMakerTool() {
  const [badge, setBadge] = useState("ALLKIT DEVELOPER SUITE");
  const [title, setTitle] = useState("Fast Browser-Local Tools for Modern Engineers");
  const [subtitle, setSubtitle] = useState("Zero uploads, zero subscriptions, 100% client-side utilities.");
  const [domain, setDomain] = useState("allkit.dev");
  const [preset, setPreset] = useState<keyof typeof OG_PRESETS>("obsidian");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 1200;
    const H = 630;
    canvas.width = W;
    canvas.height = H;

    const p = OG_PRESETS[preset];
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, p.bg1);
    grad.addColorStop(1, p.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = preset === "editorial" ? "rgba(0,0,0,0.06)" : "rgba(255,255,255,0.07)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += 60) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    ctx.fillStyle = p.accent;
    ctx.fillRect(84, 88, 64, 6);

    ctx.fillStyle = p.accent;
    ctx.font = "700 20px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(badge.toUpperCase(), 84, 136);

    ctx.fillStyle = p.text;
    ctx.font = "800 62px ui-sans-serif, system-ui, sans-serif";
    const words = title.split(/\s+/);
    const lines: string[] = [];
    let current = "";
    for (const w of words) {
      const test = current ? `${current} ${w}` : w;
      if (ctx.measureText(test).width > W - 168 && current) {
        lines.push(current);
        current = w;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    lines.slice(0, 3).forEach((line, i) => {
      ctx.fillText(line, 84, 224 + i * 76);
    });

    ctx.fillStyle = p.muted;
    ctx.font = "400 28px ui-sans-serif, system-ui, sans-serif";
    ctx.fillText(subtitle.slice(0, 82), 84, 470);

    ctx.fillStyle = p.text;
    ctx.font = "600 24px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(domain, 84, 558);
  }, [badge, title, subtitle, domain, preset]);

  const exportOg = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    downloadDataUrl(canvas.toDataURL("image/png"), "og-image-1200x630.png");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(OG_PRESETS) as Array<keyof typeof OG_PRESETS>).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setPreset(k)}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize ${
                preset === k
                  ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                  : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
              }`}
            >
              {k}
            </button>
          ))}
        </div>
        <button type="button" onClick={exportOg} className={PRIMARY_BTN}>
          <Download className="h-4 w-4" /> Export 1200×630 PNG
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-500">Eyebrow Label</label>
            <input type="text" value={badge} onChange={(e) => setBadge(e.target.value)} className={`${INPUT_CLS} w-full`} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-500">Headline</label>
            <textarea rows={3} value={title} onChange={(e) => setTitle(e.target.value)} className={TEXTAREA_CLS} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-500">Subtitle</label>
            <input type="text" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} className={`${INPUT_CLS} w-full`} />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium text-zinc-500">Footer Domain / Brand</label>
            <input type="text" value={domain} onChange={(e) => setDomain(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} />
          </div>
        </div>
        <div className="min-w-0 space-y-1.5 lg:col-span-3">
          <label className="text-xs font-medium text-zinc-500">1200 × 630 Open Graph Preview</label>
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 p-2 dark:border-zinc-800 dark:bg-zinc-950">
            <canvas ref={canvasRef} className="h-auto w-full rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  );
}
