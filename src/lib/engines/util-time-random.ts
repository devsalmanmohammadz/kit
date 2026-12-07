// Pure TypeScript Time, Duration, ISO Calendar, Time Zone, and Random Generator Engines.

// ============================================================================
// 1. Duration & Time Arithmetic (1h 30m + 2:20:00 -> H:MM:SS & ISO 8601)
// ============================================================================

export function parseDurationToSeconds(token: string): number | null {
  const s = token.trim().toLowerCase();
  if (!s) return null;

  // Colon notation: HH:MM:SS or MM:SS
  if (/^\d+:\d{1,2}(?::\d{1,2})?$/.test(s)) {
    const parts = s.split(":").map(Number);
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  // Unit notation: 1d 2h 30m 15s
  const matches = Array.from(s.matchAll(/(\d+(?:\.\d+)?)\s*(d|days?|h|hrs?|hours?|m|mins?|minutes?|s|secs?|seconds?)/g));
  if (matches.length > 0) {
    let total = 0;
    for (const m of matches) {
      const val = Number(m[1]);
      const unit = m[2][0];
      if (unit === "d") total += val * 86400;
      else if (unit === "h") total += val * 3600;
      else if (unit === "m") total += val * 60;
      else total += val;
    }
    return Math.round(total);
  }

  if (/^\d+(?:\.\d+)?$/.test(s)) return Math.round(Number(s));
  return null;
}

export function formatSecondsToHms(totalSeconds: number): string {
  const neg = totalSeconds < 0;
  const abs = Math.abs(Math.round(totalSeconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  return `${neg ? "-" : ""}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatSecondsToIso8601(totalSeconds: number): string {
  const neg = totalSeconds < 0;
  let rem = Math.abs(Math.round(totalSeconds));
  const d = Math.floor(rem / 86400);
  rem %= 86400;
  const h = Math.floor(rem / 3600);
  rem %= 3600;
  const m = Math.floor(rem / 60);
  const s = rem % 60;
  const datePart = d > 0 ? `${d}D` : "";
  const timePart = [h ? `${h}H` : "", m ? `${m}M` : "", s || (!d && !h && !m) ? `${s}S` : ""].join("");
  return `${neg ? "-" : ""}P${datePart}${timePart ? `T${timePart}` : ""}`;
}

export function evaluateDurationExpression(input: string): {
  totalSeconds: number;
  hms: string;
  iso8601: string;
  decimalHours: number;
  totalMinutes: number;
  error?: string;
} {
  const cleaned = input.trim();
  if (!cleaned) {
    return { totalSeconds: 0, hms: "00:00:00", iso8601: "PT0S", decimalHours: 0, totalMinutes: 0, error: "Enter durations like 1h 30m + 2:20:00 - 15m." };
  }
  const tokens = cleaned.split(/\s*([+-])\s*/).filter(Boolean);
  let total = 0;
  let sign = 1;
  let parsedAny = false;
  for (const tok of tokens) {
    if (tok === "+") {
      sign = 1;
    } else if (tok === "-") {
      sign = -1;
    } else {
      const sec = parseDurationToSeconds(tok);
      if (sec === null) {
        return { totalSeconds: 0, hms: "", iso8601: "", decimalHours: 0, totalMinutes: 0, error: `Could not parse duration '${tok}'.` };
      }
      total += sign * sec;
      parsedAny = true;
    }
  }
  if (!parsedAny) {
    return { totalSeconds: 0, hms: "", iso8601: "", decimalHours: 0, totalMinutes: 0, error: "No valid durations found." };
  }
  return {
    totalSeconds: total,
    hms: formatSecondsToHms(total),
    iso8601: formatSecondsToIso8601(total),
    decimalHours: +(total / 3600).toFixed(4),
    totalMinutes: +(total / 60).toFixed(2),
  };
}

// ============================================================================
// 2. ISO Week Number, Relative Time, Working Days & Add/Subtract Days
// ============================================================================

export function getIsoWeekInfo(dateStr: string): {
  isoWeek: number;
  isoYear: number;
  dayOfYear: number;
  quarter: number;
  weekStart: string;
  weekEnd: string;
  weekdayName: string;
  error?: string;
} {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) {
    return { isoWeek: 0, isoYear: 0, dayOfYear: 0, quarter: 0, weekStart: "", weekEnd: "", weekdayName: "", error: "Use YYYY-MM-DD date format." };
  }
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo || dt.getUTCDate() !== d) {
    return { isoWeek: 0, isoYear: 0, dayOfYear: 0, quarter: 0, weekStart: "", weekEnd: "", weekdayName: "", error: "Invalid calendar date." };
  }

  const startOfYear = new Date(Date.UTC(y, 0, 1));
  const dayOfYear = Math.floor((dt.getTime() - startOfYear.getTime()) / 86400000) + 1;
  const quarter = Math.floor(mo / 3) + 1;

  // ISO week calculation (Monday = 1 ... Sunday = 7)
  const dayNum = dt.getUTCDay() || 7;
  const thu = new Date(dt.getTime());
  thu.setUTCDate(thu.getUTCDate() + 4 - dayNum);
  const isoYear = thu.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const isoWeek = Math.ceil(((thu.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

  const mon = new Date(dt.getTime());
  mon.setUTCDate(mon.getUTCDate() - (dayNum - 1));
  const sun = new Date(mon.getTime());
  sun.setUTCDate(sun.getUTCDate() + 6);

  const weekdayName = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(dt);
  return {
    isoWeek,
    isoYear,
    dayOfYear,
    quarter,
    weekStart: mon.toISOString().slice(0, 10),
    weekEnd: sun.toISOString().slice(0, 10),
    weekdayName,
  };
}

export function formatRelativeTimeBetween(targetIso: string, baseDate: Date = new Date()): {
  relative: string;
  diffSeconds: number;
  exactBreakdown: string;
  error?: string;
} {
  const target = new Date(targetIso);
  if (Number.isNaN(target.getTime())) {
    return { relative: "", diffSeconds: 0, exactBreakdown: "", error: "Enter a valid date/time." };
  }
  const diffSec = Math.round((target.getTime() - baseDate.getTime()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  let relative: string;
  if (abs < 60) relative = rtf.format(diffSec, "second");
  else if (abs < 3600) relative = rtf.format(Math.round(diffSec / 60), "minute");
  else if (abs < 86400) relative = rtf.format(Math.round(diffSec / 3600), "hour");
  else if (abs < 86400 * 30) relative = rtf.format(Math.round(diffSec / 86400), "day");
  else if (abs < 86400 * 365) relative = rtf.format(Math.round(diffSec / (86400 * 30)), "month");
  else relative = rtf.format(Math.round(diffSec / (86400 * 365)), "year");

  const days = Math.floor(abs / 86400);
  const hours = Math.floor((abs % 86400) / 3600);
  const mins = Math.floor((abs % 3600) / 60);
  const exactBreakdown = `${days}d ${hours}h ${mins}m ${diffSec >= 0 ? "from now" : "ago"}`;
  return { relative, diffSeconds: diffSec, exactBreakdown };
}

export function calculateWorkingDays(
  startStr: string,
  endStr: string,
  holidayInput = "",
  inclusive = true,
): {
  workingDays: number;
  calendarDays: number;
  weekendDays: number;
  holidaysSkipped: number;
  error?: string;
} {
  const s = new Date(`${startStr}T00:00:00Z`);
  const e = new Date(`${endStr}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
    return { workingDays: 0, calendarDays: 0, weekendDays: 0, holidaysSkipped: 0, error: "Enter valid start and end dates." };
  }
  if (e < s) {
    return { workingDays: 0, calendarDays: 0, weekendDays: 0, holidaysSkipped: 0, error: "End date must be on or after start date." };
  }
  const holidays = new Set(
    holidayInput
      .split(/[\n,;]+/)
      .map((x) => x.trim())
      .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)),
  );

  let workingDays = 0;
  let weekendDays = 0;
  let holidaysSkipped = 0;
  let calendarDays = 0;

  const cur = new Date(s.getTime());
  while (cur < e || (inclusive && cur.getTime() === e.getTime())) {
    calendarDays++;
    const dow = cur.getUTCDay();
    const iso = cur.toISOString().slice(0, 10);
    if (dow === 0 || dow === 6) {
      weekendDays++;
    } else if (holidays.has(iso)) {
      holidaysSkipped++;
    } else {
      workingDays++;
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
    if (calendarDays > 36600) break;
  }

  return { workingDays, calendarDays, weekendDays, holidaysSkipped };
}

export function addSubtractDays(
  dateStr: string,
  deltaDays: number,
  businessDaysOnly = false,
): { resultDate: string; weekday: string; error?: string } {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return { resultDate: "", weekday: "", error: "Enter a valid base date." };
  const steps = Math.trunc(deltaDays);
  if (!businessDaysOnly) {
    dt.setUTCDate(dt.getUTCDate() + steps);
  } else {
    const dir = steps >= 0 ? 1 : -1;
    let remaining = Math.abs(steps);
    while (remaining > 0) {
      dt.setUTCDate(dt.getUTCDate() + dir);
      const dow = dt.getUTCDay();
      if (dow !== 0 && dow !== 6) remaining--;
    }
  }
  return {
    resultDate: dt.toISOString().slice(0, 10),
    weekday: new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(dt),
  };
}

// ============================================================================
// 3. Time Zone Converter & World Clock
// ============================================================================

export const WORLD_TIMEZONES = [
  { label: "UTC", tz: "UTC" },
  { label: "San Francisco (PT)", tz: "America/Los_Angeles" },
  { label: "New York (ET)", tz: "America/New_York" },
  { label: "São Paulo", tz: "America/Sao_Paulo" },
  { label: "London (UK)", tz: "Europe/London" },
  { label: "Berlin / Paris (CET)", tz: "Europe/Berlin" },
  { label: "Dubai (GST)", tz: "Asia/Dubai" },
  { label: "Mumbai / Delhi (IST)", tz: "Asia/Kolkata" },
  { label: "Singapore", tz: "Asia/Singapore" },
  { label: "Tokyo (JST)", tz: "Asia/Tokyo" },
  { label: "Sydney (AET)", tz: "Australia/Sydney" },
];

export function formatMomentInZone(date: Date, timeZone: string): {
  time: string;
  date: string;
  offset: string;
} {
  const time = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(date);
  const dateStr = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "shortOffset",
  }).formatToParts(date);
  const offset = parts.find((p) => p.type === "timeZoneName")?.value ?? timeZone;
  return { time, date: dateStr, offset };
}

