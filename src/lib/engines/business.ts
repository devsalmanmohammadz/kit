/**
 * Pure Browser-Local Business Finance, Document Math, Amount-in-Words,
 * UTM Builder, vCard 3.0, and Code 128B / EAN-13 / UPC-A Barcode Engine.
 * Zero external paid APIs or dependencies.
 */

// ============================================================================
// 1. Business Document Line-Item Totals
// ============================================================================

export interface DocumentLineItem {
  id: string;
  description: string;
  sku?: string;
  category?: string;
  date?: string;
  quantity: number;
  unitPrice: number;
}

export interface DocumentTotals {
  subtotal: number;
  discountAmount: number;
  taxableAmount: number;
  taxAmount: number;
  shipping: number;
  grandTotal: number;
}

export function calculateDocumentTotals(
  items: DocumentLineItem[],
  options?: { discountPercent?: number; taxPercent?: number; shipping?: number },
): DocumentTotals {
  const subtotal = items.reduce(
    (sum, item) => sum + Math.max(0, item.quantity) * Math.max(0, item.unitPrice),
    0,
  );
  const discountPercent = Math.max(0, Math.min(100, options?.discountPercent ?? 0));
  const taxPercent = Math.max(0, Math.min(100, options?.taxPercent ?? 0));
  const shipping = Math.max(0, options?.shipping ?? 0);

  const discountAmount = subtotal * (discountPercent / 100);
  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxAmount = taxableAmount * (taxPercent / 100);
  const grandTotal = taxableAmount + taxAmount + shipping;

  return {
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    shipping,
    grandTotal,
  };
}

// ============================================================================
// 2. Business, Finance & Marketing Calculators
// ============================================================================

export function calculateBreakEven(
  fixedCosts: number,
  variableCostPerUnit: number,
  pricePerUnit: number,
  targetProfit = 0,
) {
  const contributionMargin = pricePerUnit - variableCostPerUnit;
  if (contributionMargin <= 0) {
    throw new Error("Selling price per unit must be greater than variable cost per unit.");
  }
  const contributionRatio = (contributionMargin / pricePerUnit) * 100;
  const breakEvenUnits = fixedCosts / contributionMargin;
  const breakEvenRevenue = breakEvenUnits * pricePerUnit;
  const targetUnits = (fixedCosts + Math.max(0, targetProfit)) / contributionMargin;
  const targetRevenue = targetUnits * pricePerUnit;
  return {
    contributionMargin,
    contributionRatio,
    breakEvenUnits,
    breakEvenRevenue,
    targetUnits,
    targetRevenue,
  };
}

export function calculateRevenue(
  unitPrice: number,
  units: number,
  discountPercent = 0,
  refundPercent = 0,
) {
  const gross = Math.max(0, unitPrice) * Math.max(0, units);
  const discounts = gross * (Math.max(0, Math.min(100, discountPercent)) / 100);
  const refunds = (gross - discounts) * (Math.max(0, Math.min(100, refundPercent)) / 100);
  const net = gross - discounts - refunds;
  return { gross, discounts, refunds, net, annualRunRate: net * 12 };
}

export function calculateCommission(
  salesAmount: number,
  commissionPercent: number,
  baseSalary = 0,
  bonusThreshold = 0,
  bonusAmount = 0,
) {
  const sales = Math.max(0, salesAmount);
  const rate = Math.max(0, commissionPercent);
  const commission = sales * (rate / 100);
  const bonus = bonusThreshold > 0 && sales >= bonusThreshold ? Math.max(0, bonusAmount) : 0;
  const totalPay = Math.max(0, baseSalary) + commission + bonus;
  const effectiveRate = sales > 0 ? ((commission + bonus) / sales) * 100 : 0;
  return { commission, bonus, totalPay, effectiveRate };
}

