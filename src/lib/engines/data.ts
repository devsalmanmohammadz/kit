// Pure browser-local RFC-4180 CSV, tabular data, and statistics engines

import type { ToolResult } from "./developer";

/**
 * RFC-4180 compliant CSV parser supporting quoted fields, embedded delimiters,
 * escaped double quotes (""), and CRLF/LF line endings.
 */
export function parseDelimited(input: string, delimiter = ","): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(field);
      field = "";
    } else if (ch === "\r" && next === "\n") {
      currentRow.push(field);
      rows.push(currentRow);
      currentRow = [];
      field = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      currentRow.push(field);
      rows.push(currentRow);
      currentRow = [];
      field = "";
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || currentRow.length > 0) {
    currentRow.push(field);
    rows.push(currentRow);
  }
  return rows.filter((row) => !(row.length === 1 && row[0].trim() === ""));
}

export function serializeDelimited(rows: string[][], delimiter = ","): string {
  const escapeCell = (value: string) => {
    const needsQuote = value.includes(delimiter) || value.includes('"') || value.includes("\n") || value.includes("\r");
    return needsQuote ? `"${value.replace(/"/g, '""')}"` : value;
  };
  return rows.map((row) => row.map(escapeCell).join(delimiter)).join("\n");
}

export function csvToJson(input: string, delimiter = ","): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter CSV data with a header row." };
  const rows = parseDelimited(input.trim(), delimiter);
  if (rows.length < 2) return { output: "", error: "Provide a header row and at least one data row." };
  const headers = rows[0].map((h, i) => h.trim() || `column_${i + 1}`);
  const objects = rows.slice(1).map((row) => {
    const entry: Record<string, string | number | boolean> = {};
    headers.forEach((header, idx) => {
      const raw = (row[idx] ?? "").trim();
      if (raw === "true") entry[header] = true;
      else if (raw === "false") entry[header] = false;
      else if (raw !== "" && !Number.isNaN(Number(raw)) && !/^0\d+/.test(raw)) entry[header] = Number(raw);
      else entry[header] = raw;
    });
    return entry;
  });
  return {
    output: JSON.stringify(objects, null, 2),
    meta: { Rows: objects.length, Columns: headers.length },
  };
}

export function jsonToCsv(input: string, delimiter = ","): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter a JSON array of objects." };
  try {
    const data = JSON.parse(input);
    if (!Array.isArray(data) || !data.length || typeof data[0] !== "object" || data[0] === null) {
      return { output: "", error: "Input must be a non-empty JSON array of objects." };
    }
    const headers = [...new Set(data.flatMap((item) => (item && typeof item === "object" ? Object.keys(item) : [])))];
    const rows: string[][] = [
      headers,
      ...data.map((item) =>
        headers.map((header) => {
          const val = (item as Record<string, unknown>)[header];
          if (val === null || val === undefined) return "";
          return typeof val === "object" ? JSON.stringify(val) : String(val);
        }),
      ),
    ];
    return {
      output: serializeDelimited(rows, delimiter),
      meta: { Rows: data.length, Columns: headers.length },
    };
  } catch (err) {
    return { output: "", error: err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON." };
  }
}

export function convertCsvDelimiter(input: string, from: string, to: string): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter tabular data to convert." };
  const rows = parseDelimited(input.trim(), from);
  return {
    output: serializeDelimited(rows, to),
    meta: { Rows: rows.length, Columns: rows[0]?.length ?? 0 },
  };
}

export function analyzeCsv(input: string, delimiter = ","): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter CSV data to analyze." };
  const rows = parseDelimited(input.trim(), delimiter);
  if (!rows.length) return { output: "", error: "No rows found in CSV." };
  const headers = rows[0];
  const body = rows.slice(1);
  const inconsistentRows = body.filter((r) => r.length !== headers.length).length;
  const colSummaries = headers.map((header, idx) => {
    const vals = body.map((r) => (r[idx] ?? "").trim());
    const nonEmpty = vals.filter(Boolean);
    const unique = new Set(nonEmpty).size;
    const numeric = nonEmpty.filter((v) => !Number.isNaN(Number(v)));
    return `- ${header || `col_${idx + 1}`}: ${nonEmpty.length}/${body.length} filled, ${unique} unique${numeric.length === nonEmpty.length && nonEmpty.length > 0 ? " (numeric)" : ""}`;
  });
  return {
    output: [
      `Rows (excluding header): ${body.length}`,
      `Columns: ${headers.length}`,
      `Row width mismatches: ${inconsistentRows}`,
      "",
      "Column profile:",
      ...colSummaries,
    ].join("\n"),
    meta: { Rows: body.length, Columns: headers.length, Issues: inconsistentRows },
  };
}

