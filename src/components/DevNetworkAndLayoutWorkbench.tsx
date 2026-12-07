"use client";

import { useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  analyzeIpv6,
  calculateClamp,
  calculateGoldenRatio,
  calculateIpv4Subnet,
  calculateViewportUnits,
  convertIpv4Representations,
  convertPxRemEm,
  ipRangeToCidrs,
  snapToGrid,
  splitIpv4Cidr,
} from "@/lib/engines/dev-network";

export const DEV_NETWORK_LAYOUT_SLUGS = new Set([
  "subnet-calculator",
  "cidr-splitter",
  "ip-range-to-cidr",
  "ipv6-calculator",
  "ip-converter",
  "clamp-generator",
  "px-to-rem",
  "viewport-calculator",
  "grid-calculator",
  "golden-ratio",
]);

const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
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

export default function DevNetworkAndLayoutWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "subnet-calculator":
      return <SubnetCalculatorTool />;
    case "cidr-splitter":
      return <CidrSplitterTool />;
    case "ip-range-to-cidr":
      return <IpRangeToCidrTool />;
    case "ipv6-calculator":
      return <Ipv6CalculatorTool />;
    case "ip-converter":
      return <IpConverterTool />;
    case "clamp-generator":
      return <ClampGeneratorTool />;
    case "px-to-rem":
      return <PxToRemTool />;
    case "viewport-calculator":
      return <ViewportCalcTool />;
    case "grid-calculator":
      return <GridCalcTool />;
    case "golden-ratio":
      return <GoldenRatioTool />;
    default:
      return null;
  }
}