export function convertSalary(
  amount: number,
  period: "hourly" | "daily" | "weekly" | "biweekly" | "monthly" | "annual",
  hoursPerWeek = 40,
  weeksPerYear = 52,
) {
  const safeHours = Math.max(1, hoursPerWeek);
  const safeWeeks = Math.max(1, weeksPerYear);
  const annualHours = safeHours * safeWeeks;
  let annual = 0;

  switch (period) {
    case "hourly":
      annual = amount * annualHours;
      break;
    case "daily":
      annual = amount * (safeWeeks * 5);
      break;
    case "weekly":
      annual = amount * safeWeeks;
      break;
    case "biweekly":
      annual = amount * (safeWeeks / 2);
      break;
    case "monthly":
      annual = amount * 12;
      break;
    case "annual":
      annual = amount;
      break;
  }

  return {
    hourly: annual / annualHours,
    daily: annual / (safeWeeks * 5),
    weekly: annual / safeWeeks,
    biweekly: annual / (safeWeeks / 2),
    monthly: annual / 12,
    annual,
  };
}

export function calculateRoi(initialInvestment: number, finalValue: number, years = 1) {
  if (initialInvestment <= 0) {
    throw new Error("Initial investment must be greater than 0.");
  }
  const netProfit = finalValue - initialInvestment;
  const roiPercent = (netProfit / initialInvestment) * 100;
  const safeYears = Math.max(0.01, years);
  const annualizedRoi =
    finalValue > 0 ? (Math.pow(finalValue / initialInvestment, 1 / safeYears) - 1) * 100 : -100;
  return { netProfit, roiPercent, annualizedRoi };
}

export function calculateRoas(adSpend: number, revenue: number, profitMarginPercent = 50) {
  if (adSpend <= 0) {
    throw new Error("Ad spend must be greater than 0.");
  }
  const roasRatio = revenue / adSpend;
  const roasPercent = roasRatio * 100;
  const margin = Math.max(1, Math.min(100, profitMarginPercent)) / 100;
  const breakEvenRoas = 1 / margin;
  const netProfit = revenue * margin - adSpend;
  return { roasRatio, roasPercent, breakEvenRoas, netProfit };
}

export function calculateConversionRate(visitors: number, conversions: number, avgOrderValue = 0) {
  if (visitors <= 0) throw new Error("Visitors must be greater than 0.");
  const rate = (conversions / visitors) * 100;
  const revenue = conversions * Math.max(0, avgOrderValue);
  const revenuePerVisitor = revenue / visitors;
  return { rate, revenue, revenuePerVisitor };
}

export function calculateCtr(impressions: number, clicks: number) {
  if (impressions <= 0) throw new Error("Impressions must be greater than 0.");
  const ctrPercent = (clicks / impressions) * 100;
  const clicksPerThousand = (clicks / impressions) * 1000;
  return { ctrPercent, clicksPerThousand };
}

export function calculateCpm(cost: number, impressions: number) {
  if (impressions <= 0) throw new Error("Impressions must be greater than 0.");
  const cpm = (cost / impressions) * 1000;
  const costPerImpression = cost / impressions;
  return { cpm, costPerImpression };
}

export function calculateCpc(cost: number, clicks: number, conversions = 0) {
  if (clicks <= 0) throw new Error("Clicks must be greater than 0.");
  const cpc = cost / clicks;
  const cpa = conversions > 0 ? cost / conversions : 0;
  return { cpc, cpa };
}

export function calculateFreelanceRate(options: {
  targetAnnualIncome: number;
  annualExpenses: number;
  taxRatePercent: number;
  billableHoursPerWeek: number;
  workingWeeksPerYear: number;
}) {
  const taxFrac = Math.max(0, Math.min(75, options.taxRatePercent)) / 100;
  const totalBillableHours = Math.max(1, options.billableHoursPerWeek * options.workingWeeksPerYear);
  const grossRevenueNeeded = (options.targetAnnualIncome + options.annualExpenses) / (1 - taxFrac);
  const hourlyRate = grossRevenueNeeded / totalBillableHours;
  const dayRate = hourlyRate * 8;
  const monthlyTarget = grossRevenueNeeded / 12;
  return {
    grossRevenueNeeded,
    totalBillableHours,
    hourlyRate,
    dayRate,
    monthlyTarget,
  };
}

export function calculateSimpleInterest(principal: number, annualRatePercent: number, years: number) {
  const interest = Math.max(0, principal) * (Math.max(0, annualRatePercent) / 100) * Math.max(0, years);
  const totalAmount = Math.max(0, principal) + interest;
  const monthlyInterest = years > 0 ? interest / (years * 12) : 0;
  return { interest, totalAmount, monthlyInterest };
}

