// Pure browser-local calculators, unit converters, math, finance, and business metrics engines

export interface CalcResult {
  summary: string;
  details: Array<{ label: string; value: string }>;
  error?: string;
}

// --- Unit Conversion ---

export type UnitDomain = "length" | "weight" | "temperature" | "speed" | "area" | "volume" | "bytes";

export const UNIT_DEFINITIONS: Record<UnitDomain, Array<{ id: string; label: string; toBase: (v: number) => number; fromBase: (v: number) => number }>> = {
  length: [
    { id: "m", label: "Meters (m)", toBase: (v) => v, fromBase: (v) => v },
    { id: "km", label: "Kilometers (km)", toBase: (v) => v * 1000, fromBase: (v) => v / 1000 },
    { id: "cm", label: "Centimeters (cm)", toBase: (v) => v / 100, fromBase: (v) => v * 100 },
    { id: "mm", label: "Millimeters (mm)", toBase: (v) => v / 1000, fromBase: (v) => v * 1000 },
    { id: "mi", label: "Miles (mi)", toBase: (v) => v * 1609.344, fromBase: (v) => v / 1609.344 },
    { id: "yd", label: "Yards (yd)", toBase: (v) => v * 0.9144, fromBase: (v) => v / 0.9144 },
    { id: "ft", label: "Feet (ft)", toBase: (v) => v * 0.3048, fromBase: (v) => v / 0.3048 },
    { id: "in", label: "Inches (in)", toBase: (v) => v * 0.0254, fromBase: (v) => v / 0.0254 },
  ],
  weight: [
    { id: "kg", label: "Kilograms (kg)", toBase: (v) => v, fromBase: (v) => v },
    { id: "g", label: "Grams (g)", toBase: (v) => v / 1000, fromBase: (v) => v * 1000 },
    { id: "mg", label: "Milligrams (mg)", toBase: (v) => v / 1e6, fromBase: (v) => v * 1e6 },
    { id: "lb", label: "Pounds (lb)", toBase: (v) => v * 0.45359237, fromBase: (v) => v / 0.45359237 },
    { id: "oz", label: "Ounces (oz)", toBase: (v) => v * 0.0283495231, fromBase: (v) => v / 0.0283495231 },
    { id: "t", label: "Metric tons (t)", toBase: (v) => v * 1000, fromBase: (v) => v / 1000 },
  ],
  temperature: [
    { id: "c", label: "Celsius (°C)", toBase: (v) => v, fromBase: (v) => v },
    { id: "f", label: "Fahrenheit (°F)", toBase: (v) => (v - 32) * (5 / 9), fromBase: (v) => v * (9 / 5) + 32 },
    { id: "k", label: "Kelvin (K)", toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 },
  ],
  speed: [
    { id: "mps", label: "Meters/sec (m/s)", toBase: (v) => v, fromBase: (v) => v },
    { id: "kmh", label: "Kilometers/hr (km/h)", toBase: (v) => v / 3.6, fromBase: (v) => v * 3.6 },
    { id: "mph", label: "Miles/hr (mph)", toBase: (v) => v * 0.44704, fromBase: (v) => v / 0.44704 },
    { id: "kn", label: "Knots (kn)", toBase: (v) => v * 0.514444, fromBase: (v) => v / 0.514444 },
  ],
  area: [
    { id: "m2", label: "Square meters (m²)", toBase: (v) => v, fromBase: (v) => v },
    { id: "km2", label: "Square km (km²)", toBase: (v) => v * 1e6, fromBase: (v) => v / 1e6 },
    { id: "ft2", label: "Square feet (ft²)", toBase: (v) => v * 0.09290304, fromBase: (v) => v / 0.09290304 },
    { id: "acre", label: "Acres", toBase: (v) => v * 4046.8564224, fromBase: (v) => v / 4046.8564224 },
    { id: "ha", label: "Hectares (ha)", toBase: (v) => v * 10000, fromBase: (v) => v / 10000 },
  ],
  volume: [
    { id: "l", label: "Liters (L)", toBase: (v) => v, fromBase: (v) => v },
    { id: "ml", label: "Milliliters (mL)", toBase: (v) => v / 1000, fromBase: (v) => v * 1000 },
    { id: "gal", label: "US Gallons (gal)", toBase: (v) => v * 3.785411784, fromBase: (v) => v / 3.785411784 },
    { id: "cup", label: "US Cups", toBase: (v) => v * 0.2365882365, fromBase: (v) => v / 0.2365882365 },
    { id: "floz", label: "US Fluid oz", toBase: (v) => v * 0.0295735296, fromBase: (v) => v / 0.0295735296 },
  ],
  bytes: [
    { id: "b", label: "Bytes (B)", toBase: (v) => v, fromBase: (v) => v },
    { id: "kb", label: "Kilobytes (KB)", toBase: (v) => v * 1024, fromBase: (v) => v / 1024 },
    { id: "mb", label: "Megabytes (MB)", toBase: (v) => v * 1024 ** 2, fromBase: (v) => v / 1024 ** 2 },
    { id: "gb", label: "Gigabytes (GB)", toBase: (v) => v * 1024 ** 3, fromBase: (v) => v / 1024 ** 3 },
    { id: "tb", label: "Terabytes (TB)", toBase: (v) => v * 1024 ** 4, fromBase: (v) => v / 1024 ** 4 },
  ],
};

