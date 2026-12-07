// Pure time, duration, ISO week, working days, timezone, and color/name generator engines.

export function parseDurationToSeconds(expr: string): { seconds: number; error?: string } {
  const s = expr.trim();
  if (!s) return { seconds: 0 };

  // Support h:m:s or m:s
  const colon = /^(-)?(\d+):(\d{1,2})(?::(\d{1,2}))?$/.exec(s);
  if (colon) {
    const sign = colon[1] ? -1 : 1;
    if (colon[4] !== undefined) {
      return { seconds: sign * (Number(colon[2]) * 3600 + Number(colon[3]) * 60 + Number(colon[4])) };
    }
    return { seconds: sign * (Number(colon[2]) * 60 + Number(colon[3])) };
  }

  // Support human durations like "1d 2h 30m 15s"
  const rx = /(-?\d+(?:\.\d+)?)\s*(d|day|days|h|hr|hrs|hour|hours|m|min|mins|minute|minutes|s|sec|secs|second|seconds)/gi;
  let total = 0;
  let matched = false;
  let m: RegExpExecArray | null;
  while ((m = rx.exec(s)) !== null) {
    matched = true;
    const val = Number(m[1]);
    const unit = m[2].toLowerCase();
    if (unit.startsWith("d")) total += val * 86400;
    else if (unit.startsWith("h")) total += val * 3600;
    else if (unit.startsWith("m")) total += val * 60;
    else total += val;
  }
  if (!matched) return { seconds: 0, error: `Could not parse duration '${s}'. Try '1h 30m' or '02:15:00'.` };
  return { seconds: Math.round(total) };
}

