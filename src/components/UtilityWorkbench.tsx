"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, Copy, Download, Pause, Play, RotateCcw } from "lucide-react";
import QRCode from "qrcode";
import type { Tool } from "@/lib/tools";
import { copyToClipboard } from "@/lib/clipboard";
import {
  UNIT_DEFINITIONS,
  type UnitDomain,
  type CalcResult,
  calculateAge,
  calculateAspectRatio,
  calculateBmi,
  calculateCompoundInterest,
  calculateDateDifference,
  calculateDiscount,
  calculateLoanEmi,
  calculatePercentage,
  calculatePercentageChange,
  calculateProfitMargin,
  checkPrime,
  computeGcdLcm,
  convertUnit,
  formatWifiQrPayload,
  fromRomanNumeral,
  toRomanNumeral,
} from "@/lib/engines/utilities";

const UNIT_SLUG_MAP: Record<string, UnitDomain> = {
  "unit-converter": "length",
  "length-converter": "length",
  "weight-converter": "weight",
  "temperature-converter": "temperature",
  "speed-converter": "speed",
  "area-converter": "area",
  "volume-converter": "volume",
  "bytes-converter": "bytes",
};

function downloadDataUrl(url: string, filename: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
}

export default function UtilityWorkbench({ tool }: { tool: Tool }) {
  const [copied, setCopied] = useState(false);

  // --- QR Code / WiFi QR ---
  const [qrText, setQrText] = useState("https://allkit.dev");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPass, setWifiPass] = useState("");
  const [wifiEnc, setWifiEnc] = useState<"WPA" | "WEP" | "nopass">("WPA");
  const [qrSize, setQrSize] = useState(320);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [qrSvg, setQrSvg] = useState("");
  const [qrError, setQrError] = useState("");

  const qrPayload = tool.slug === "wifi-qr"
    ? (wifiSsid.trim() ? formatWifiQrPayload(wifiSsid.trim(), wifiPass, wifiEnc) : "")
    : qrText.trim();

  useEffect(() => {
    if ((tool.slug !== "qr-generator" && tool.slug !== "wifi-qr") || !qrPayload) return;
    let cancelled = false;
    Promise.all([
      QRCode.toDataURL(qrPayload, { width: qrSize, margin: 2 }),
      QRCode.toString(qrPayload, { type: "svg", margin: 2 }),
    ])
      .then(([png, svg]) => {
        if (!cancelled) {
          setQrDataUrl(png);
          setQrSvg(svg);
          setQrError("");
        }
      })
      .catch(() => {
        if (!cancelled) setQrError("Unable to generate QR code for this input.");
      });
    return () => { cancelled = true; };
  }, [tool.slug, qrPayload, qrSize]);

  // --- Timers (Pomodoro, Stopwatch, Countdown) ---
  const [timerMode, setTimerMode] = useState<"focus" | "short" | "long">("focus");
  const [secondsLeft, setSecondsLeft] = useState(tool.slug === "pomodoro-timer" ? 25 * 60 : 5 * 60);
  const [elapsedMs, setElapsedMs] = useState(0);
  const elapsedRef = useRef(0);
  elapsedRef.current = elapsedMs;
  const [running, setRunning] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(5);

  useEffect(() => {
    if (!running) return;
    if (tool.slug === "stopwatch") {
      const start = Date.now() - elapsedRef.current;
      const id = window.setInterval(() => setElapsedMs(Date.now() - start), 50);
      return () => window.clearInterval(id);
    }
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, tool.slug]);

  // --- Unit Converter ---
  const initialDomain: UnitDomain = UNIT_SLUG_MAP[tool.slug] || "length";
  const [domain, setDomain] = useState<UnitDomain>(initialDomain);
  const [unitValue, setUnitValue] = useState("1");
  const [fromUnit, setFromUnit] = useState(UNIT_DEFINITIONS[initialDomain][0].id);
  const [toUnit, setToUnit] = useState(UNIT_DEFINITIONS[initialDomain][1].id);

  // --- Random / Dice / Picker ---
  const [randMin, setRandMin] = useState("1");
  const [randMax, setRandMax] = useState("100");
  const [diceSides, setDiceSides] = useState(6);
  const [diceCount, setDiceCount] = useState(2);
  const [pickerList, setPickerList] = useState("Option A\nOption B\nOption C");
  const [randResult, setRandResult] = useState("");

  // --- Calculators ---
  const [valA, setValA] = useState("");
  const [valB, setValB] = useState("");
  const [valC, setValC] = useState("10");
  const [dateA, setDateA] = useState("");
  const [dateB, setDateB] = useState("");
  const [calcResult, setCalcResult] = useState<CalcResult | null>(null);
  const [romanInput, setRomanInput] = useState("2026");
  const [romanResult, setRomanResult] = useState<{ output: string; error?: string } | null>(null);

  const copyText = async (value: string) => {
    await copyToClipboard(value);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  // 1. QR & WiFi QR
  if (tool.slug === "qr-generator" || tool.slug === "wifi-qr") {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="grid md:grid-cols-2">
          <div className="space-y-4 border-b border-zinc-200 p-5 dark:border-zinc-800 md:border-b-0 md:border-r sm:p-6">
            {tool.slug === "wifi-qr" ? (
              <>
                <label className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  Network name (SSID)
                  <input value={wifiSsid} onChange={(e) => setWifiSsid(e.target.value)} placeholder="MyHomeWiFi" className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
                </label>
                <label className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                  Encryption
                  <select value={wifiEnc} onChange={(e) => setWifiEnc(e.target.value as "WPA" | "WEP" | "nopass")} className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                    <option value="WPA">WPA / WPA2 / WPA3</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">Open (no password)</option>
                  </select>
                </label>
                {wifiEnc !== "nopass" && (
                  <label className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                    Password
                    <input value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} placeholder="Network password" className="mt-1.5 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
                  </label>
                )}
              </>
            ) : (
              <label className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                URL or text to encode
                <textarea
                  value={qrText}
                  onChange={(e) => setQrText(e.target.value)}
                  placeholder="https://example.com"
                  className="mt-1.5 h-36 w-full resize-none rounded-lg border border-zinc-200 bg-zinc-50 p-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            )}
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Export size: {qrSize} × {qrSize} px
              <input type="range" min={160} max={640} step={32} value={qrSize} onChange={(e) => setQrSize(Number(e.target.value))} className="mt-2 w-full" />
            </label>
            <button
              type="button"
              onClick={() => { setQrText(""); setWifiSsid(""); setWifiPass(""); }}
              className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              <RotateCcw size={13} /> Clear input
            </button>
          </div>
          <div className="flex flex-col items-center justify-center p-5 sm:p-6">
            {qrError && <p className="mb-3 text-sm text-red-600 dark:text-red-400">{qrError}</p>}
            {qrPayload && qrDataUrl ? (
              <>
                <div className="rounded-2xl border border-zinc-200 bg-white p-4">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrDataUrl} alt="Generated QR code" className="size-56 object-contain" />
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => downloadDataUrl(qrDataUrl, `${tool.slug}.png`)}
                    className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <Download size={14} /> Download PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const url = URL.createObjectURL(new Blob([qrSvg], { type: "image/svg+xml" }));
                      downloadDataUrl(url, `${tool.slug}.svg`);
                      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                    }}
                    className="flex h-10 items-center gap-2 rounded-lg border border-zinc-200 px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                  >
                    <Download size={14} /> Download SVG
                  </button>
                </div>
              </>
            ) : (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Enter content on the left to generate a live QR code.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. Pomodoro / Stopwatch / Countdown Timer
  if (tool.slug === "pomodoro-timer" || tool.slug === "stopwatch" || tool.slug === "countdown-timer" || tool.slug === "timer") {
    const isStopwatch = tool.slug === "stopwatch";
    const mins = isStopwatch ? Math.floor(elapsedMs / 60000) : Math.floor(secondsLeft / 60);
    const secs = isStopwatch ? Math.floor((elapsedMs % 60000) / 1000) : secondsLeft % 60;
    const centis = Math.floor((elapsedMs % 1000) / 10);

    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        {tool.slug === "pomodoro-timer" && (
          <div className="mb-6 inline-flex rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800">
            {([
              { id: "focus", label: "Focus (25m)", secs: 25 * 60 },
              { id: "short", label: "Short Break (5m)", secs: 5 * 60 },
              { id: "long", label: "Long Break (15m)", secs: 15 * 60 },
            ] as const).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => { setRunning(false); setTimerMode(preset.id); setSecondsLeft(preset.secs); }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  timerMode === preset.id
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-950 dark:text-white"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        )}
        {(tool.slug === "countdown-timer" || tool.slug === "timer") && (
          <div className="mb-6 flex items-center justify-center gap-2">
            <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Minutes
              <input
                type="number"
                min={1}
                max={180}
                value={customMinutes}
                onChange={(e) => {
                  const m = Math.max(1, Number(e.target.value) || 1);
                  setCustomMinutes(m);
                  setRunning(false);
                  setSecondsLeft(m * 60);
                }}
                className="ml-2 h-9 w-20 rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-center font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
          </div>
        )}
        <div className="font-mono text-6xl font-bold tracking-tight tabular-nums text-zinc-950 dark:text-white sm:text-7xl">
          {String(mins).padStart(2, "0")}:{String(secs).padStart(2, "0")}
          {isStopwatch && <span className="text-3xl text-zinc-400">.{String(centis).padStart(2, "0")}</span>}
        </div>
        <div className="mt-7 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="flex h-11 items-center gap-2 rounded-lg bg-zinc-950 px-6 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {running ? <Pause size={16} /> : <Play size={16} />} {running ? "Pause" : "Start"}
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              if (isStopwatch) setElapsedMs(0);
              else if (tool.slug === "pomodoro-timer") setSecondsLeft(timerMode === "focus" ? 25 * 60 : timerMode === "short" ? 5 * 60 : 15 * 60);
              else setSecondsLeft(customMinutes * 60);
            }}
            className="flex h-11 items-center gap-2 rounded-lg border border-zinc-200 px-5 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <RotateCcw size={15} /> Reset
          </button>
        </div>
      </div>
    );
  }

  // 3. Unit Converters
  if (tool.slug in UNIT_SLUG_MAP) {
    const units = UNIT_DEFINITIONS[domain];
    const numeric = Number(unitValue);
    const converted = unitValue.trim() !== "" ? convertUnit(domain, numeric, fromUnit, toUnit) : {};
    const formatted = converted.value !== undefined ? Number(converted.value.toPrecision(8)).toString() : "";

    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        {tool.slug === "unit-converter" && (
          <div className="mb-5 flex flex-wrap gap-1.5">
            {(Object.keys(UNIT_DEFINITIONS) as UnitDomain[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDomain(d);
                  setFromUnit(UNIT_DEFINITIONS[d][0].id);
                  setToUnit(UNIT_DEFINITIONS[d][1].id);
                }}
                className={`h-9 rounded-lg px-3 text-xs font-semibold capitalize ${
                  domain === d
                    ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                    : "border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Value
            <input type="number" value={unitValue} onChange={(e) => setUnitValue(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
          </label>
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            From
            <select value={fromUnit} onChange={(e) => setFromUnit(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
              {units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            To
            <select value={toUnit} onChange={(e) => setToUnit(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
              {units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
          </label>
        </div>
        {converted.error ? (
          <p className="mt-4 text-sm text-red-600 dark:text-red-400">{converted.error}</p>
        ) : formatted && (
          <div className="mt-5 flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
            <div>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Converted result</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">
                {formatted} <span className="text-sm font-normal text-zinc-500">{units.find((u) => u.id === toUnit)?.label}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText(formatted)}
              className="flex h-9 items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 text-xs font-semibold dark:border-zinc-700 dark:bg-zinc-900"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
            </button>
          </div>
        )}
      </div>
    );
  }

  // 4. Randomizers (Random Number, Dice, Picker)
  if (tool.slug === "random-number" || tool.slug === "dice-roller" || tool.slug === "random-picker") {
    const runRandom = () => {
      if (tool.slug === "random-number") {
        const min = Math.ceil(Number(randMin));
        const max = Math.floor(Number(randMax));
        if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
          setRandResult("Error: Min must be less than or equal to Max.");
          return;
        }
        const arr = new Uint32Array(1);
        crypto.getRandomValues(arr);
        setRandResult(String(min + (arr[0] % (max - min + 1))));
      } else if (tool.slug === "dice-roller") {
        const arr = new Uint32Array(Math.max(1, Math.min(20, diceCount)));
        crypto.getRandomValues(arr);
        const rolls = Array.from(arr, (v) => (v % diceSides) + 1);
        setRandResult(`Rolls: ${rolls.join(", ")}\nTotal: ${rolls.reduce((a, b) => a + b, 0)}`);
      } else {
        const items = pickerList.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        if (!items.length) { setRandResult("Add at least one option."); return; }
        const arr = new Uint32Array(1);
        crypto.getRandomValues(arr);
        setRandResult(items[arr[0] % items.length]);
      }
    };

    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        {tool.slug === "random-number" && (
          <div className="grid grid-cols-2 gap-4">
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Min<input type="number" value={randMin} onChange={(e) => setRandMin(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 dark:border-zinc-700 dark:bg-zinc-950" /></label>
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Max<input type="number" value={randMax} onChange={(e) => setRandMax(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 dark:border-zinc-700 dark:bg-zinc-950" /></label>
          </div>
        )}
        {tool.slug === "dice-roller" && (
          <div className="grid grid-cols-2 gap-4">
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Dice count<input type="number" min={1} max={20} value={diceCount} onChange={(e) => setDiceCount(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 dark:border-zinc-700 dark:bg-zinc-950" /></label>
            <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">Sides<select value={diceSides} onChange={(e) => setDiceSides(Number(e.target.value))} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 dark:border-zinc-700 dark:bg-zinc-950">{[4, 6, 8, 10, 12, 20, 100].map((s) => <option key={s} value={s}>D{s}</option>)}</select></label>
          </div>
        )}
        {tool.slug === "random-picker" && (
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Items (one per line)
            <textarea value={pickerList} onChange={(e) => setPickerList(e.target.value)} className="mt-1.5 h-36 w-full rounded-lg border border-zinc-200 bg-zinc-50 p-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
          </label>
        )}
        <button type="button" onClick={runRandom} className="mt-4 h-11 rounded-lg bg-zinc-950 px-6 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200">
          {tool.slug === "dice-roller" ? "Roll dice" : tool.slug === "random-picker" ? "Pick winner" : "Generate"}
        </button>
        {randResult && (
          <pre className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50 p-4 font-mono text-lg font-bold whitespace-pre-wrap dark:border-zinc-800 dark:bg-zinc-950">{randResult}</pre>
        )}
      </div>
    );
  }

  // 5. Roman Numerals
  if (tool.slug === "roman-numerals") {
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <label className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200">
          Enter integer (1–3999) or Roman numeral (e.g. MMXXVI)
          <input value={romanInput} onChange={(e) => setRomanInput(e.target.value)} className="mt-2 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
        </label>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={() => setRomanResult(toRomanNumeral(Number(romanInput)))} className="h-10 rounded-lg bg-zinc-950 px-4 text-sm font-semibold text-white dark:bg-white dark:text-zinc-950">To Roman</button>
          <button type="button" onClick={() => setRomanResult(fromRomanNumeral(romanInput))} className="h-10 rounded-lg border border-zinc-200 px-4 text-sm font-semibold dark:border-zinc-700">To Integer</button>
        </div>
        {romanResult?.error && <p className="mt-4 text-sm text-red-600 dark:text-red-400">{romanResult.error}</p>}
        {romanResult?.output && (
          <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 font-mono text-2xl font-bold dark:border-zinc-800 dark:bg-zinc-950">{romanResult.output}</div>
        )}
      </div>
    );
  }

  // 6. Structured Calculators
  const runCalc = () => {
    const a = Number(valA);
    const b = Number(valB);
    const c = Number(valC);
    switch (tool.slug) {
      case "percentage-calculator": setCalcResult(calculatePercentage(a, b)); break;
      case "percentage-change": setCalcResult(calculatePercentageChange(a, b)); break;
      case "discount-calculator": setCalcResult(calculateDiscount(a, b)); break;
      case "bmi-calculator": setCalcResult(calculateBmi(a, b)); break;
      case "age-calculator": setCalcResult(calculateAge(dateA)); break;
      case "date-difference": setCalcResult(calculateDateDifference(dateA, dateB)); break;
      case "compound-interest": setCalcResult(calculateCompoundInterest(a, b, c)); break;
      case "loan-calculator":
      case "emi-calculator":
      case "mortgage-calculator": setCalcResult(calculateLoanEmi(a, b, c)); break;
      case "profit-margin":
      case "markup-calculator": setCalcResult(calculateProfitMargin(a, b)); break;
      case "prime-checker": setCalcResult(checkPrime(a)); break;
      case "gcd-lcm": setCalcResult(computeGcdLcm(a, b)); break;
      case "aspect-ratio": setCalcResult(calculateAspectRatio(a, b)); break;
      default: setCalcResult({ summary: "", details: [], error: "Unsupported calculator." });
    }
  };

  const isDateCalc = tool.slug === "age-calculator" || tool.slug === "date-difference";
  const isThreeField = ["compound-interest", "loan-calculator", "emi-calculator", "mortgage-calculator"].includes(tool.slug);
  const isSingleField = tool.slug === "prime-checker";

  const labels: Record<string, [string, string, string?]> = {
    "percentage-calculator": ["Value (X)", "Base (Y)"],
    "percentage-change": ["Initial value", "New value"],
    "discount-calculator": ["Original price", "Discount (%)"],
    "bmi-calculator": ["Height (cm)", "Weight (kg)"],
    "compound-interest": ["Principal amount", "Annual interest rate (%)", "Time (years)"],
    "loan-calculator": ["Loan amount", "Annual interest rate (%)", "Tenure (years)"],
    "emi-calculator": ["Loan amount", "Annual interest rate (%)", "Tenure (years)"],
    "mortgage-calculator": ["Home loan amount", "Annual interest rate (%)", "Term (years)"],
    "profit-margin": ["Cost", "Selling price / Revenue"],
    "markup-calculator": ["Cost", "Selling price / Revenue"],
    "prime-checker": ["Integer to test", ""],
    "gcd-lcm": ["First integer", "Second integer"],
    "aspect-ratio": ["Width (px)", "Height (px)"],
  };

  const [labelA, labelB, labelC] = labels[tool.slug] || ["Value A", "Value B", "Value C"];

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        {isDateCalc ? (
          <>
            <label className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {tool.slug === "age-calculator" ? "Birth date" : "Start date"}
              <input type="date" value={dateA} onChange={(e) => setDateA(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            {tool.slug === "date-difference" && (
              <label className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                End date
                <input type="date" value={dateB} onChange={(e) => setDateB(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
            )}
          </>
        ) : (
          <>
            <label className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {labelA}
              <input type="number" value={valA} onChange={(e) => setValA(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
            {!isSingleField && (
              <label className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                {labelB}
                <input type="number" value={valB} onChange={(e) => setValB(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
            )}
            {isThreeField && (
              <label className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                {labelC}
                <input type="number" value={valC} onChange={(e) => setValC(e.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 font-mono dark:border-zinc-700 dark:bg-zinc-950" />
              </label>
            )}
          </>
        )}
      </div>

      <div className="mt-5 flex gap-2">
        <button type="button" onClick={runCalc} className="h-11 rounded-lg bg-zinc-950 px-6 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200">
          Calculate
        </button>
        <button
          type="button"
          onClick={() => { setValA(""); setValB(""); setDateA(""); setDateB(""); setCalcResult(null); }}
          className="flex h-11 items-center gap-1.5 rounded-lg border border-zinc-200 px-4 text-sm font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
        >
          <RotateCcw size={14} /> Reset
        </button>
      </div>

      {calcResult?.error && (
        <p className="mt-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          <AlertCircle size={16} /> {calcResult.error}
        </p>
      )}

      {calcResult && !calcResult.error && (
        <div className="mt-6 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="flex items-center justify-between">
            <p className="font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">{calcResult.summary}</p>
            <button
              type="button"
              onClick={() => copyText(calcResult.details.map((d) => `${d.label}: ${d.value}`).join("\n"))}
              className="flex items-center gap-1 text-xs font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <dl className="mt-4 grid gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800 sm:grid-cols-2">
            {calcResult.details.map((item) => (
              <div key={item.label} className="flex items-center justify-between text-sm">
                <dt className="text-zinc-500 dark:text-zinc-400">{item.label}</dt>
                <dd className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{item.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
