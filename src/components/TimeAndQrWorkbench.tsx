"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import jsQR from "jsqr";
import QRCode from "qrcode";
import { Camera, Check, CheckCircle2, Copy, QrCode, RefreshCw, Upload, X } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  addSubtractDays,
  countWorkingDays,
  evaluateDurationSum,
  formatInTimeZone,
  formatRelativeTime,
  formatSecondsToHms,
  generateRandomNames,
  getIsoWeekInfo,
  hslToHexAndRgb,
  parseDurationToSeconds,
  WORLD_TIMEZONES,
} from "@/lib/engines/time-generators";

export const TIME_QR_SLUGS = new Set([
  "time-calculator",
  "timezone-converter",
  "world-clock",
  "week-number",
  "relative-time",
  "duration-calculator",
  "working-days",
  "add-days",
  "random-color",
  "random-name",
  "qr-scanner",
]);

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const TEXTAREA_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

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

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="text-[11px] text-zinc-500">{label}</div>
      <div className="mt-1 break-all font-mono text-base font-bold text-zinc-950 dark:text-white">{value}</div>
    </div>
  );
}

export default function TimeAndQrWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "time-calculator":
      return <TimeCalculatorTool />;
    case "duration-calculator":
      return <DurationCalculatorTool />;
    case "timezone-converter":
      return <TimezoneConverterTool />;
    case "world-clock":
      return <WorldClockTool />;
    case "week-number":
      return <WeekNumberTool />;
    case "relative-time":
      return <RelativeTimeTool />;
    case "working-days":
      return <WorkingDaysTool />;
    case "add-days":
      return <AddDaysTool />;
    case "random-color":
      return <RandomColorTool />;
    case "random-name":
      return <RandomNameTool />;
    case "qr-scanner":
      return <QrScannerTool />;
    default:
      return null;
  }
}

function TimeCalculatorTool() {
  const [a, setA] = useState("02:45:30");
  const [op, setOp] = useState<"+" | "-">("+");
  const [b, setB] = useState("01:35:45");

  const pa = useMemo(() => parseDurationToSeconds(a), [a]);
  const pb = useMemo(() => parseDurationToSeconds(b), [b]);
  const totalSec = op === "+" ? pa.seconds + pb.seconds : pa.seconds - pb.seconds;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input type="text" value={a} onChange={(e) => setA(e.target.value)} className={`${INPUT_CLS} font-mono`} placeholder="HH:MM:SS" />
        <select value={op} onChange={(e) => setOp(e.target.value as "+" | "-")} className={`${INPUT_CLS} font-mono font-bold`}>
          <option value="+">+ Add</option>
          <option value="-">− Subtract</option>
        </select>
        <input type="text" value={b} onChange={(e) => setB(e.target.value)} className={`${INPUT_CLS} font-mono`} placeholder="HH:MM:SS" />
      </div>
      {(pa.error || pb.error) ? (
        <div className="text-xs text-red-600">{pa.error || pb.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="HH:MM:SS Result" value={formatSecondsToHms(totalSec)} />
          <StatCard label="Total Minutes" value={(totalSec / 60).toFixed(2)} />
          <StatCard label="Total Seconds" value={totalSec.toLocaleString()} />
        </div>
      )}
    </div>
  );
}

function DurationCalculatorTool() {
  const [input, setInput] = useState("1h 30m\n2:20:00\n45m 15s");
  const res = useMemo(() => evaluateDurationSum(input), [input]);

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-zinc-500">Durations (one per line or separated by &apos;+&apos;)</label>
        <textarea rows={5} value={input} onChange={(e) => setInput(e.target.value)} className={TEXTAREA_CLS} />
      </div>
      {res.error ? (
        <div className="text-xs text-red-600">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-4">
          <StatCard label="Total (HH:MM:SS)" value={res.hms} />
          <StatCard label="ISO 8601 Duration" value={res.iso8601} />
          <StatCard label="Decimal Hours" value={(res.totalSeconds / 3600).toFixed(3)} />
          <StatCard label="Total Seconds" value={res.totalSeconds.toLocaleString()} />
        </div>
      )}
    </div>
  );
}