export function convertUnit(domain: UnitDomain, value: number, fromId: string, toId: string): { value?: number; error?: string } {
  if (!Number.isFinite(value)) return { error: "Enter a valid number." };
  const units = UNIT_DEFINITIONS[domain];
  const from = units.find((u) => u.id === fromId);
  const to = units.find((u) => u.id === toId);
  if (!from || !to) return { error: "Select valid units." };
  const base = from.toBase(value);
  return { value: to.fromBase(base) };
}

// --- Finance & Everyday Calculators ---

export function calculatePercentage(value: number, base: number): CalcResult {
  if (!Number.isFinite(value) || !Number.isFinite(base) || base === 0) {
    return { summary: "", details: [], error: "Enter a valid non-zero base value." };
  }
  const pct = (value / base) * 100;
  const pctOf = (value / 100) * base;
  return {
    summary: `${pct.toFixed(2)}%`,
    details: [
      { label: `${value} is what % of ${base}`, value: `${pct.toFixed(2)}%` },
      { label: `${value}% of ${base}`, value: pctOf.toFixed(2) },
    ],
  };
}

export function calculatePercentageChange(fromVal: number, toVal: number): CalcResult {
  if (!Number.isFinite(fromVal) || !Number.isFinite(toVal) || fromVal === 0) {
    return { summary: "", details: [], error: "Initial value must be non-zero." };
  }
  const diff = toVal - fromVal;
  const pct = (diff / Math.abs(fromVal)) * 100;
  return {
    summary: `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`,
    details: [
      { label: "Absolute change", value: `${diff >= 0 ? "+" : ""}${diff.toFixed(2)}` },
      { label: "Direction", value: diff >= 0 ? "Increase" : "Decrease" },
    ],
  };
}

export function calculateBmi(heightCm: number, weightKg: number): CalcResult {
  if (!Number.isFinite(heightCm) || !Number.isFinite(weightKg) || heightCm <= 0 || weightKg <= 0) {
    return { summary: "", details: [], error: "Enter positive height (cm) and weight (kg)." };
  }
  const bmi = weightKg / ((heightCm / 100) ** 2);
  const category = bmi < 18.5 ? "Underweight" : bmi < 25 ? "Normal weight" : bmi < 30 ? "Overweight" : "Obese";
  const minHealthy = 18.5 * ((heightCm / 100) ** 2);
  const maxHealthy = 24.9 * ((heightCm / 100) ** 2);
  return {
    summary: `${bmi.toFixed(1)} kg/m² (${category})`,
    details: [
      { label: "BMI", value: `${bmi.toFixed(1)} kg/m²` },
      { label: "Category", value: category },
      { label: "Healthy weight range", value: `${minHealthy.toFixed(1)} – ${maxHealthy.toFixed(1)} kg` },
    ],
  };
}

export function calculateDiscount(price: number, discountPct: number): CalcResult {
  if (!Number.isFinite(price) || !Number.isFinite(discountPct) || price < 0 || discountPct < 0 || discountPct > 100) {
    return { summary: "", details: [], error: "Enter a non-negative price and discount between 0 and 100%." };
  }
  const savings = (price * discountPct) / 100;
  const finalPrice = price - savings;
  return {
    summary: finalPrice.toFixed(2),
    details: [
      { label: "Final price", value: finalPrice.toFixed(2) },
      { label: "You save", value: savings.toFixed(2) },
    ],
  };
}