export function cleanCsv(input: string, removeDuplicates = true): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter CSV data to clean." };
  const rows = parseDelimited(input.trim(), ",").map((r) => r.map((c) => c.trim()));
  if (!rows.length) return { output: "", error: "No CSV rows detected." };
  const [header, ...body] = rows;
  const nonEmpty = body.filter((r) => r.some((c) => c !== ""));
  const finalBody = removeDuplicates
    ? Array.from(new Map(nonEmpty.map((r) => [JSON.stringify(r), r])).values())
    : nonEmpty;
  return {
    output: serializeDelimited([header, ...finalBody], ","),
    meta: { InputRows: body.length, OutputRows: finalBody.length, Removed: body.length - finalBody.length },
  };
}

export function csvToSql(input: string, tableName = "records"): ToolResult {
  if (!input.trim()) return { output: "", error: "Enter CSV data with headers." };
  const rows = parseDelimited(input.trim(), ",");
  if (rows.length < 2) return { output: "", error: "Need a header row and at least one data row." };
  const cols = rows[0].map((c) => c.trim().replace(/[^a-zA-Z0-9_]/g, "_") || "col");
  const sqlLines = rows.slice(1).map((row) => {
    const vals = cols.map((_, idx) => {
      const v = (row[idx] ?? "").trim();
      if (v === "") return "NULL";
      if (!Number.isNaN(Number(v)) && !/^0\d+/.test(v)) return v;
      return `'${v.replace(/'/g, "''")}'`;
    });
    return `INSERT INTO ${tableName} (${cols.join(", ")}) VALUES (${vals.join(", ")});`;
  });
  return { output: sqlLines.join("\n"), meta: { Statements: sqlLines.length } };
}

export function computeStatistics(input: string): ToolResult {
  const nums = input
    .split(/[\s,;]+/)
    .map((token) => token.trim())
    .filter(Boolean)
    .map(Number);

  if (!nums.length || nums.some((n) => !Number.isFinite(n))) {
    return { output: "", error: "Enter valid numbers separated by spaces, commas, or newlines." };
  }

  const sorted = [...nums].sort((a, b) => a - b);
  const count = sorted.length;
  const sum = sorted.reduce((acc, n) => acc + n, 0);
  const mean = sum / count;
  const median = count % 2 === 1 ? sorted[(count - 1) / 2] : (sorted[count / 2 - 1] + sorted[count / 2]) / 2;
  const variancePop = sorted.reduce((acc, n) => acc + (n - mean) ** 2, 0) / count;
  const varianceSample = count > 1 ? sorted.reduce((acc, n) => acc + (n - mean) ** 2, 0) / (count - 1) : 0;
  const stdPop = Math.sqrt(variancePop);
  const stdSample = Math.sqrt(varianceSample);

  const percentile = (p: number) => {
    const idx = (p / 100) * (count - 1);
    const lo = Math.floor(idx);
    const hi = Math.ceil(idx);
    return lo === hi ? sorted[lo] : sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  };

  return {
    output: [
      `Count:                 ${count}`,
      `Sum:                   ${Number(sum.toFixed(6))}`,
      `Mean (Average):        ${mean.toFixed(4)}`,
      `Median (P50):          ${median.toFixed(4)}`,
      `Min / Max:             ${sorted[0]} / ${sorted[count - 1]}`,
      `Range:                 ${Number((sorted[count - 1] - sorted[0]).toFixed(6))}`,
      `Std Dev (Population):  ${stdPop.toFixed(4)}`,
      `Std Dev (Sample):      ${stdSample.toFixed(4)}`,
      `Variance (Population): ${variancePop.toFixed(4)}`,
      `P25 / P75 / P90 / P95: ${percentile(25).toFixed(2)} / ${percentile(75).toFixed(2)} / ${percentile(90).toFixed(2)} / ${percentile(95).toFixed(2)}`,
    ].join("\n"),
    meta: { Count: count, Mean: mean.toFixed(2), Median: median.toFixed(2), StdDev: stdPop.toFixed(2) },
  };
}