export function calculateVat(amount: number, vatPercent: number, mode: "add" | "extract") {
  const rate = Math.max(0, vatPercent) / 100;
  if (mode === "add") {
    const net = amount;
    const vat = net * rate;
    const gross = net + vat;
    return { net, vat, gross };
  }
  const gross = amount;
  const net = gross / (1 + rate);
  const vat = gross - net;
  return { net, vat, gross };
}

// ============================================================================
// 3. Number-to-Words & Cheque Amount-in-Words
// ============================================================================

const ONES = [
  "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
  "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen",
];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const SCALES = ["", "Thousand", "Million", "Billion", "Trillion"];

function chunkToWords(n: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (rem >= 20) {
    const t = Math.floor(rem / 10);
    const o = rem % 10;
    parts.push(o > 0 ? `${TENS[t]}-${ONES[o]}` : TENS[t]);
  } else if (rem > 0) {
    parts.push(ONES[rem]);
  }
  return parts.join(" ");
}

export function integerToWords(num: number): string {
  if (!Number.isFinite(num)) throw new Error("Enter a valid finite number.");
  const abs = Math.floor(Math.abs(num));
  if (abs === 0) return "Zero";
  if (abs > 999_999_999_999_999) {
    throw new Error("Number exceeds supported range (up to 999 trillion).");
  }
  const words: string[] = [];
  let remaining = abs;
  let scaleIdx = 0;
  while (remaining > 0) {
    const chunk = remaining % 1000;
    if (chunk > 0) {
      const label = SCALES[scaleIdx];
      words.unshift(label ? `${chunkToWords(chunk)} ${label}` : chunkToWords(chunk));
    }
    remaining = Math.floor(remaining / 1000);
    scaleIdx++;
  }
  return num < 0 ? `Negative ${words.join(" ")}` : words.join(" ");
}

export function numberToWords(value: number): string {
  if (!Number.isFinite(value)) throw new Error("Enter a valid number.");
  const str = String(value);
  const [intPart, fracPart] = str.split(".");
  const intWords = integerToWords(Number(intPart));
  if (!fracPart) return intWords;
  const digitWords = fracPart
    .split("")
    .map((d) => (d === "0" ? "Zero" : ONES[Number(d)]))
    .join(" ");
  return `${intWords} Point ${digitWords}`;
}

export const CURRENCY_NAMES: Record<string, { major: [string, string]; minor: [string, string]; symbol: string }> = {
  USD: { major: ["Dollar", "Dollars"], minor: ["Cent", "Cents"], symbol: "$" },
  EUR: { major: ["Euro", "Euros"], minor: ["Cent", "Cents"], symbol: "€" },
  GBP: { major: ["Pound", "Pounds"], minor: ["Penny", "Pence"], symbol: "£" },
  INR: { major: ["Rupee", "Rupees"], minor: ["Paisa", "Paise"], symbol: "₹" },
  CAD: { major: ["Canadian Dollar", "Canadian Dollars"], minor: ["Cent", "Cents"], symbol: "C$" },
  AUD: { major: ["Australian Dollar", "Australian Dollars"], minor: ["Cent", "Cents"], symbol: "A$" },
};

export function amountInWords(amount: number, currencyCode = "USD") {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error("Enter a non-negative amount.");
  }
  const meta = CURRENCY_NAMES[currencyCode] || CURRENCY_NAMES.USD;
  const rounded = Math.round(amount * 100);
  const majorVal = Math.floor(rounded / 100);
  const minorVal = rounded % 100;

  const majorWords = integerToWords(majorVal);
  const majorLabel = majorVal === 1 ? meta.major[0] : meta.major[1];
  const minorWords = integerToWords(minorVal);
  const minorLabel = minorVal === 1 ? meta.minor[0] : meta.minor[1];

  const fullWords =
    minorVal > 0
      ? `${majorWords} ${majorLabel} and ${minorWords} ${minorLabel}`
      : `${majorWords} ${majorLabel} Only`;

  const chequeFormat = `${majorWords} ${majorLabel} and ${String(minorVal).padStart(2, "0")}/100 Only`;

  return { fullWords, chequeFormat, majorVal, minorVal };
}

// ============================================================================
// 4. UTM Campaign Link Builder & vCard 3.0 Generator
// ============================================================================