function SubnetCalculatorTool() {
  const [cidr, setCidr] = useState("192.168.10.42/24");
  const result = useMemo(() => calculateIpv4Subnet(cidr), [cidr]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input type="text" value={cidr} onChange={(e) => setCidr(e.target.value)} placeholder="10.0.0.0/16" className={`${INPUT_CLS} min-w-[14rem] flex-1 font-mono`} />
        {["10.0.0.1/8", "172.16.4.12/20", "192.168.1.42/24", "198.51.100.5/30"].map((ex) => (
          <button key={ex} type="button" onClick={() => setCidr(ex)} className={SECONDARY_BTN}>
            {ex}
          </button>
        ))}
      </div>

      {result.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      ) : result.info ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Canonical CIDR", result.info.cidr],
            ["Network Address", result.info.network],
            ["Broadcast Address", result.info.broadcast],
            ["Subnet Mask", result.info.mask],
            ["Wildcard Mask", result.info.wildcard],
            ["Usable Host Range", `${result.info.firstHost} – ${result.info.lastHost}`],
            ["Usable Hosts", result.info.usableHosts.toLocaleString()],
            ["Total Addresses", result.info.totalAddresses.toLocaleString()],
            ["Address Scope", result.info.scope],
            ["Binary Subnet Mask", result.info.binaryMask],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-500">{k}</span>
                <CopyButton text={v} />
              </div>
              <div className="mt-1 break-all font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">{v}</div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function CidrSplitterTool() {
  const [cidr, setCidr] = useState("10.20.0.0/22");
  const [newPrefix, setNewPrefix] = useState(24);
  const result = useMemo(() => splitIpv4Cidr(cidr, newPrefix), [cidr, newPrefix]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input type="text" value={cidr} onChange={(e) => setCidr(e.target.value)} className={`${INPUT_CLS} font-mono`} />
        <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
          Target Prefix
          <select value={newPrefix} onChange={(e) => setNewPrefix(Number(e.target.value))} className={`${INPUT_CLS} font-mono`}>
            {Array.from({ length: 33 }, (_, i) => (
              <option key={i} value={i}>/{i}</option>
            ))}
          </select>
        </label>
        <CopyButton text={result.subnets.map((s) => s.cidr).join("\n")} label="Copy CIDRs" />
      </div>

      {result.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="text-xs text-zinc-500">
            Showing {result.subnets.length} of {result.totalCount.toLocaleString()} subnets
          </div>
          <div className="max-h-[24rem] overflow-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
                <tr>
                  <th className="px-3 py-2">#</th>
                  <th className="px-3 py-2">CIDR Block</th>
                  <th className="px-3 py-2">Host Range</th>
                  <th className="px-3 py-2">Broadcast</th>
                  <th className="px-3 py-2">Usable</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
                {result.subnets.map((s, i) => (
                  <tr key={s.cidr} className="bg-white dark:bg-zinc-950">
                    <td className="px-3 py-1.5 text-zinc-400">{i + 1}</td>
                    <td className="px-3 py-1.5 font-semibold text-blue-700 dark:text-blue-400">{s.cidr}</td>
                    <td className="px-3 py-1.5">{s.firstHost} – {s.lastHost}</td>
                    <td className="px-3 py-1.5">{s.broadcast}</td>
                    <td className="px-3 py-1.5">{s.usableHosts.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function IpRangeToCidrTool() {
  const [startIp, setStartIp] = useState("192.168.1.0");
  const [endIp, setEndIp] = useState("192.168.3.255");
  const result = useMemo(() => ipRangeToCidrs(startIp, endIp), [startIp, endIp]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-500">Start IPv4</label>
          <input type="text" value={startIp} onChange={(e) => setStartIp(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-medium text-zinc-500">End IPv4</label>
          <input type="text" value={endIp} onChange={(e) => setEndIp(e.target.value)} className={`${INPUT_CLS} w-full font-mono`} />
        </div>
      </div>

      {result.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      ) : (
        <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
              Minimal CIDR Blocks ({result.cidrs.length})
            </span>
            <CopyButton text={result.cidrs.join("\n")} label="Copy All" />
          </div>
          <div className="flex flex-wrap gap-2">
            {result.cidrs.map((c) => (
              <span key={c} className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-xs font-semibold text-blue-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-blue-400">
                {c}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Ipv6CalculatorTool() {
  const [input, setInput] = useState("2001:0db8:0000:0000:0000:ff00:0042:8329/64");
  const result = useMemo(() => analyzeIpv6(input), [input]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input type="text" value={input} onChange={(e) => setInput(e.target.value)} className={`${INPUT_CLS} min-w-[16rem] flex-1 font-mono`} />
        {["2001:db8::1/48", "fe80::1/64", "::1/128", "fd12:3456:789a::1/64"].map((ex) => (
          <button key={ex} type="button" onClick={() => setInput(ex)} className={SECONDARY_BTN}>
            {ex}
          </button>
        ))}
      </div>

      {result.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            ["Compressed (RFC 5952)", result.compressed ?? ""],
            ["Expanded (Full 128-bit)", result.expanded ?? ""],
            ["Prefix Length", `/${result.prefix}`],
            ["Network Start", result.network ?? ""],
            ["Range End", result.rangeEnd ?? ""],
            ["Address Scope", result.scope ?? ""],
            ["Addresses in Subnet", result.hostCountDisplay ?? ""],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-500">{k}</span>
                <CopyButton text={v} />
              </div>
              <div className="mt-1 break-all font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">{v}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function IpConverterTool() {
  const [input, setInput] = useState("192.168.1.1");
  const result = useMemo(() => convertIpv4Representations(input), [input]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="IPv4, 32-bit integer (3232235777), or 0xC0A80101"
          className={`${INPUT_CLS} min-w-[16rem] flex-1 font-mono`}
        />
        {["192.168.1.1", "3232235777", "0x08080808"].map((ex) => (
          <button key={ex} type="button" onClick={() => setInput(ex)} className={SECONDARY_BTN}>
            {ex}
          </button>
        ))}
      </div>

      {result.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {result.error}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ["Dotted Decimal", result.dotted ?? ""],
            ["32-bit Unsigned Integer", String(result.integer ?? "")],
            ["Hexadecimal", result.hex ?? ""],
            ["Binary (32-bit)", result.binary ?? ""],
            ["Octal Octets", result.octal ?? ""],
            ["IPv4-Mapped IPv6", result.ipv6Mapped ?? ""],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-zinc-500">{k}</span>
                <CopyButton text={v} />
              </div>
              <div className="mt-1 break-all font-mono text-xs font-semibold text-zinc-900 dark:text-zinc-100">{v}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ClampGeneratorTool() {
  const [minPx, setMinPx] = useState(18);
  const [maxPx, setMaxPx] = useState(44);
  const [minVw, setMinVw] = useState(375);
  const [maxVw, setMaxVw] = useState(1280);
  const [rootPx, setRootPx] = useState(16);
  const [previewVw, setPreviewVw] = useState(800);

  const res = useMemo(
    () => calculateClamp({ minPx, maxPx, minVw, maxVw, rootPx }),
    [minPx, maxPx, minVw, maxVw, rootPx],
  );

  const computedPreviewPx = useMemo(() => {
    if (previewVw <= minVw) return minPx;
    if (previewVw >= maxVw) return maxPx;
    const ratio = (previewVw - minVw) / Math.max(1, maxVw - minVw);
    return +(minPx + (maxPx - minPx) * ratio).toFixed(1);
  }, [previewVw, minVw, maxVw, minPx, maxPx]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          ["Min Size (px)", minPx, setMinPx],
          ["Max Size (px)", maxPx, setMaxPx],
          ["Min Viewport (px)", minVw, setMinVw],
          ["Max Viewport (px)", maxVw, setMaxVw],
          ["Root Font (px)", rootPx, setRootPx],
        ].map(([label, val, setter]) => (
          <label key={String(label)} className="space-y-1 text-xs text-zinc-500">
            <span className="block">{String(label)}</span>
            <input
              type="number"
              value={val as number}
              onChange={(e) => (setter as (n: number) => void)(Number(e.target.value) || 0)}
              className={`${INPUT_CLS} w-full font-mono`}
            />
          </label>
        ))}
      </div>

      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {res.error}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-950 p-4 font-mono text-sm text-emerald-400 dark:border-zinc-800">
            <span className="break-words">font-size: {res.css};</span>
            <CopyButton text={`font-size: ${res.css};`} label="Copy CSS" />
          </div>

          <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
              <span>Simulate Viewport: <strong className="font-mono text-zinc-900 dark:text-zinc-100">{previewVw}px</strong></span>
              <span>Computed Size: <strong className="font-mono text-blue-600 dark:text-blue-400">{computedPreviewPx}px</strong></span>
            </div>
            <input
              type="range"
              min={320}
              max={1600}
              value={previewVw}
              onChange={(e) => setPreviewVw(Number(e.target.value))}
              className="w-full"
            />
            <div className="overflow-hidden rounded-lg border border-dashed border-zinc-200 p-4 dark:border-zinc-700">
              <div style={{ fontSize: `${computedPreviewPx}px` }} className="font-semibold leading-tight tracking-tight">
                Fluid Responsive Heading
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PxToRemTool() {
  const [value, setValue] = useState(24);
  const [unit, setUnit] = useState<"px" | "rem" | "em">("px");
  const [rootPx, setRootPx] = useState(16);
  const [parentPx, setParentPx] = useState(16);

  const conv = useMemo(() => convertPxRemEm(value, unit, rootPx || 16, parentPx || 16), [value, unit, rootPx, parentPx]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="space-y-1 text-xs text-zinc-500">
          <span className="block">Value</span>
          <input type="number" value={value} onChange={(e) => setValue(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} />
        </label>
        <label className="space-y-1 text-xs text-zinc-500">
          <span className="block">Unit</span>
          <select value={unit} onChange={(e) => setUnit(e.target.value as "px" | "rem" | "em")} className={`${INPUT_CLS} w-full`}>
            <option value="px">px</option>
            <option value="rem">rem</option>
            <option value="em">em</option>
          </select>
        </label>
        <label className="space-y-1 text-xs text-zinc-500">
          <span className="block">Root Font (px)</span>
          <input type="number" value={rootPx} onChange={(e) => setRootPx(Number(e.target.value) || 16)} className={`${INPUT_CLS} w-full font-mono`} />
        </label>
        <label className="space-y-1 text-xs text-zinc-500">
          <span className="block">Parent Font (px)</span>
          <input type="number" value={parentPx} onChange={(e) => setParentPx(Number(e.target.value) || 16)} className={`${INPUT_CLS} w-full font-mono`} />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Pixels", `${conv.px}px`],
          ["Root EM", `${conv.rem}rem`],
          ["Relative EM", `${conv.em}em`],
          ["Points", `${conv.pt}pt`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-zinc-500">{k}</span>
              <CopyButton text={v} />
            </div>
            <div className="mt-1 font-mono text-lg font-bold">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ViewportCalcTool() {
  const [vpW, setVpW] = useState(1440);
  const [vpH, setVpH] = useState(900);
  const [px, setPx] = useState(48);

  const res = useMemo(() => calculateViewportUnits(vpW, vpH, px), [vpW, vpH, px]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">
          <span className="block">Viewport Width (px)</span>
          <input type="number" value={vpW} onChange={(e) => setVpW(Number(e.target.value) || 1)} className={`${INPUT_CLS} w-full font-mono`} />
        </label>
        <label className="space-y-1 text-xs text-zinc-500">
          <span className="block">Viewport Height (px)</span>
          <input type="number" value={vpH} onChange={(e) => setVpH(Number(e.target.value) || 1)} className={`${INPUT_CLS} w-full font-mono`} />
        </label>
        <label className="space-y-1 text-xs text-zinc-500">
          <span className="block">Element Size (px)</span>
          <input type="number" value={px} onChange={(e) => setPx(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["vw", `${res.vw}vw`],
          ["vh", `${res.vh}vh`],
          ["vmin", `${res.vmin}vmin`],
          ["vmax", `${res.vmax}vmax`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between">
              <span className="text-[11px] uppercase text-zinc-500">{k}</span>
              <CopyButton text={v} />
            </div>
            <div className="mt-1 font-mono text-lg font-bold">{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GridCalcTool() {
  const [val, setVal] = useState(29);
  const [base, setBase] = useState(8);
  const res = useMemo(() => snapToGrid(val, base), [val, base]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-zinc-500">
          Input px
          <input type="number" value={val} onChange={(e) => setVal(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-28 font-mono`} />
        </label>
        <label className="flex items-center gap-2 text-xs text-zinc-500">
          Grid Base
          <select value={base} onChange={(e) => setBase(Number(e.target.value))} className={`${INPUT_CLS} font-mono`}>
            <option value={4}>4px grid</option>
            <option value={8}>8px grid</option>
            <option value={10}>10px grid</option>
          </select>
        </label>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          ["Snap Down", `${res.down}px`],
          ["Nearest Multiple", `${res.nearest}px (${res.delta >= 0 ? "+" : ""}${res.delta}px)`],
          ["Snap Up", `${res.up}px`],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-[11px] text-zinc-500">{k}</div>
            <div className="mt-1 font-mono text-base font-bold">{v}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {res.steps.map((s) => (
          <div key={s.mult} className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-2.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <div className="text-zinc-400">{s.mult}</div>
            <div className="font-bold">{s.px}px</div>
            <div className="text-[11px] text-zinc-500">{s.rem}rem</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function GoldenRatioTool() {
  const [size, setSize] = useState(1200);
  const [baseFont, setBaseFont] = useState(16);
  const res = useMemo(() => calculateGoldenRatio(size, baseFont), [size, baseFont]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <label className="space-y-1 text-xs text-zinc-500">
          <span className="block">Container Size (px)</span>
          <input type="number" value={size} onChange={(e) => setSize(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} />
        </label>
        <label className="space-y-1 text-xs text-zinc-500">
          <span className="block">Base Font Size (px)</span>
          <input type="number" value={baseFont} onChange={(e) => setBaseFont(Number(e.target.value) || 16)} className={`${INPUT_CLS} w-full font-mono`} />
        </label>
      </div>

      <div className="space-y-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="text-xs text-zinc-500">Golden Section Split (φ ≈ {res.ratio.toFixed(6)})</div>
        <div className="flex h-12 w-full overflow-hidden rounded-lg font-mono text-xs font-semibold text-white">
          <div className="flex items-center justify-center bg-zinc-900 dark:bg-blue-600" style={{ width: "61.8%" }}>
            Major: {res.major}px (61.8%)
          </div>
          <div className="flex items-center justify-center bg-zinc-500 dark:bg-zinc-700" style={{ width: "38.2%" }}>
            Minor: {res.minor}px (38.2%)
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
        {res.typeScale.map((t) => (
          <div key={t.step} className="rounded-xl border border-zinc-200 bg-white p-3 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-900">
            <div className="text-zinc-400">φ^{t.step}</div>
            <div className="mt-1 text-sm font-bold">{t.px}px</div>
            <div className="text-[11px] text-zinc-500">{t.rem}rem</div>
          </div>
        ))}
      </div>
    </div>
  );
}
