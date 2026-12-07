// Pure RFC-4180 CSV data analysis, transformation, and charting engines.

export interface CsvTable {
  headers: string[];
  rows: string[][];
}

export function detectCsvDelimiter(text: string): string {
  const firstLine = text.replace(/\r\n/g, "\n").split("\n").find((l) => l.trim().length > 0) ?? "";
  const counts = [",", ";", "\t", "|"].map((d) => ({
    d,
    n: firstLine.split(d).length - 1,
  }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 0 ? counts[0].d : ",";
}

export function parseCsvTable(input: string, delimiter?: string): CsvTable {
  const raw = input.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  if (!raw.trim()) return { headers: [], rows: [] };
  const sep = delimiter || detectCsvDelimiter(raw);

  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      if (row.some((c) => c.trim() !== "")) records.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) records.push(row);

  if (records.length === 0) return { headers: [], rows: [] };
  const headers = records[0].map((h, i) => h.trim() || `col_${i + 1}`);
  const colCount = headers.length;
  const rows = records.slice(1).map((r) => {
    const norm = r.slice(0, colCount);
    while (norm.length < colCount) norm.push("");
    return norm;
  });

  return { headers, rows };
}

export function serializeCsvTable(
  table: CsvTable,
  options: { delimiter?: string; quoteAll?: boolean; lineEnding?: "\n" | "\r\n"; trimCells?: boolean } = {},
): string {
  const sep = options.delimiter ?? ",";
  const eol = options.lineEnding ?? "\n";
  const esc = (val: string) => {
    const s = options.trimCells ? val.trim() : val;
    if (options.quoteAll || s.includes(sep) || s.includes('"') || s.includes("\n") || s.includes("\r")) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const all = [table.headers, ...table.rows];
  return all.map((r) => r.map(esc).join(sep)).join(eol);
}

export interface MissingColumnStat {
  column: string;
  totalRows: number;
  missingCount: number;
  filledCount: number;
  missingPct: number;
  sampleMissingRows: number[];
}

export function analyzeCsvMissing(input: string, treatNaAsMissing = true): {
  stats: MissingColumnStat[];
  totalCells: number;
  totalMissing: number;
  completeRows: number;
  totalRows: number;
} {
  const table = parseCsvTable(input);
  const naSet = new Set(["", "na", "n/a", "null", "none", "nan", "-"]);
  const isEmpty = (v: string) => {
    const t = v.trim();
    if (!t) return true;
    return treatNaAsMissing && naSet.has(t.toLowerCase());
  };

  const stats: MissingColumnStat[] = table.headers.map((col, colIdx) => {
    let missingCount = 0;
    const sampleMissingRows: number[] = [];
    table.rows.forEach((row, rIdx) => {
      if (isEmpty(row[colIdx] ?? "")) {
        missingCount++;
        if (sampleMissingRows.length < 8) sampleMissingRows.push(rIdx + 2);
      }
    });
    const totalRows = table.rows.length;
    return {
      column: col,
      totalRows,
      missingCount,
      filledCount: totalRows - missingCount,
      missingPct: totalRows > 0 ? +((missingCount / totalRows) * 100).toFixed(1) : 0,
      sampleMissingRows,
    };
  });

  const completeRows = table.rows.filter((r) => r.every((c) => !isEmpty(c))).length;
  const totalCells = table.rows.length * table.headers.length;
  const totalMissing = stats.reduce((s, x) => s + x.missingCount, 0);
  return { stats, totalCells, totalMissing, completeRows, totalRows: table.rows.length };
}

export function splitCsvColumn(
  input: string,
  options: { columnIndex: number; delimiter: string; keepOriginal?: boolean; newNames?: string[] },
): { csv: string; table: CsvTable } {
  const table = parseCsvTable(input);
  if (table.headers.length === 0) return { csv: "", table };
  const idx = Math.max(0, Math.min(table.headers.length - 1, options.columnIndex));
  const splitSep = options.delimiter || " ";

  const splitValues = table.rows.map((r) => (r[idx] ?? "").split(splitSep).map((s) => s.trim()));
  const maxParts = Math.max(1, ...splitValues.map((p) => p.length));
  const baseName = table.headers[idx];
  const addedHeaders = Array.from({ length: maxParts }, (_, i) =>
    options.newNames?.[i]?.trim() || `${baseName}_${i + 1}`,
  );

  const headers: string[] = [];
  table.headers.forEach((h, i) => {
    if (i === idx) {
      if (options.keepOriginal) headers.push(h);
      headers.push(...addedHeaders);
    } else {
      headers.push(h);
    }
  });

  const rows = table.rows.map((r, rIdx) => {
    const out: string[] = [];
    const parts = splitValues[rIdx];
    r.forEach((cell, i) => {
      if (i === idx) {
        if (options.keepOriginal) out.push(cell);
        for (let k = 0; k < maxParts; k++) out.push(parts[k] ?? "");
      } else {
        out.push(cell);
      }
    });
    return out;
  });

  const outTable = { headers, rows };
  return { csv: serializeCsvTable(outTable), table: outTable };
}

export function mergeCsvColumns(
  input: string,
  options: { columnIndices: number[]; separator: string; newColumnName: string; removeSource?: boolean },
): { csv: string; table: CsvTable } {
  const table = parseCsvTable(input);
  if (table.headers.length === 0 || options.columnIndices.length === 0) return { csv: input, table };
  const indices = options.columnIndices.filter((i) => i >= 0 && i < table.headers.length);
  const removeSet = options.removeSource ? new Set(indices) : new Set<number>();
  const newName = options.newColumnName.trim() || "merged";

  const headers = [
    ...table.headers.filter((_, i) => !removeSet.has(i)),
    newName,
  ];
  const rows = table.rows.map((r) => {
    const merged = indices
      .map((i) => (r[i] ?? "").trim())
      .filter((s) => s.length > 0)
      .join(options.separator);
    return [...r.filter((_, i) => !removeSet.has(i)), merged];
  });

  const outTable = { headers, rows };
  return { csv: serializeCsvTable(outTable), table: outTable };
}

export function sortAndFilterCsv(
  input: string,
  options: {
    sortColumn?: number;
    sortDir?: "asc" | "desc";
    filterColumn?: number;
    filterOp?: "contains" | "equals" | "gt" | "lt" | "nonempty";
    filterValue?: string;
  },
): { csv: string; table: CsvTable; matchedRows: number; totalRows: number } {
  const table = parseCsvTable(input);
  let rows = [...table.rows];

  const fCol = options.filterColumn;
  const fVal = (options.filterValue ?? "").trim();
  if (fCol !== undefined && fCol >= 0 && fCol < table.headers.length && (fVal || options.filterOp === "nonempty")) {
    const op = options.filterOp ?? "contains";
    rows = rows.filter((r) => {
      const cell = (r[fCol] ?? "").trim();
      if (op === "nonempty") return cell.length > 0;
      if (op === "equals") return cell.toLowerCase() === fVal.toLowerCase();
      if (op === "gt") return Number(cell) > Number(fVal);
      if (op === "lt") return Number(cell) < Number(fVal);
      return cell.toLowerCase().includes(fVal.toLowerCase());
    });
  }

  if (options.sortColumn !== undefined && options.sortColumn >= 0 && options.sortColumn < table.headers.length) {
    const col = options.sortColumn;
    const dir = options.sortDir === "desc" ? -1 : 1;
    rows.sort((a, b) => {
      const av = (a[col] ?? "").trim();
      const bv = (b[col] ?? "").trim();
      const an = Number(av);
      const bn = Number(bv);
      if (av !== "" && bv !== "" && Number.isFinite(an) && Number.isFinite(bn)) {
        return (an - bn) * dir;
      }
      return av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" }) * dir;
    });
  }

  const outTable = { headers: table.headers, rows };
  return {
    csv: serializeCsvTable(outTable),
    table: outTable,
    matchedRows: rows.length,
    totalRows: table.rows.length,
  };
}

export function buildHistogramBins(values: number[], binCount = 6): Array<{ label: string; count: number }> {
  const nums = values.filter((n) => Number.isFinite(n));
  if (nums.length === 0) return [];
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  if (min === max) return [{ label: String(min), count: nums.length }];
  const bins = Math.max(2, Math.min(20, Math.round(binCount)));
  const step = (max - min) / bins;
  const counts = Array(bins).fill(0);
  for (const n of nums) {
    const idx = Math.min(bins - 1, Math.floor((n - min) / step));
    counts[idx]++;
  }
  return counts.map((count, i) => ({
    label: `${+(min + i * step).toFixed(1)}–${+(min + (i + 1) * step).toFixed(1)}`,
    count,
  }));
}