// ============================================================================
// 4. Random Color & Random Name Generators (crypto.getRandomValues)
// ============================================================================

function secureRandInt(maxExclusive: number): number {
  const arr = new Uint32Array(1);
  globalThis.crypto.getRandomValues(arr);
  return arr[0] % maxExclusive;
}

export interface GeneratedColor {
  hex: string;
  rgb: string;
  hsl: string;
  textColor: "#09090b" | "#ffffff";
}

export function generateRandomColors(count = 6): GeneratedColor[] {
  const safe = Math.max(1, Math.min(24, Math.round(count)));
  return Array.from({ length: safe }, () => {
    const r = secureRandInt(256);
    const g = secureRandInt(256);
    const b = secureRandInt(256);
    const hex = `#${[r, g, b].map((c) => c.toString(16).padStart(2, "0")).join("").toUpperCase()}`;

    const rf = r / 255;
    const gf = g / 255;
    const bf = b / 255;
    const max = Math.max(rf, gf, bf);
    const min = Math.min(rf, gf, bf);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rf) h = (gf - bf) / d + (gf < bf ? 6 : 0);
      else if (max === gf) h = (bf - rf) / d + 2;
      else h = (rf - gf) / d + 4;
      h *= 60;
    }
    const luminance = 0.2126 * rf + 0.7152 * gf + 0.0722 * bf;
    return {
      hex,
      rgb: `rgb(${r}, ${g}, ${b})`,
      hsl: `hsl(${Math.round(h)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`,
      textColor: luminance > 0.56 ? "#09090b" : "#ffffff",
    };
  });
}