export function buildUtmUrl(params: {
  baseUrl: string;
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
  id?: string;
}): string {
  const raw = params.baseUrl.trim();
  if (!raw) throw new Error("Enter a destination website URL.");
  const withProto = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  let parsed: URL;
  try {
    parsed = new URL(withProto);
  } catch {
    throw new Error("Enter a valid URL (e.g. https://example.com/landing).");
  }

  const map: Record<string, string | undefined> = {
    utm_source: params.source,
    utm_medium: params.medium,
    utm_campaign: params.campaign,
    utm_term: params.term,
    utm_content: params.content,
    utm_id: params.id,
  };

  for (const [k, v] of Object.entries(map)) {
    const clean = v?.trim();
    if (clean) parsed.searchParams.set(k, clean);
    else parsed.searchParams.delete(k);
  }
  return parsed.toString();
}

export interface VCardInput {
  firstName: string;
  lastName: string;
  organization?: string;
  title?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  note?: string;
}

function escapeVCard(val?: string): string {
  return (val || "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

export function buildVCardPayload(data: VCardInput): string {
  const fullName = `${data.firstName.trim()} ${data.lastName.trim()}`.trim();
  if (!fullName && !data.organization?.trim()) {
    throw new Error("Enter at least a contact name or organization.");
  }
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeVCard(data.lastName)};${escapeVCard(data.firstName)};;;`,
    `FN:${escapeVCard(fullName || data.organization)}`,
  ];
  if (data.organization?.trim()) lines.push(`ORG:${escapeVCard(data.organization)}`);
  if (data.title?.trim()) lines.push(`TITLE:${escapeVCard(data.title)}`);
  if (data.phone?.trim()) lines.push(`TEL;TYPE=CELL:${data.phone.trim()}`);
  if (data.email?.trim()) lines.push(`EMAIL;TYPE=INTERNET:${data.email.trim()}`);
  if (data.website?.trim()) lines.push(`URL:${data.website.trim()}`);
  if (data.address?.trim()) lines.push(`ADR;TYPE=WORK:;;${escapeVCard(data.address)};;;;`);
  if (data.note?.trim()) lines.push(`NOTE:${escapeVCard(data.note)}`);
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

// ============================================================================
// 5. Pure Barcode Encoder (Code 128B, EAN-13, UPC-A) -> Bit Modules + SVG
// ============================================================================

const CODE128_PATTERNS = [
  "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
  "221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
  "221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
  "212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
  "231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
  "231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
  "314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
  "112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
  "111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
  "214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
  "114131","311141","411131","211412","211214","211232","2331112",
];

const EAN_L = ["0001101","0011001","0010011","0111101","0100011","0110001","0101111","0111011","0110111","0001011"];
const EAN_G = ["0100111","0110011","0011011","0100001","0011101","0111001","0000101","0010001","0001001","0010111"];
const EAN_R = ["1110010","1100110","1101100","1000010","1011100","1001110","1010000","1000100","1001000","1110100"];
const EAN13_PARITY = ["LLLLLL","LLGLGG","LLGGLG","LLGGGL","LGLLGG","LGGLLG","LGGGLL","LGLGLG","LGLGGL","LGGLGL"];

function patternWidthsToBits(pattern: string): string {
  let bits = "";
  for (let i = 0; i < pattern.length; i++) {
    bits += (i % 2 === 0 ? "1" : "0").repeat(Number(pattern[i]));
  }
  return bits;
}

export type BarcodeFormat = "CODE128" | "EAN13" | "UPCA";

export interface EncodedBarcode {
  format: BarcodeFormat;
  value: string;
  checkDigit?: number;
  modules: string; // '1' = dark bar, '0' = light space
}

export function computeEanCheckDigit(digits: string): number {
  let sum = 0;
  const rev = digits.split("").reverse();
  for (let i = 0; i < rev.length; i++) {
    const d = Number(rev[i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  return (10 - (sum % 10)) % 10;
}

export function encodeBarcode(input: string, format: BarcodeFormat): EncodedBarcode {
  const cleaned = input.trim();
  if (!cleaned) throw new Error("Enter a value to encode.");

  if (format === "CODE128") {
    for (let i = 0; i < cleaned.length; i++) {
      const code = cleaned.charCodeAt(i);
      if (code < 32 || code > 126) {
        throw new Error("Code 128B supports printable ASCII characters (32–126).");
      }
    }
    const startCode = 104; // Code B
    let checksum = startCode;
    let modules = patternWidthsToBits(CODE128_PATTERNS[startCode]);
    for (let i = 0; i < cleaned.length; i++) {
      const val = cleaned.charCodeAt(i) - 32;
      checksum += val * (i + 1);
      modules += patternWidthsToBits(CODE128_PATTERNS[val]);
    }
    const checkVal = checksum % 103;
    modules += patternWidthsToBits(CODE128_PATTERNS[checkVal]);
    modules += patternWidthsToBits(CODE128_PATTERNS[106]); // Stop
    return { format, value: cleaned, checkDigit: checkVal, modules };
  }

  if (format === "EAN13") {
    const digitsOnly = cleaned.replace(/\D/g, "");
    if (digitsOnly.length !== 12 && digitsOnly.length !== 13) {
      throw new Error("EAN-13 requires 12 digits (check digit auto-calculated) or 13 digits.");
    }
    const base12 = digitsOnly.slice(0, 12);
    const expected = computeEanCheckDigit(base12);
    if (digitsOnly.length === 13 && Number(digitsOnly[12]) !== expected) {
      throw new Error(`Invalid EAN-13 check digit. Expected ${expected} for ${base12}.`);
    }
    const full13 = `${base12}${expected}`;
    const parity = EAN13_PARITY[Number(full13[0])];
    let modules = "101"; // Left guard
    for (let i = 1; i <= 6; i++) {
      const d = Number(full13[i]);
      modules += parity[i - 1] === "L" ? EAN_L[d] : EAN_G[d];
    }
    modules += "01010"; // Center guard
    for (let i = 7; i <= 12; i++) {
      modules += EAN_R[Number(full13[i])];
    }
    modules += "101"; // Right guard
    return { format, value: full13, checkDigit: expected, modules };
  }

  // UPC-A (11 or 12 digits)
  const digitsOnly = cleaned.replace(/\D/g, "");
  if (digitsOnly.length !== 11 && digitsOnly.length !== 12) {
    throw new Error("UPC-A requires 11 digits (check digit auto-calculated) or 12 digits.");
  }
  const base11 = digitsOnly.slice(0, 11);
  const expected = computeEanCheckDigit(base11);
  if (digitsOnly.length === 12 && Number(digitsOnly[11]) !== expected) {
    throw new Error(`Invalid UPC-A check digit. Expected ${expected} for ${base11}.`);
  }
  const full12 = `${base11}${expected}`;
  let modules = "101";
  for (let i = 0; i < 6; i++) modules += EAN_L[Number(full12[i])];
  modules += "01010";
  for (let i = 6; i < 12; i++) modules += EAN_R[Number(full12[i])];
  modules += "101";
  return { format, value: full12, checkDigit: expected, modules };
}

export function renderBarcodeSvg(
  encoded: EncodedBarcode,
  options?: { barWidth?: number; height?: number; showText?: boolean; bg?: string; fg?: string },
): string {
  const barW = Math.max(1, options?.barWidth ?? 2);
  const height = Math.max(40, options?.height ?? 90);
  const showText = options?.showText ?? true;
  const bg = options?.bg ?? "#ffffff";
  const fg = options?.fg ?? "#09090b";
  const quiet = barW * 10;
  const totalW = encoded.modules.length * barW + quiet * 2;
  const totalH = height + (showText ? 28 : 16);

  const rects: string[] = [];
  let runStart = -1;
  for (let i = 0; i <= encoded.modules.length; i++) {
    if (i < encoded.modules.length && encoded.modules[i] === "1") {
      if (runStart === -1) runStart = i;
    } else if (runStart !== -1) {
      const x = quiet + runStart * barW;
      const w = (i - runStart) * barW;
      rects.push(`<rect x="${x}" y="8" width="${w}" height="${height}" fill="${fg}" />`);
      runStart = -1;
    }
  }

  const label = showText
    ? `<text x="${totalW / 2}" y="${height + 24}" text-anchor="middle" font-family="monospace" font-size="14" font-weight="600" fill="${fg}">${encoded.value}</text>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}"><rect width="100%" height="100%" fill="${bg}" />${rects.join("")}${label}</svg>`;
}