export function evaluateDurationSum(input: string): { totalSeconds: number; hms: string; iso8601: string; error?: string } {
  const tokens = input
    .replace(/\r\n/g, "\n")
    .split(/[\n+]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  let total = 0;
  for (const tok of tokens) {
    const parsed = parseDurationToSeconds(tok);
    if (parsed.error) return { totalSeconds: 0, hms: "00:00:00", iso8601: "PT0S", error: parsed.error };
    total += parsed.seconds;
  }
  return {
    totalSeconds: total,
    hms: formatSecondsToHms(total),
    iso8601: secondsToIso8601Duration(total),
  };
}

export function formatSecondsToHms(totalSeconds: number): string {
  const sign = totalSeconds < 0 ? "-" : "";
  const abs = Math.abs(Math.round(totalSeconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  return `${sign}${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function secondsToIso8601Duration(totalSeconds: number): string {
  const sign = totalSeconds < 0 ? "-" : "";
  let rem = Math.abs(Math.round(totalSeconds));
  const d = Math.floor(rem / 86400);
  rem %= 86400;
  const h = Math.floor(rem / 3600);
  rem %= 3600;
  const m = Math.floor(rem / 60);
  const s = rem % 60;
  const datePart = d > 0 ? `${d}D` : "";
  const timePart = `${h ? `${h}H` : ""}${m ? `${m}M` : ""}${s || (!d && !h && !m) ? `${s}S` : ""}`;
  return `${sign}P${datePart}${timePart ? `T${timePart}` : ""}`;
}

export function getIsoWeekInfo(dateStr: string): {
  isoWeek: number;
  isoYear: number;
  dayOfYear: number;
  weekStart: string;
  weekEnd: string;
  quarter: number;
  error?: string;
} {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) {
    return { isoWeek: 0, isoYear: 0, dayOfYear: 0, weekStart: "", weekEnd: "", quarter: 0, error: "Invalid date." };
  }
  const dayNum = dt.getUTCDay() || 7; // Mon=1 .. Sun=7
  const thursday = new Date(dt.getTime());
  thursday.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const isoYear = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const isoWeek = Math.ceil(((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);

  const calStart = new Date(Date.UTC(dt.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((dt.getTime() - calStart.getTime()) / 86400000) + 1;

  const monday = new Date(dt.getTime());
  monday.setUTCDate(dt.getUTCDate() - (dayNum - 1));
  const sunday = new Date(monday.getTime());
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return {
    isoWeek,
    isoYear,
    dayOfYear,
    weekStart: monday.toISOString().slice(0, 10),
    weekEnd: sunday.toISOString().slice(0, 10),
    quarter: Math.floor(dt.getUTCMonth() / 3) + 1,
  };
}

export function formatRelativeTime(targetDate: Date, nowDate = new Date()): string {
  const diffSec = Math.round((targetDate.getTime() - nowDate.getTime()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (abs < 60) return rtf.format(diffSec, "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diffSec / 86400), "day");
  if (abs < 86400 * 365) return rtf.format(Math.round(diffSec / (86400 * 30)), "month");
  return rtf.format(Math.round(diffSec / (86400 * 365)), "year");
}

export function countWorkingDays(
  startDateStr: string,
  endDateStr: string,
  holidaysText = "",
): { workingDays: number; calendarDays: number; weekendDays: number; skippedHolidays: number; error?: string } {
  const s = new Date(`${startDateStr}T00:00:00Z`);
  const e = new Date(`${endDateStr}T00:00:00Z`);
  if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) {
    return { workingDays: 0, calendarDays: 0, weekendDays: 0, skippedHolidays: 0, error: "Select valid start and end dates." };
  }
  const [from, to] = s <= e ? [s, e] : [e, s];
  const holidaySet = new Set(
    holidaysText
      .split(/[\n,;]+/)
      .map((x) => x.trim())
      .filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)),
  );

  let workingDays = 0;
  let calendarDays = 0;
  let weekendDays = 0;
  let skippedHolidays = 0;
  const cur = new Date(from.getTime());
  while (cur <= to && calendarDays < 40000) {
    calendarDays++;
    const day = cur.getUTCDay();
    const iso = cur.toISOString().slice(0, 10);
    if (day === 0 || day === 6) {
      weekendDays++;
    } else if (holidaySet.has(iso)) {
      skippedHolidays++;
    } else {
      workingDays++;
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return { workingDays, calendarDays, weekendDays, skippedHolidays };
}

export function addSubtractDays(dateStr: string, deltaDays: number, businessDaysOnly = false): {
  resultDate: string;
  weekday: string;
  error?: string;
} {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return { resultDate: "", weekday: "", error: "Invalid base date." };
  const step = deltaDays >= 0 ? 1 : -1;
  let remaining = Math.abs(Math.round(deltaDays));
  if (!businessDaysOnly) {
    dt.setUTCDate(dt.getUTCDate() + Math.round(deltaDays));
  } else {
    while (remaining > 0) {
      dt.setUTCDate(dt.getUTCDate() + step);
      const dow = dt.getUTCDay();
      if (dow !== 0 && dow !== 6) remaining--;
    }
  }
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(dt);
  return { resultDate: dt.toISOString().slice(0, 10), weekday };
}

export const WORLD_TIMEZONES = [
  { city: "UTC", tz: "UTC" },
  { city: "New York", tz: "America/New_York" },
  { city: "Los Angeles", tz: "America/Los_Angeles" },
  { city: "Chicago", tz: "America/Chicago" },
  { city: "London", tz: "Europe/London" },
  { city: "Paris / Berlin", tz: "Europe/Berlin" },
  { city: "Dubai", tz: "Asia/Dubai" },
  { city: "Mumbai", tz: "Asia/Kolkata" },
  { city: "Singapore", tz: "Asia/Singapore" },
  { city: "Tokyo", tz: "Asia/Tokyo" },
  { city: "Sydney", tz: "Australia/Sydney" },
  { city: "São Paulo", tz: "America/Sao_Paulo" },
];

export function formatInTimeZone(date: Date, timeZone: string): { time: string; dateStr: string } {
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
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
  return { time, dateStr };
}

export function hslToHexAndRgb(h: number, s: number, l: number): { hex: string; rgb: string; hsl: string } {
  const sNorm = s / 100;
  const lNorm = l / 100;
  const c = (1 - Math.abs(2 * lNorm - 1)) * sNorm;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lNorm - c / 2;
  let r1 = 0, g1 = 0, b1 = 0;
  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];
  const r = Math.round((r1 + m) * 255);
  const g = Math.round((g1 + m) * 255);
  const b = Math.round((b1 + m) * 255);
  const hex = `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  return { hex, rgb: `rgb(${r}, ${g}, ${b})`, hsl: `hsl(${Math.round(h)}, ${Math.round(s)}%, ${Math.round(l)}%)` };
}

const FIRST_NAMES = ["Aria", "Mateo", "Priya", "Soren", "Nadia", "Kian", "Claire", "Devon", "Yuki", "Omar", "Tessa", "Roman", "Zara", "Liam", "Mina", "Theo"];
const LAST_NAMES = ["Vance", "Okafor", "Sato", "Lindholm", "Castillo", "Kowalski", "Patel", "Mercer", "Haddad", "Novak", "Gallagher", "Chen", "Silva", "Kerr", "Bauer", "Brooks"];
const HANDLE_ADJS = ["swift", "calm", "cobalt", "bright", "solar", "crisp", "amber", "nordic", "pixel", "lunar"];
const HANDLE_NOUNS = ["falcon", "cedar", "prism", "harbor", "orbit", "quartz", "spark", "ridge", "comet", "otter"];

export function generateRandomNames(count = 10, seed = Date.now()): Array<{ fullName: string; username: string; email: string }> {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(arr: T[]) => arr[Math.floor(next() * arr.length)];
  return Array.from({ length: Math.max(1, Math.min(100, count)) }, () => {
    const first = pick(FIRST_NAMES);
    const last = pick(LAST_NAMES);
    const num = Math.floor(10 + next() * 989);
    const username = `${pick(HANDLE_ADJS)}_${pick(HANDLE_NOUNS)}${num}`;
    return {
      fullName: `${first} ${last}`,
      username,
      email: `${first.toLowerCase()}.${last.toLowerCase()}${num}@example.com`,
    };
  });
}
