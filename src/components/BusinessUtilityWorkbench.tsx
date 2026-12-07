"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Check, Copy, Download, RotateCcw, Sparkles, Upload } from "lucide-react";
import QRCode from "qrcode";
import type { Tool } from "@/lib/tools";
import { copyToClipboard } from "@/lib/clipboard";
import {
  amountInWords,
  buildUtmUrl,
  buildVCardPayload,
  CURRENCY_NAMES,
  encodeBarcode,
  numberToWords,
  renderBarcodeSvg,
  type BarcodeFormat,
} from "@/lib/engines/business";

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function BusinessUtilityWorkbench({ tool }: { tool: Tool }) {
  const [copied, setCopied] = useState(false);

  // Amount / Number in words
  const [numVal, setNumVal] = useState("1234.56");
  const [currency, setCurrency] = useState("USD");

  // UTM Builder
  const [baseUrl, setBaseUrl] = useState("https://example.com/pricing");
  const [utmSource, setUtmSource] = useState("newsletter");
  const [utmMedium, setUtmMedium] = useState("email");
  const [utmCampaign, setUtmCampaign] = useState("spring_launch");
  const [utmTerm, setUtmTerm] = useState("");
  const [utmContent, setUtmContent] = useState("header_cta");

  // vCard QR
  const [firstName, setFirstName] = useState("Ada");
  const [lastName, setLastName] = useState("Lovelace");
  const [org, setOrg] = useState("Analytical Engines Ltd");
  const [title, setTitle] = useState("Principal Engineer");
  const [phone, setPhone] = useState("+1-555-019-2834");
  const [email, setEmail] = useState("ada@example.com");
  const [website, setWebsite] = useState("https://example.com");
  const [address, setAddress] = useState("10 Downing Ave, London");
  const [qrPngUrl, setQrPngUrl] = useState("");
  const [qrSvgStr, setQrSvgStr] = useState("");

  // Barcode Generator
  const initialBarcodeFormat: BarcodeFormat =
    tool.slug === "ean-barcode" ? "EAN13" : tool.slug === "upc-barcode" ? "UPCA" : "CODE128";
  const [barcodeFormat, setBarcodeFormat] = useState<BarcodeFormat>(initialBarcodeFormat);
  const [barcodeValue, setBarcodeValue] = useState(
    initialBarcodeFormat === "EAN13" ? "400638133393" : initialBarcodeFormat === "UPCA" ? "03600029145" : "ALLKIT-2026",
  );
  const [barHeight, setBarHeight] = useState(90);
  const [showBarcodeText, setShowBarcodeText] = useState(true);

  // Signature Extractor
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [sigSourceUrl, setSigSourceUrl] = useState("");
  const [sigOutputUrl, setSigOutputUrl] = useState("");
  const [sigDims, setSigDims] = useState<{ w: number; h: number } | null>(null);
  const [threshold, setThreshold] = useState(175);
  const [inkColor, setInkColor] = useState<"original" | "black" | "navy" | "blue">("black");
  const [autoTrim, setAutoTrim] = useState(true);
  const [sigError, setSigError] = useState("");

  useEffect(() => {
    return () => {
      if (sigSourceUrl.startsWith("blob:")) URL.revokeObjectURL(sigSourceUrl);
    };
  }, [sigSourceUrl]);

  const copyText = async (text: string) => {
    await copyToClipboard(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  // Amount / Number words computation
  const wordsResult = useMemo(() => {
    if (tool.slug !== "amount-in-words" && tool.slug !== "number-to-words") return null;
    const n = Number(numVal);
    try {
      if (tool.slug === "number-to-words") {
        return { main: numberToWords(n), secondary: "" };
      }
      const res = amountInWords(n, currency);
      return { main: res.fullWords, secondary: res.chequeFormat };
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Enter a valid number." };
    }
  }, [tool.slug, numVal, currency]);

  // UTM Builder computation
  const utmResult = useMemo(() => {
    if (tool.slug !== "utm-builder") return null;
    try {
      return {
        url: buildUtmUrl({
          baseUrl,
          source: utmSource,
          medium: utmMedium,
          campaign: utmCampaign,
          term: utmTerm,
          content: utmContent,
        }),
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Invalid URL." };
    }
  }, [tool.slug, baseUrl, utmSource, utmMedium, utmCampaign, utmTerm, utmContent]);

  // vCard payload + async QR code rendering
  const vcardState = useMemo(() => {
    if (tool.slug !== "vcard-qr") return null;
    try {
      return {
        payload: buildVCardPayload({
          firstName,
          lastName,
          organization: org,
          title,
          phone,
          email,
          website,
          address,
        }),
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Enter contact details." };
    }
  }, [tool.slug, firstName, lastName, org, title, phone, email, website, address]);

  useEffect(() => {
    if (tool.slug !== "vcard-qr" || !vcardState || !("payload" in vcardState) || !vcardState.payload) return;
    let active = true;
    const payload = vcardState.payload;
    Promise.all([
      QRCode.toDataURL(payload, { width: 320, margin: 2 }),
      QRCode.toString(payload, { type: "svg", margin: 2 }),
    ])
      .then(([png, svg]) => {
        if (!active) return;
        setQrPngUrl(png);
        setQrSvgStr(svg);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [tool.slug, vcardState]);

  // Barcode computation
  const barcodeResult = useMemo(() => {
    if (tool.slug !== "barcode-generator" && tool.slug !== "ean-barcode" && tool.slug !== "upc-barcode") return null;
    try {
      const encoded = encodeBarcode(barcodeValue, barcodeFormat);
      const svg = renderBarcodeSvg(encoded, { height: barHeight, showText: showBarcodeText });
      return { encoded, svg };
    } catch (err) {
      return { error: err instanceof Error ? err.message : "Invalid barcode value." };
    }
  }, [tool.slug, barcodeValue, barcodeFormat, barHeight, showBarcodeText]);

  // Signature Extractor processing effect
  useEffect(() => {
    if (tool.slug !== "signature-extractor" || !sigSourceUrl) return;
    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imgData.data;

      let minX = canvas.width, minY = canvas.height, maxX = 0, maxY = 0;
      const inkRgb =
        inkColor === "black"
          ? [12, 12, 16]
          : inkColor === "navy"
            ? [18, 42, 92]
            : inkColor === "blue"
              ? [29, 78, 216]
              : null;

      for (let y = 0; y < canvas.height; y++) {
        for (let x = 0; x < canvas.width; x++) {
          const i = (y * canvas.width + x) * 4;
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (lum >= threshold) {
            data[i + 3] = 0;
          } else {
            // Smooth alpha feathering near threshold for crisp anti-aliased strokes
            const strength = Math.min(1, (threshold - lum) / 45);
            data[i + 3] = Math.round(strength * 255);
            if (inkRgb) {
              data[i] = inkRgb[0];
              data[i + 1] = inkRgb[1];
              data[i + 2] = inkRgb[2];
            }
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      ctx.putImageData(imgData, 0, 0);

      let outCanvas = canvas;
      if (autoTrim && maxX > minX && maxY > minY) {
        const pad = 16;
        const tx = Math.max(0, minX - pad);
        const ty = Math.max(0, minY - pad);
        const tw = Math.min(canvas.width - tx, maxX - minX + pad * 2);
        const th = Math.min(canvas.height - ty, maxY - minY + pad * 2);
        outCanvas = document.createElement("canvas");
        outCanvas.width = tw;
        outCanvas.height = th;
        outCanvas.getContext("2d")?.drawImage(canvas, tx, ty, tw, th, 0, 0, tw, th);
      }

      setSigDims({ w: outCanvas.width, h: outCanvas.height });
      setSigOutputUrl(outCanvas.toDataURL("image/png"));
    };
    img.src = sigSourceUrl;
    return () => {
      cancelled = true;
    };
  }, [tool.slug, sigSourceUrl, threshold, inkColor, autoTrim]);

  const loadSampleSignature = () => {
    setSigError("");
    const c = document.createElement("canvas");
    c.width = 560;
    c.height = 220;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    // Simulated off-white paper background with subtle grain
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(65, 145);
    ctx.bezierCurveTo(95, 45, 145, 40, 155, 140);
    ctx.moveTo(85, 110);
    ctx.quadraticCurveTo(135, 95, 185, 115);
    ctx.bezierCurveTo(215, 70, 235, 145, 275, 105);
    ctx.bezierCurveTo(305, 75, 320, 145, 365, 100);
    ctx.bezierCurveTo(405, 65, 425, 145, 485, 112);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(90, 162);
    ctx.quadraticCurveTo(275, 148, 465, 156);
    ctx.stroke();
    setSigSourceUrl(c.toDataURL("image/png"));
  };

  const downloadBarcodePng = () => {
    if (!barcodeResult || !("svg" in barcodeResult) || !barcodeResult.svg) return;
    const svgBlob = new Blob([barcodeResult.svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = img.width * 2;
      c.height = img.height * 2;
      const ctx = c.getContext("2d");
      if (ctx) {
        ctx.scale(2, 2);
        ctx.drawImage(img, 0, 0);
        c.toBlob((b) => {
          if (b) downloadBlob(b, `barcode-${barcodeResult.encoded.value}.png`);
        }, "image/png");
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      {/* Amount in Words / Number to Words */}
      {(tool.slug === "amount-in-words" || tool.slug === "number-to-words") && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              {tool.slug === "amount-in-words" ? "Amount" : "Number"}
              <input
                type="number"
                step="0.01"
                value={numVal}
                onChange={(e) => setNumVal(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
            {tool.slug === "amount-in-words" && (
              <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                Currency
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                  {Object.entries(CURRENCY_NAMES).map(([code, m]) => (
                    <option key={code} value={code}>{code} ({m.major[1]})</option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {wordsResult && "error" in wordsResult && wordsResult.error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{wordsResult.error}</p>
          ) : wordsResult && "main" in wordsResult && wordsResult.main ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
                <p className="text-xs font-semibold text-zinc-500">Full Words</p>
                <p className="mt-1 text-lg font-bold text-zinc-950 dark:text-white">{wordsResult.main}</p>
                <button type="button" onClick={() => copyText(wordsResult.main!)} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900">
                  {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
                </button>
              </div>
              {wordsResult.secondary && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900/60 dark:bg-blue-950/30">
                  <p className="text-xs font-semibold text-blue-700 dark:text-blue-300">Cheque Writer Format</p>
                  <p className="mt-1 font-mono text-base font-bold text-zinc-950 dark:text-white">{wordsResult.secondary}</p>
                  <button type="button" onClick={() => copyText(wordsResult.secondary!)} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold dark:border-blue-800 dark:bg-zinc-900">
                    <Copy size={13} /> Copy Cheque Text
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* UTM Link Builder */}
      {tool.slug === "utm-builder" && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-zinc-600 sm:col-span-2 dark:text-zinc-400">
              Destination URL
              <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://example.com/landing" className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Campaign Source (utm_source)
              <input value={utmSource} onChange={(e) => setUtmSource(e.target.value)} placeholder="google, newsletter, linkedin" className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Campaign Medium (utm_medium)
              <input value={utmMedium} onChange={(e) => setUtmMedium(e.target.value)} placeholder="cpc, email, social" className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Campaign Name (utm_campaign)
              <input value={utmCampaign} onChange={(e) => setUtmCampaign(e.target.value)} placeholder="spring_sale" className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Campaign Content (utm_content)
              <input value={utmContent} onChange={(e) => setUtmContent(e.target.value)} placeholder="hero_button" className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 sm:col-span-2 dark:text-zinc-400">
              Campaign Term (utm_term, optional)
              <input value={utmTerm} onChange={(e) => setUtmTerm(e.target.value)} placeholder="paid keyword" className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
          </div>
          {utmResult && "error" in utmResult && utmResult.error ? (
            <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{utmResult.error}</p>
          ) : utmResult && "url" in utmResult && utmResult.url ? (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <p className="text-xs font-semibold text-zinc-500">Generated Campaign URL</p>
              <p className="mt-1 break-all font-mono text-sm text-zinc-950 dark:text-white">{utmResult.url}</p>
              <button type="button" onClick={() => copyText(utmResult.url!)} className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg bg-zinc-950 px-4 text-xs font-semibold text-white dark:bg-white dark:text-zinc-950">
                {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? "Copied URL" : "Copy Tagged URL"}
              </button>
            </div>
          ) : null}
        </div>
      )}

      {/* vCard QR Code */}
      {tool.slug === "vcard-qr" && (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              First Name
              <input value={firstName} onChange={(e) => setFirstName(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Last Name
              <input value={lastName} onChange={(e) => setLastName(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Organization
              <input value={org} onChange={(e) => setOrg(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Job Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Phone
              <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 sm:col-span-2 dark:text-zinc-400">
              Website
              <input value={website} onChange={(e) => setWebsite(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 sm:col-span-2 dark:text-zinc-400">
              Address
              <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
          </div>

          <div className="flex flex-col items-center justify-center rounded-xl border border-zinc-200 bg-zinc-50 p-5 lg:col-span-2 dark:border-zinc-800 dark:bg-zinc-950">
            {vcardState && "error" in vcardState && vcardState.error ? (
              <p className="text-sm text-red-600">{vcardState.error}</p>
            ) : (
              <>
                {qrPngUrl && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={qrPngUrl} alt="Scannable vCard Contact QR Code" data-testid="vcard-qr-img" className="size-56 rounded-lg border border-zinc-200 bg-white p-2" />
                )}
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {qrPngUrl && (
                    <a href={qrPngUrl} download={`${firstName || "contact"}-vcard-qr.png`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 text-xs font-semibold text-white dark:bg-white dark:text-zinc-950">
                      <Download size={13} /> PNG
                    </a>
                  )}
                  {qrSvgStr && (
                    <button type="button" onClick={() => downloadBlob(new Blob([qrSvgStr], { type: "image/svg+xml" }), `${firstName || "contact"}-vcard-qr.svg`)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900">
                      <Download size={13} /> SVG
                    </button>
                  )}
                  {vcardState && "payload" in vcardState && vcardState.payload && (
                    <button type="button" onClick={() => downloadBlob(new Blob([vcardState.payload], { type: "text/vcard" }), `${firstName || "contact"}.vcf`)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3.5 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900">
                      <Download size={13} /> .VCF
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Barcode Generator (Code 128B, EAN-13, UPC-A) */}
      {(tool.slug === "barcode-generator" || tool.slug === "ean-barcode" || tool.slug === "upc-barcode") && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Symbology
              <select
                value={barcodeFormat}
                onChange={(e) => {
                  const next = e.target.value as BarcodeFormat;
                  setBarcodeFormat(next);
                  setBarcodeValue(next === "EAN13" ? "400638133393" : next === "UPCA" ? "03600029145" : "ALLKIT-2026");
                }}
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="CODE128">Code 128B (Alphanumeric)</option>
                <option value="EAN13">EAN-13 (12 or 13 digits)</option>
                <option value="UPCA">UPC-A (11 or 12 digits)</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Barcode Value
              <input value={barcodeValue} onChange={(e) => setBarcodeValue(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Bar Height: <span className="font-mono text-zinc-950 dark:text-white">{barHeight}px</span>
              <input type="range" min={50} max={160} value={barHeight} onChange={(e) => setBarHeight(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
            <input type="checkbox" checked={showBarcodeText} onChange={(e) => setShowBarcodeText(e.target.checked)} className="size-4 accent-blue-600" />
            Show human-readable text below bars
          </label>

          {barcodeResult && "error" in barcodeResult && barcodeResult.error ? (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> {barcodeResult.error}
            </p>
          ) : barcodeResult && "svg" in barcodeResult && barcodeResult.svg && barcodeResult.encoded ? (
            <div className="flex flex-col items-center rounded-xl border border-zinc-200 bg-zinc-50 p-6 dark:border-zinc-800 dark:bg-zinc-950">
              <div
                data-testid="barcode-preview"
                className="max-w-full overflow-x-auto rounded-lg border border-zinc-200 bg-white p-3"
                dangerouslySetInnerHTML={{ __html: barcodeResult.svg }}
              />
              <p className="mt-3 font-mono text-xs text-zinc-500">
                Encoded: <strong>{barcodeResult.encoded.value}</strong> · Check digit/code: <strong>{barcodeResult.encoded.checkDigit}</strong>
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={downloadBarcodePng} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-zinc-950 px-4 text-xs font-semibold text-white dark:bg-white dark:text-zinc-950">
                  <Download size={13} /> Download PNG
                </button>
                <button type="button" onClick={() => downloadBlob(new Blob([barcodeResult.svg!], { type: "image/svg+xml" }), `barcode-${barcodeResult.encoded!.value}.svg`)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900">
                  <Download size={13} /> Download SVG
                </button>
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Signature Extractor */}
      {tool.slug === "signature-extractor" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Upload a scanned or photographed signature</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadSampleSignature}
                className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
              >
                <Sparkles size={13} /> Load sample signature
              </button>
              <button
                type="button"
                onClick={() => {
                  setSigSourceUrl("");
                  setSigOutputUrl("");
                  setSigDims(null);
                  setSigError("");
                }}
                className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <RotateCcw size={13} /> Reset
              </button>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (!file.type.startsWith("image/")) {
                setSigError("Select an image file (PNG, JPEG, WebP).");
                return;
              }
              setSigError("");
              setSigSourceUrl(URL.createObjectURL(file));
            }}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-28 w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 text-zinc-600 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
          >
            <Upload size={20} />
            <span className="mt-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {sigSourceUrl ? "Replace signature image" : "Click to upload a photo of your signature on paper"}
            </span>
            <span className="mt-0.5 text-xs text-zinc-500">Removes paper background into a clean transparent PNG</span>
          </button>

          {sigError && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{sigError}</p>}

          {sigOutputUrl && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Background threshold: <span className="font-mono text-zinc-950 dark:text-white">{threshold}</span>
                  <input type="range" min={80} max={240} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} className="mt-2 w-full accent-blue-600" />
                </label>
                <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Ink Color
                  <select value={inkColor} onChange={(e) => setInkColor(e.target.value as typeof inkColor)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                    <option value="black">Pure Black Ink</option>
                    <option value="navy">Executive Navy</option>
                    <option value="blue">Ballpoint Blue</option>
                    <option value="original">Preserve Original Ink</option>
                  </select>
                </label>
                <label className="flex items-center gap-2 self-end pb-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  <input type="checkbox" checked={autoTrim} onChange={(e) => setAutoTrim(e.target.checked)} className="size-4 accent-blue-600" />
                  Auto-crop empty margins
                </label>
              </div>

              <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800" style={{ backgroundImage: "repeating-conic-gradient(#e4e4e7 0% 25%, #ffffff 0% 50%)", backgroundSize: "16px 16px" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={sigOutputUrl} alt="Extracted transparent signature" data-testid="signature-output" className="mx-auto max-h-48 object-contain" />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-xs text-zinc-500">
                  Transparent PNG {sigDims ? `· ${sigDims.w}×${sigDims.h} px` : ""}
                </span>
                <a
                  href={sigOutputUrl}
                  download="signature-transparent.png"
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
                >
                  <Download size={15} /> Download Transparent PNG
                </a>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
