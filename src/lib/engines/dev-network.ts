// Pure TypeScript networking, IPv4/CIDR, IPv6 (128-bit BigInt), CSS responsive/layout math,
// and binary hex-dump / offset inspection engines.

// ============================================================================
// 1. Bit-Exact IPv4, CIDR Subnetting, Subnet Splitting & IP Range -> CIDR
// ============================================================================

export function ipv4ToInt(ip: string): number | null {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return null;
  let n = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith("0")) return null;
    const oct = Number(part);
    if (oct < 0 || oct > 255) return null;
    n = (n * 256 + oct) >>> 0;
  }
  return n >>> 0;
}

export function intToIpv4(num: number): string {
  const n = num >>> 0;
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join(".");
}

export function prefixToMask(prefix: number): number {
  if (prefix <= 0) return 0;
  if (prefix >= 32) return 0xffffffff >>> 0;
  return (0xffffffff << (32 - prefix)) >>> 0;
}

export interface Ipv4SubnetInfo {
  cidr: string;
  ip: string;
  prefix: number;
  mask: string;
  wildcard: string;
  network: string;
  broadcast: string;
  firstHost: string;
  lastHost: string;
  totalAddresses: number;
  usableHosts: number;
  scope: string;
  binaryMask: string;
}

function classifyIpv4Scope(n: number): string {
  const a = (n >>> 24) & 255;
  const b = (n >>> 16) & 255;
  if (a === 10) return "Private (RFC 1918 · 10.0.0.0/8)";
  if (a === 172 && b >= 16 && b <= 31) return "Private (RFC 1918 · 172.16.0.0/12)";
  if (a === 192 && b === 168) return "Private (RFC 1918 · 192.168.0.0/16)";
  if (a === 127) return "Loopback (127.0.0.0/8)";
  if (a === 169 && b === 254) return "Link-Local (169.254.0.0/16)";
  if (a === 100 && b >= 64 && b <= 127) return "Carrier-Grade NAT (RFC 6598)";
  if (a >= 224 && a <= 239) return "Multicast (224.0.0.0/4)";
  return "Public / Global Routable";
}

export function calculateIpv4Subnet(input: string): { info?: Ipv4SubnetInfo; error?: string } {
  const trimmed = input.trim();
  const [ipPart, prefPart] = trimmed.split("/");
  const ipInt = ipv4ToInt(ipPart || "");
  if (ipInt === null) return { error: "Enter a valid IPv4 address or CIDR (e.g. 192.168.1.42/24)." };
  const prefix = prefPart === undefined ? 24 : Number(prefPart);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return { error: "CIDR prefix must be an integer between /0 and /32." };
  }

  const maskInt = prefixToMask(prefix);
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;
  const totalAddresses = Math.pow(2, 32 - prefix);

  let usableHosts = Math.max(0, totalAddresses - 2);
  let firstHostInt = (networkInt + 1) >>> 0;
  let lastHostInt = (broadcastInt - 1) >>> 0;
  if (prefix === 32) {
    usableHosts = 1;
    firstHostInt = networkInt;
    lastHostInt = networkInt;
  } else if (prefix === 31) {
    usableHosts = 2; // RFC 3021 point-to-point
    firstHostInt = networkInt;
    lastHostInt = broadcastInt;
  }

  const binaryMask = [
    (maskInt >>> 24) & 255,
    (maskInt >>> 16) & 255,
    (maskInt >>> 8) & 255,
    maskInt & 255,
  ]
    .map((o) => o.toString(2).padStart(8, "0"))
    .join(".");

  return {
    info: {
      cidr: `${intToIpv4(networkInt)}/${prefix}`,
      ip: intToIpv4(ipInt),
      prefix,
      mask: intToIpv4(maskInt),
      wildcard: intToIpv4(wildcardInt),
      network: intToIpv4(networkInt),
      broadcast: intToIpv4(broadcastInt),
      firstHost: intToIpv4(firstHostInt),
      lastHost: intToIpv4(lastHostInt),
      totalAddresses,
      usableHosts,
      scope: classifyIpv4Scope(networkInt),
      binaryMask,
    },
  };
}

export function splitIpv4Cidr(
  cidrInput: string,
  newPrefix: number,
  maxBlocks = 256,
): { subnets: Ipv4SubnetInfo[]; totalCount: number; error?: string } {
  const base = calculateIpv4Subnet(cidrInput);
  if (base.error || !base.info) return { subnets: [], totalCount: 0, error: base.error };
  if (!Number.isInteger(newPrefix) || newPrefix < base.info.prefix || newPrefix > 32) {
    return {
      subnets: [],
      totalCount: 0,
      error: `New prefix must be between /${base.info.prefix} and /32.`,
    };
  }

  const totalCount = Math.pow(2, newPrefix - base.info.prefix);
  const step = Math.pow(2, 32 - newPrefix);
  const startInt = ipv4ToInt(base.info.network)!;
  const limit = Math.min(totalCount, maxBlocks);
  const subnets: Ipv4SubnetInfo[] = [];

  for (let i = 0; i < limit; i++) {
    const net = (startInt + i * step) >>> 0;
    const sub = calculateIpv4Subnet(`${intToIpv4(net)}/${newPrefix}`);
    if (sub.info) subnets.push(sub.info);
  }
  return { subnets, totalCount };
}