export function calculateCompoundInterest(principal: number, ratePct: number, years: number, compoundsPerYear = 12): CalcResult {
  if (principal <= 0 || ratePct < 0 || years <= 0 || compoundsPerYear <= 0) {
    return { summary: "", details: [], error: "Enter positive principal, years, and non-negative interest rate." };
  }
  const r = ratePct / 100;
  const total = principal * Math.pow(1 + r / compoundsPerYear, compoundsPerYear * years);
  const interest = total - principal;
  return {
    summary: total.toFixed(2),
    details: [
      { label: "Future value", value: total.toFixed(2) },
      { label: "Total interest earned", value: interest.toFixed(2) },
      { label: "Effective annual yield", value: `${((Math.pow(1 + r / compoundsPerYear, compoundsPerYear) - 1) * 100).toFixed(2)}%` },
    ],
  };
}

export function calculateLoanEmi(principal: number, annualRatePct: number, years: number): CalcResult {
  if (principal <= 0 || annualRatePct < 0 || years <= 0) {
    return { summary: "", details: [], error: "Enter valid loan amount, annual interest rate, and tenure in years." };
  }
  const months = Math.round(years * 12);
  const monthlyRate = annualRatePct / 100 / 12;
  const emi = monthlyRate === 0
    ? principal / months
    : (principal * monthlyRate * Math.pow(1 + monthlyRate, months)) / (Math.pow(1 + monthlyRate, months) - 1);
  const totalPayment = emi * months;
  const totalInterest = totalPayment - principal;
  return {
    summary: `${emi.toFixed(2)} / month`,
    details: [
      { label: "Monthly payment (EMI)", value: emi.toFixed(2) },
      { label: "Total payment", value: totalPayment.toFixed(2) },
      { label: "Total interest", value: totalInterest.toFixed(2) },
      { label: "Total months", value: String(months) },
    ],
  };
}

export function calculateProfitMargin(cost: number, revenue: number): CalcResult {
  if (!Number.isFinite(cost) || !Number.isFinite(revenue) || revenue <= 0 || cost < 0) {
    return { summary: "", details: [], error: "Enter valid non-negative cost and positive revenue." };
  }
  const profit = revenue - cost;
  const margin = (profit / revenue) * 100;
  const markup = cost > 0 ? (profit / cost) * 100 : Infinity;
  return {
    summary: `${margin.toFixed(2)}% margin`,
    details: [
      { label: "Gross profit", value: profit.toFixed(2) },
      { label: "Profit margin", value: `${margin.toFixed(2)}%` },
      { label: "Markup", value: Number.isFinite(markup) ? `${markup.toFixed(2)}%` : "N/A" },
    ],
  };
}

export function calculateAge(birthDateStr: string, referenceDate = new Date()): CalcResult {
  if (!birthDateStr) return { summary: "", details: [], error: "Select a birth date." };
  const birth = new Date(`${birthDateStr}T00:00:00`);
  if (Number.isNaN(birth.getTime()) || birth > referenceDate) {
    return { summary: "", details: [], error: "Enter a valid birth date in the past." };
  }
  let years = referenceDate.getFullYear() - birth.getFullYear();
  let months = referenceDate.getMonth() - birth.getMonth();
  let days = referenceDate.getDate() - birth.getDate();
  if (days < 0) {
    months--;
    days += new Date(referenceDate.getFullYear(), referenceDate.getMonth(), 0).getDate();
  }
  if (months < 0) {
    years--;
    months += 12;
  }
  const totalDays = Math.floor((referenceDate.getTime() - birth.getTime()) / 86400000);
  return {
    summary: `${years} years, ${months} months, ${days} days`,
    details: [
      { label: "Exact age", value: `${years}y ${months}m ${days}d` },
      { label: "Total days lived", value: totalDays.toLocaleString() },
      { label: "Total weeks", value: Math.floor(totalDays / 7).toLocaleString() },
    ],
  };
}