const RAND_FIRST = [
  "Aria", "Caleb", "Naomi", "Mateo", "Priya", "Owen", "Zara", "Julian", "Mina", "Theo",
  "Layla", "Elias", "Klara", "Rowan", "Sienna", "Darius", "Freya", "Nolan", "Tessa", "Kiran",
];
const RAND_LAST = [
  "Mercer", "Vargas", "Sato", "Osei", "Keller", "Bhatia", "Lind", "Alvarez", "Novak", "Haddad",
  "Quinn", "Morin", "Chou", "Bauer", "Sterling", "Reyes", "Kowalski", "Park", "Bennett", "Solis",
];
const ADJECTIVES = ["swift", "bright", "cobalt", "solar", "quiet", "lunar", "cedar", "amber", "nordic", "pixel"];
const NOUNS = ["falcon", "otter", "ridge", "comet", "harbor", "lynx", "quartz", "summit", "beacon", "prism"];

export function generateRandomNames(count = 10): Array<{ fullName: string; username: string; email: string }> {
  const safe = Math.max(1, Math.min(100, Math.round(count)));
  return Array.from({ length: safe }, () => {
    const first = RAND_FIRST[secureRandInt(RAND_FIRST.length)];
    const last = RAND_LAST[secureRandInt(RAND_LAST.length)];
    const adj = ADJECTIVES[secureRandInt(ADJECTIVES.length)];
    const noun = NOUNS[secureRandInt(NOUNS.length)];
    const num = 10 + secureRandInt(90);
    const username = `${adj}_${noun}${num}`;
    return {
      fullName: `${first} ${last}`,
      username,
      email: `${first.toLowerCase()}.${last.toLowerCase()}${num}@example.com`,
    };
  });
}