export function ipRangeToCidrs(startIp: string, endIp: string): { cidrs: string[]; error?: string } {
  const s = ipv4ToInt(startIp);
  const e = ipv4ToInt(endIp);
  if (s === null || e === null) return { cidrs: [], error: "Enter valid start and end IPv4 addresses." };
  if (s > e) return { cidrs: [], error: "Start IP must be less than or equal to End IP." };

  const cidrs: string[] = [];
  let cur = BigInt(s);
  const end = BigInt(e);

  const ONE = BigInt(1);
  const ZERO = BigInt(0);
  while (cur <= end) {
    let maxPrefix = 32;
    while (maxPrefix > 0) {
      const bitSize = ONE << BigInt(32 - (maxPrefix - 1));
      if (cur % bitSize === ZERO && cur + bitSize - ONE <= end) {
        maxPrefix--;
      } else {
        break;
      }
    }
    cidrs.push(`${intToIpv4(Number(cur))}/${maxPrefix}`);
    cur += ONE << BigInt(32 - maxPrefix);
  }

  return { cidrs };
}

export function convertIpv4Representations(input: string): {
  dotted?: string;
  integer?: number;
  hex?: string;
  binary?: string;
  octal?: string;
  ipv6Mapped?: string;
  error?: string;
} {
  const s = input.trim();
  let num: number | null = ipv4ToInt(s);
  if (num === null && /^0x[0-9a-fA-F]{1,8}$/.test(s)) {
    num = parseInt(s, 16) >>> 0;
  } else if (num === null && /^\d+$/.test(s)) {
    const parsed = Number(s);
    if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 0xffffffff) num = parsed >>> 0;
  }
  if (num === null) {
    return { error: "Enter a valid IPv4 address (e.g. 192.168.1.1), 32-bit integer, or 0x hex value." };
  }

  const dotted = intToIpv4(num);
  const hex = `0x${num.toString(16).toUpperCase().padStart(8, "0")}`;
  const hi16 = ((num >>> 16) & 0xffff).toString(16).padStart(4, "0");
  const lo16 = (num & 0xffff).toString(16).padStart(4, "0");
  const octets = [(num >>> 24) & 255, (num >>> 16) & 255, (num >>> 8) & 255, num & 255];

  return {
    dotted,
    integer: num,
    hex,
    binary: octets.map((o) => o.toString(2).padStart(8, "0")).join("."),
    octal: octets.map((o) => "0" + o.toString(8).padStart(3, "0")).join("."),
    ipv6Mapped: `::ffff:${hi16}:${lo16} (::ffff:${dotted})`,
  };
}

// ============================================================================
// 2. 128-bit BigInt IPv6 Expander, Compressor & Prefix Calculator
// ============================================================================

export function parseIpv6ToBigInt(address: string): { value?: bigint; groups?: string[]; error?: string } {
  const raw = address.trim().toLowerCase();
  if (!raw) return { error: "Enter an IPv6 address (e.g. 2001:db8::1)." };

  const halves = raw.split("::");
  if (halves.length > 2) return { error: "IPv6 address can contain at most one '::' shorthand." };

  const left = halves[0] ? halves[0].split(":") : [];
  const right = halves[1] ? halves[1].split(":") : [];

  // Handle embedded IPv4 tail like ::ffff:192.0.2.128
  const expandTail = (arr: string[]): string[] | null => {
    if (arr.length > 0 && arr[arr.length - 1].includes(".")) {
      const ipInt = ipv4ToInt(arr[arr.length - 1]);
      if (ipInt === null) return null;
      return [
        ...arr.slice(0, -1),
        ((ipInt >>> 16) & 0xffff).toString(16),
        (ipInt & 0xffff).toString(16),
      ];
    }
    return arr;
  };

  const lExp = expandTail(left);
  const rExp = expandTail(right);
  if (!lExp || !rExp) return { error: "Invalid embedded IPv4 suffix in IPv6 address." };

  let groups: string[];
  if (halves.length === 2) {
    const missing = 8 - (lExp.length + rExp.length);
    if (missing < 1) return { error: "Too many groups in IPv6 address." };
    groups = [...lExp, ...Array(missing).fill("0"), ...rExp];
  } else {
    if (lExp.length !== 8) return { error: "Full IPv6 address must have exactly 8 groups." };
    groups = lExp;
  }

  let value = BigInt(0);
  const shift16 = BigInt(16);
  const padded: string[] = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return { error: `Invalid IPv6 hex group '${g}'.` };
    padded.push(g.padStart(4, "0"));
    value = (value << shift16) | BigInt(parseInt(g, 16));
  }
  return { value, groups: padded };
}