function TimezoneConverterTool() {
  const [isoLocal, setIsoLocal] = useState("2026-12-07T15:00");
  const parsed = useMemo(() => {
    const dt = new Date(isoLocal);
    return Number.isNaN(dt.getTime()) ? new Date() : dt;
  }, [isoLocal]);

  return (
    <div className="space-y-4">
      <label className="block max-w-xs space-y-1 text-xs text-zinc-500">
        Reference Date &amp; Time (Local)
        <input type="datetime-local" value={isoLocal} onChange={(e) => setIsoLocal(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {WORLD_TIMEZONES.map((z) => {
          const f = formatInTimeZone(parsed, z.tz);
          return (
            <div key={z.tz} className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">{z.city}</span>
                <span className="font-mono text-[10px] text-zinc-400">{z.tz}</span>
              </div>
              <div className="mt-1 font-mono text-lg font-bold">{f.time}</div>
              <div className="text-xs text-zinc-500">{f.dateStr}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function WorldClockTool() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const init = window.setTimeout(() => setNow(new Date()), 0);
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(id);
    };
  }, []);

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {WORLD_TIMEZONES.map((z) => {
        const f = now ? formatInTimeZone(now, z.tz) : { time: "--:--:--", dateStr: "Loading local clock…" };
        return (
          <div key={z.tz} className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">{z.city}</span>
              <span className="font-mono text-[10px] text-zinc-400">{z.tz}</span>
            </div>
            <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight">{f.time}</div>
            <div className="mt-0.5 text-xs text-zinc-500">{f.dateStr}</div>
          </div>
        );
      })}
    </div>
  );
}

function WeekNumberTool() {
  const [dateStr, setDateStr] = useState("2026-12-07");
  const info = useMemo(() => getIsoWeekInfo(dateStr), [dateStr]);

  return (
    <div className="space-y-4">
      <input type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className={`${INPUT_CLS} font-mono`} />
      {info.error ? (
        <div className="text-xs text-red-600">{info.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-4">
          <StatCard label="ISO Week Number" value={`W${String(info.isoWeek).padStart(2, "0")} (${info.isoYear})`} />
          <StatCard label="Day of Year" value={`Day ${info.dayOfYear}`} />
          <StatCard label="Week Range (Mon–Sun)" value={`${info.weekStart} → ${info.weekEnd}`} />
          <StatCard label="Calendar Quarter" value={`Q${info.quarter}`} />
        </div>
      )}
    </div>
  );
}

function RelativeTimeTool() {
  const [isoLocal, setIsoLocal] = useState("2026-12-25T09:00");
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const init = window.setTimeout(() => setNow(new Date()), 0);
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(id);
    };
  }, []);

  const target = useMemo(() => new Date(isoLocal), [isoLocal]);
  const valid = !Number.isNaN(target.getTime());
  const rel = !valid ? "Invalid date" : now ? formatRelativeTime(target, now) : "—";

  return (
    <div className="space-y-4">
      <input type="datetime-local" value={isoLocal} onChange={(e) => setIsoLocal(e.target.value)} className={`${INPUT_CLS} font-mono`} />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Relative Time" value={rel} />
        <StatCard label="ISO 8601 (UTC)" value={valid ? target.toISOString() : "—"} />
        <StatCard label="Unix Timestamp (s)" value={valid ? Math.floor(target.getTime() / 1000) : "—"} />
      </div>
    </div>
  );
}

function WorkingDaysTool() {
  const [start, setStart] = useState("2026-12-01");
  const [end, setEnd] = useState("2026-12-31");
  const [holidays, setHolidays] = useState("2026-12-25");
  const res = useMemo(() => countWorkingDays(start, end, holidays), [start, end, holidays]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">Start Date<input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">End Date<input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Holidays (YYYY-MM-DD)<input type="text" value={holidays} onChange={(e) => setHolidays(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard label="Working Days" value={res.workingDays} />
        <StatCard label="Total Calendar Days" value={res.calendarDays} />
        <StatCard label="Weekend Days" value={res.weekendDays} />
        <StatCard label="Skipped Holidays" value={res.skippedHolidays} />
      </div>
    </div>
  );
}

function AddDaysTool() {
  const [base, setBase] = useState("2026-12-07");
  const [delta, setDelta] = useState(30);
  const [businessOnly, setBusinessOnly] = useState(false);
  const res = useMemo(() => addSubtractDays(base, delta, businessOnly), [base, delta, businessOnly]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input type="date" value={base} onChange={(e) => setBase(e.target.value)} className={`${INPUT_CLS} font-mono`} />
        <input type="number" value={delta} onChange={(e) => setDelta(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-28 font-mono`} />
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={businessOnly} onChange={(e) => setBusinessOnly(e.target.checked)} /> Business days only
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard label="Result Date" value={res.resultDate || res.error || "—"} />
        <StatCard label="Day of Week" value={res.weekday || "—"} />
      </div>
    </div>
  );
}

function generateRandomColorPalette(seed: number) {
  let s = (seed * 2654435761) >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Array.from({ length: 6 }, () => hslToHexAndRgb(next() * 360, 55 + next() * 35, 35 + next() * 35));
}

function RandomColorTool() {
  const [seed, setSeed] = useState(1);
  const colors = useMemo(() => generateRandomColorPalette(seed), [seed]);

  return (
    <div className="space-y-4">
      <button type="button" onClick={() => setSeed((n) => n + 1)} className={PRIMARY_BTN}>
        <RefreshCw className="h-4 w-4" /> Generate Random Colors
      </button>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {colors.map((c, i) => (
          <div key={i} className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <div className="h-24 w-full" style={{ backgroundColor: c.hex }} />
            <div className="space-y-1 p-3 font-mono text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold">{c.hex}</span>
                <CopyButton text={c.hex} />
              </div>
              <div className="text-zinc-500">{c.rgb}</div>
              <div className="text-zinc-500">{c.hsl}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function RandomNameTool() {
  const [count, setCount] = useState(10);
  const [seed, setSeed] = useState(2026);
  const names = useMemo(() => generateRandomNames(count, seed), [count, seed]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input type="number" min={1} max={100} value={count} onChange={(e) => setCount(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} className={`${INPUT_CLS} w-24 font-mono`} />
        <button type="button" onClick={() => setSeed((s) => s + 17)} className={PRIMARY_BTN}>
          <RefreshCw className="h-4 w-4" /> Regenerate
        </button>
        <CopyButton text={names.map((n) => `${n.fullName} (@${n.username})`).join("\n")} label="Copy All" />
      </div>
      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2">Full Name</th>
              <th className="px-3 py-2">Username</th>
              <th className="px-3 py-2">Test Email</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
            {names.map((n, i) => (
              <tr key={i} className="bg-white dark:bg-zinc-950">
                <td className="px-3 py-2 font-sans font-semibold">{n.fullName}</td>
                <td className="px-3 py-2 text-blue-700 dark:text-blue-400">@{n.username}</td>
                <td className="px-3 py-2 text-zinc-500">{n.email}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function QrScannerTool() {
  const [decoded, setDecoded] = useState("");
  const [error, setError] = useState("");
  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const decodeDataUrl = (url: string) => {
    setError("");
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0);
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const res = jsQR(imageData.data, imageData.width, imageData.height);
      if (res?.data) setDecoded(res.data);
      else {
        setDecoded("");
        setError("No QR code detected in that image. Try a sharper or uncropped QR code.");
      }
    };
    img.src = url;
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const startCamera = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      setError("Camera access was denied or unavailable. Upload a QR image instead.");
    }
  };

  useEffect(() => {
    if (!cameraActive) return;
    const id = window.setInterval(() => {
      const v = videoRef.current;
      if (!v || v.readyState < 2 || v.videoWidth === 0) return;
      const canvas = document.createElement("canvas");
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(v, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const res = jsQR(data.data, data.width, data.height);
      if (res?.data) {
        setDecoded(res.data);
        stopCamera();
      }
    }, 350);
    return () => window.clearInterval(id);
  }, [cameraActive]);

  useEffect(() => () => stopCamera(), []);

  const testSampleQr = async () => {
    const dataUrl = await QRCode.toDataURL("https://allkit.dev/tools/qr-scanner?local=true", { width: 280, margin: 2 });
    decodeDataUrl(dataUrl);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${PRIMARY_BTN} cursor-pointer`}>
          <Upload className="h-4 w-4" /> Scan QR Image
          <input
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              const reader = new FileReader();
              reader.onload = () => typeof reader.result === "string" && decodeDataUrl(reader.result);
              reader.readAsDataURL(f);
            }}
          />
        </label>
        {!cameraActive ? (
          <button type="button" onClick={startCamera} className={SECONDARY_BTN}>
            <Camera className="h-3.5 w-3.5" /> Use Camera
          </button>
        ) : (
          <button type="button" onClick={stopCamera} className={SECONDARY_BTN}>
            <X className="h-3.5 w-3.5" /> Stop Camera
          </button>
        )}
        <button type="button" onClick={testSampleQr} className={SECONDARY_BTN}>
          <QrCode className="h-3.5 w-3.5" /> Test with Sample QR
        </button>
      </div>

      {cameraActive && (
        <video ref={videoRef} playsInline muted className="max-h-72 w-full rounded-xl border border-zinc-200 bg-black object-contain dark:border-zinc-800" />
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}

      {decoded ? (
        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" /> QR Code Decoded
            </span>
            <CopyButton text={decoded} label="Copy Payload" />
          </div>
          <pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-all rounded-lg bg-white p-3 font-mono text-xs text-zinc-900 dark:bg-zinc-900 dark:text-zinc-100">
            {decoded}
          </pre>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-xs text-zinc-500 dark:border-zinc-700">
          Upload any QR screenshot/photo, scan with your webcam, or click &quot;Test with Sample QR&quot; to verify local jsQR decoding.
        </div>
      )}
    </div>
  );
}