export function calculateDateDifference(startStr: string, endStr: string): CalcResult {
  if (!startStr || !endStr) return { summary: "", details: [], error: "Select both start and end dates." };
  const a = new Date(`${startStr}T00:00:00`);
  const b = new Date(`${endStr}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
    return { summary: "", details: [], error: "Provide valid dates." };
  }
  const diffDays = Math.round(Math.abs(b.getTime() - a.getTime()) / 86400000);
  const start = a <= b ? a : b;
  const end = a <= b ? b : a;
  let weekdays = 0;
  const cursor = new Date(start);
  while (cursor < end) {
    const day = cursor.getDay();
    if (day !== 0 && day !== 6) weekdays++;
    cursor.setDate(cursor.getDate() + 1);
  }
  return {
    summary: `${diffDays} days`,
    details: [
      { label: "Calendar days", value: String(diffDays) },
      { label: "Weeks & days", value: `${Math.floor(diffDays / 7)} weeks, ${diffDays % 7} days` },
      { label: "Business days (Mon–Fri)", value: String(weekdays) },
    ],
  };
}

export function checkPrime(n: number): CalcResult {
  if (!Number.isInteger(n) || n < 0) {
    return { summary: "", details: [], error: "Enter a non-negative integer." };
  }
  if (n < 2) {
    return { summary: `${n} is not prime`, details: [{ label: "Number", value: String(n) }, { label: "Prime", value: "No" }] };
  }
  const factors: number[] = [];
  let rem = n;
  for (let d = 2; d * d <= rem; d++) {
    while (rem % d === 0) {
      factors.push(d);
      rem /= d;
    }
  }
  if (rem > 1) factors.push(rem);
  const isPrime = factors.length === 1 && factors[0] === n;
  return {
    summary: isPrime ? `${n} is prime` : `${n} is composite`,
    details: [
      { label: "Prime", value: isPrime ? "Yes" : "No" },
      { label: "Prime factorization", value: factors.join(" × ") },
    ],
  };
}

export function computeGcdLcm(a: number, b: number): CalcResult {
  if (!Number.isInteger(a) || !Number.isInteger(b) || (a === 0 && b === 0)) {
    return { summary: "", details: [], error: "Enter two integers (not both zero)." };
  }
  const gcd = (x: number, y: number): number => (y === 0 ? Math.abs(x) : gcd(y, x % y));
  const g = gcd(a, b);
  const lcm = a === 0 || b === 0 ? 0 : Math.abs((a / g) * b);
  return {
    summary: `GCD: ${g} · LCM: ${lcm}`,
    details: [
      { label: "Greatest Common Divisor (GCD)", value: String(g) },
      { label: "Least Common Multiple (LCM)", value: String(lcm) },
    ],
  };
}

export function toRomanNumeral(num: number): { output: string; error?: string } {
  if (!Number.isInteger(num) || num < 1 || num > 3999) {
    return { output: "", error: "Enter an integer between 1 and 3999." };
  }
  const map: Array<[number, string]> = [
    [1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"],
    [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"],
  ];
  let rem = num;
  let out = "";
  for (const [val, sym] of map) {
    while (rem >= val) { out += sym; rem -= val; }
  }
  return { output: out };
}

export function fromRomanNumeral(roman: string): { output: string; error?: string } {
  const s = roman.trim().toUpperCase();
  if (!/^[MDCLXVI]+$/.test(s)) return { output: "", error: "Enter valid Roman numerals (I, V, X, L, C, D, M)." };
  const vals: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let total = 0;
  for (let i = 0; i < s.length; i++) {
    const cur = vals[s[i]];
    const next = vals[s[i + 1]] ?? 0;
    total += cur < next ? -cur : cur;
  }
  return { output: String(total) };
}

export function calculateAspectRatio(width: number, height: number): CalcResult {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { summary: "", details: [], error: "Enter positive width and height." };
  }
  const gcd = (x: number, y: number): number => (y === 0 ? x : gcd(y, x % y));
  const w = Math.round(width);
  const h = Math.round(height);
  const g = gcd(w, h);
  return {
    summary: `${w / g}:${h / g}`,
    details: [
      { label: "Simplified ratio", value: `${w / g}:${h / g}` },
      { label: "Decimal ratio", value: (width / height).toFixed(4) },
      { label: "Megapixels", value: `${((width * height) / 1e6).toFixed(2)} MP` },
    ],
  };
}

export function formatWifiQrPayload(ssid: string, password: string, encryption: "WPA" | "WEP" | "nopass", hidden = false): string {
  const esc = (s: string) => s.replace(/([\\;,:"])/g, "\\$1");
  return `WIFI:T:${encryption};S:${esc(ssid)};P:${encryption === "nopass" ? "" : esc(password)};H:${hidden ? "true" : "false"};;`;
}