export function bigIntToExpandedIpv6(val: bigint): string {
  const groups: string[] = [];
  const mask16 = BigInt(0xffff);
  for (let shift = 112; shift >= 0; shift -= 16) {
    groups.push(((val >> BigInt(shift)) & mask16).toString(16).padStart(4, "0"));
  }
  return groups.join(":");
}

export function compressIpv6FromBigInt(val: bigint): string {
  const groups: string[] = [];
  const mask16 = BigInt(0xffff);
  for (let shift = 112; shift >= 0; shift -= 16) {
    groups.push(((val >> BigInt(shift)) & mask16).toString(16));
  }
  // Find longest consecutive run of "0" (length >= 2)
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (groups[i] === "0") {
      if (curStart === -1) curStart = i;
      curLen++;
      if (curLen > bestLen) {
        bestStart = curStart;
        bestLen = curLen;
      }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  if (bestLen < 2) return groups.join(":");
  const before = groups.slice(0, bestStart).join(":");
  const after = groups.slice(bestStart + bestLen).join(":");
  return `${before}::${after}`;
}

export function analyzeIpv6(input: string): {
  expanded?: string;
  compressed?: string;
  prefix?: number;
  network?: string;
  rangeEnd?: string;
  scope?: string;
  hostCountDisplay?: string;
  error?: string;
} {
  const [addrPart, prefPart] = input.trim().split("/");
  const parsed = parseIpv6ToBigInt(addrPart || "");
  if (parsed.error || parsed.value === undefined) return { error: parsed.error };
  const prefix = prefPart === undefined ? 64 : Number(prefPart);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) {
    return { error: "IPv6 prefix length must be between /0 and /128." };
  }

  const ZERO = BigInt(0);
  const ONE = BigInt(1);
  const MASK16 = BigInt(0xffff);
  const allOnes = (ONE << BigInt(128)) - ONE;
  const hostBits = BigInt(128 - prefix);
  const mask = prefix === 0 ? ZERO : (allOnes << hostBits) & allOnes;
  const net = parsed.value & mask;
  const end = net | ((ONE << hostBits) - ONE);

  const first16 = Number((parsed.value >> BigInt(112)) & MASK16);
  let scope = "Global Unicast (2000::/3)";
  if (parsed.value === ONE) scope = "Loopback (::1/128)";
  else if (parsed.value === ZERO) scope = "Unspecified (::/128)";
  else if ((first16 & 0xffc0) === 0xfe80) scope = "Link-Local Unicast (fe80::/10)";
  else if ((first16 & 0xfe00) === 0xfc00) scope = "Unique Local Address — ULA (fc00::/7)";
  else if ((first16 & 0xff00) === 0xff00) scope = "Multicast (ff00::/8)";
  else if (first16 === 0x2001 && Number((parsed.value >> BigInt(96)) & MASK16) === 0x0db8) scope = "Documentation (2001:db8::/32)";

  const hostCount = ONE << hostBits;
  const hostCountDisplay =
    hostBits <= BigInt(53) ? hostCount.toLocaleString() : `2^${128 - prefix} (${hostCount.toString().slice(0, 6)}… × 10^${hostCount.toString().length - 1})`;

  return {
    expanded: bigIntToExpandedIpv6(parsed.value),
    compressed: compressIpv6FromBigInt(parsed.value),
    prefix,
    network: compressIpv6FromBigInt(net),
    rangeEnd: compressIpv6FromBigInt(end),
    scope,
    hostCountDisplay,
  };
}

// ============================================================================
// 3. CSS & Layout Calculators (clamp, px/rem/em, viewport, 8px grid, golden ratio)
// ============================================================================

export function calculateClamp(opts: {
  minPx: number;
  maxPx: number;
  minVw: number;
  maxVw: number;
  rootPx?: number;
}): { css: string; slopeVw: number; interceptRem: number; error?: string } {
  const root = opts.rootPx || 16;
  if (opts.maxVw <= opts.minVw) {
    return { css: "", slopeVw: 0, interceptRem: 0, error: "Max viewport width must be greater than min viewport width." };
  }
  const minRem = +(opts.minPx / root).toFixed(4);
  const maxRem = +(opts.maxPx / root).toFixed(4);
  const slope = (opts.maxPx - opts.minPx) / (opts.maxVw - opts.minVw);
  const slopeVw = +(slope * 100).toFixed(4);
  const interceptRem = +((opts.minPx - slope * opts.minVw) / root).toFixed(4);
  const preferred =
    interceptRem === 0
      ? `${slopeVw}vw`
      : interceptRem > 0
        ? `${interceptRem}rem + ${slopeVw}vw`
        : `${slopeVw}vw - ${Math.abs(interceptRem)}rem`;
  return {
    css: `clamp(${minRem}rem, ${preferred}, ${maxRem}rem)`,
    slopeVw,
    interceptRem,
  };
}

export function convertPxRemEm(value: number, unit: "px" | "rem" | "em", rootPx = 16, parentPx = 16) {
  const px = unit === "px" ? value : unit === "rem" ? value * rootPx : value * parentPx;
  return {
    px: +px.toFixed(4),
    rem: +(px / rootPx).toFixed(4),
    em: +(px / parentPx).toFixed(4),
    pt: +(px * 0.75).toFixed(4),
  };
}

export function calculateViewportUnits(vpWidth: number, vpHeight: number, pxValue: number) {
  const vmin = Math.min(vpWidth, vpHeight) || 1;
  const vmax = Math.max(vpWidth, vpHeight) || 1;
  return {
    vw: +((pxValue / (vpWidth || 1)) * 100).toFixed(4),
    vh: +((pxValue / (vpHeight || 1)) * 100).toFixed(4),
    vmin: +((pxValue / vmin) * 100).toFixed(4),
    vmax: +((pxValue / vmax) * 100).toFixed(4),
    oneVwPx: +(vpWidth / 100).toFixed(2),
    oneVhPx: +(vpHeight / 100).toFixed(2),
  };
}

export function snapToGrid(valuePx: number, base = 8) {
  const b = Math.max(1, Math.round(base));
  const nearest = Math.round(valuePx / b) * b;
  const down = Math.floor(valuePx / b) * b;
  const up = Math.ceil(valuePx / b) * b;
  return {
    nearest,
    down,
    up,
    delta: +(nearest - valuePx).toFixed(2),
    steps: Array.from({ length: 12 }, (_, i) => ({ mult: `${i + 1}×`, px: (i + 1) * b, rem: +(((i + 1) * b) / 16).toFixed(3) })),
  };
}

export const PHI = 1.618033988749895;

export function calculateGoldenRatio(totalSize: number, baseFont = 16) {
  const major = +(totalSize / PHI).toFixed(2);
  const minor = +(totalSize - major).toFixed(2);
  const typeScale = [-2, -1, 0, 1, 2, 3, 4].map((step) => ({
    step,
    px: +(baseFont * Math.pow(PHI, step)).toFixed(2),
    rem: +((baseFont * Math.pow(PHI, step)) / 16).toFixed(3),
  }));
  return { major, minor, ratio: PHI, typeScale };
}

// ============================================================================
// 4. Binary Hex Viewer & Offset Inspector
// ============================================================================

export interface HexDumpLine {
  offset: string;
  hexBytes: string[];
  ascii: string;
}

export function buildHexDump(bytes: Uint8Array, startOffset = 0, maxRows = 128): HexDumpLine[] {
  const lines: HexDumpLine[] = [];
  const limit = Math.min(bytes.length, startOffset + maxRows * 16);
  for (let off = startOffset; off < limit; off += 16) {
    const hexBytes: string[] = [];
    let ascii = "";
    for (let j = 0; j < 16; j++) {
      if (off + j < bytes.length) {
        const b = bytes[off + j];
        hexBytes.push(b.toString(16).toUpperCase().padStart(2, "0"));
        ascii += b >= 32 && b <= 126 ? String.fromCharCode(b) : ".";
      } else {
        hexBytes.push("  ");
        ascii += " ";
      }
    }
    lines.push({
      offset: off.toString(16).toUpperCase().padStart(8, "0"),
      hexBytes,
      ascii,
    });
  }
  return lines;
}

export function inspectBytesAtOffset(bytes: Uint8Array, offset: number) {
  if (offset < 0 || offset >= bytes.length) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rem = bytes.length - offset;
  return {
    offset,
    uint8: view.getUint8(offset),
    int8: view.getInt8(offset),
    uint16LE: rem >= 2 ? view.getUint16(offset, true) : null,
    uint16BE: rem >= 2 ? view.getUint16(offset, false) : null,
    uint32LE: rem >= 4 ? view.getUint32(offset, true) : null,
    uint32BE: rem >= 4 ? view.getUint32(offset, false) : null,
    float32LE: rem >= 4 ? +view.getFloat32(offset, true).toPrecision(6) : null,
    binary: view.getUint8(offset).toString(2).padStart(8, "0"),
  };
}
