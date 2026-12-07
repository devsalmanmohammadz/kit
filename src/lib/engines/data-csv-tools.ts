// Pure TypeScript RFC-4180 CSV Data Processing Engine:
// Missing value analyzer, column splitter, column merger, sort & filter,
// formatter/normalizer, and chart series builder.

export interface CsvTable {
  headers: string[];
  rows: string[][];
}

export function parseCsvTable(input: string, delimiter = ","): { table: CsvTable; error?: string } {
  const src = input.replace(/^\uFEFF/, "");
  if (!src.trim()) return { table: { headers: [], rows: [] }, error: "Paste CSV data to inspect or transform." };

  const records: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const next = src[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell);
      records.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    records.push(row);
  }

  const nonEmpty = records.filter((r) => !(r.length === 1 && r[0] === ""));
  if (nonEmpty.length === 0) return { table: { headers: [], rows: [] }, error: "No rows found in CSV." };

  const headers = nonEmpty[0];
  const width = headers.length;
  const rows = nonEmpty.slice(1).map((r) => {
    const norm = r.slice(0, width);
    while (norm.length < width) norm.push("");
    return norm;
  });

  return { table: { headers, rows } };
}

export function serializeCsvTable(
  table: CsvTable,
  options: {
    delimiter?: string;
    quoteMode?: "minimal" | "always";
    trimCells?: boolean;
    lineEnding?: "\n" | "\r\n";
  } = {},
): string {
  const delim = options.delimiter ?? ",";
  const quoteAll = options.quoteMode === "always";
  const trim = options.trimCells ?? false;
  const eol = options.lineEnding ?? "\n";

  const formatCell = (raw: string) => {
    const val = trim ? raw.trim() : raw;
    if (quoteAll || val.includes(delim) || val.includes('"') || val.includes("\n") || val.includes("\r")) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  return [table.headers, ...table.rows]
    .map((r) => r.map(formatCell).join(delim))
    .join(eol);
}

export interface MissingColumnReport {
  column: string;
  missingCount: number;
  filledCount: number;
  completenessPct: number;
  sampleMissingRows: number[];
}

export function analyzeCsvMissingValues(table: CsvTable): {
  totalCells: number;
  totalMissing: number;
  overallCompletenessPct: number;
  columns: MissingColumnReport[];
} {
  const totalRows = table.rows.length;
  const totalCells = totalRows * table.headers.length;
  let totalMissing = 0;

  const columns: MissingColumnReport[] = table.headers.map((col, idx) => {
    let missingCount = 0;
    const sampleMissingRows: number[] = [];
    table.rows.forEach((row, rIdx) => {
      const val = (row[idx] ?? "").trim();
      if (val === "" || /^(null|na|n\/a|nan|undefined|-)$/i.test(val)) {
        missingCount++;
        if (sampleMissingRows.length < 8) sampleMissingRows.push(rIdx + 2); // 1-based line incl header
      }
    });
    totalMissing += missingCount;
    const filledCount = totalRows - missingCount;
    const completenessPct = totalRows > 0 ? +((filledCount / totalRows) * 100).toFixed(1) : 100;
    return { column: col, missingCount, filledCount, completenessPct, sampleMissingRows };
  });

  const overallCompletenessPct = totalCells > 0 ? +(((totalCells - totalMissing) / totalCells) * 100).toFixed(1) : 100;
  return { totalCells, totalMissing, overallCompletenessPct, columns };
}

export function splitCsvColumn(
  table: CsvTable,
  colIndex: number,
  separator: string,
  maxParts = 4,
  keepOriginal = false,
): CsvTable {
  if (colIndex < 0 || colIndex >= table.headers.length) return table;
  const sep = separator || " ";
  const splitRows = table.rows.map((r) => (r[colIndex] ?? "").split(sep).map((s) => s.trim()));
  const detectedParts = Math.min(
    Math.max(2, maxParts),
    Math.max(2, ...splitRows.map((p) => p.length)),
  );
  const baseName = table.headers[colIndex];
  const newColNames = Array.from({ length: detectedParts }, (_, i) => `${baseName}_${i + 1}`);

  const nextHeaders = [
    ...table.headers.slice(0, colIndex),
    ...(keepOriginal ? [baseName] : []),
    ...newColNames,
    ...table.headers.slice(colIndex + 1),
  ];

  const nextRows = table.rows.map((r, idx) => {
    const parts = splitRows[idx];
    const padded = Array.from({ length: detectedParts }, (_, i) => parts[i] ?? "");
    return [
      ...r.slice(0, colIndex),
      ...(keepOriginal ? [r[colIndex]] : []),
      ...padded,
      ...r.slice(colIndex + 1),
    ];
  });

  return { headers: nextHeaders, rows: nextRows };
}

export function mergeCsvColumns(
  table: CsvTable,
  colIndices: number[],
  newColumnName: string,
  separator = " ",
  dropOriginals = false,
): CsvTable {
  const valid = colIndices.filter((i) => i >= 0 && i < table.headers.length);
  if (valid.length < 2) return table;
  const dropSet = new Set(dropOriginals ? valid : []);
  const name = newColumnName.trim() || "merged";

  const nextHeaders = [...table.headers.filter((_, i) => !dropSet.has(i)), name];
  const nextRows = table.rows.map((r) => {
    const mergedVal = valid
      .map((i) => (r[i] ?? "").trim())
      .filter(Boolean)
      .join(separator);
    return [...r.filter((_, i) => !dropSet.has(i)), mergedVal];
  });
  return { headers: nextHeaders, rows: nextRows };
}

export type CsvFilterOp = "contains" | "equals" | "startsWith" | "gt" | "lt" | "notEmpty";

export function sortAndFilterCsv(
  table: CsvTable,
  options: {
    sortCol?: number;
    sortDir?: "asc" | "desc";
    filterCol?: number;
    filterOp?: CsvFilterOp;
    filterValue?: string;
  },
): CsvTable {
  let rows = [...table.rows];

  if (options.filterCol !== undefined && options.filterCol >= 0 && options.filterCol < table.headers.length) {
    const col = options.filterCol;
    const op = options.filterOp ?? "contains";
    const fv = (options.filterValue ?? "").trim();
    if (op === "notEmpty") {
      rows = rows.filter((r) => (r[col] ?? "").trim() !== "");
    } else if (fv !== "") {
      const fvLower = fv.toLowerCase();
      const fvNum = Number(fv);
      rows = rows.filter((r) => {
        const raw = (r[col] ?? "").trim();
        const low = raw.toLowerCase();
        if (op === "contains") return low.includes(fvLower);
        if (op === "equals") return low === fvLower;
        if (op === "startsWith") return low.startsWith(fvLower);
        const num = Number(raw);
        if (Number.isNaN(num) || Number.isNaN(fvNum)) return false;
        return op === "gt" ? num > fvNum : num < fvNum;
      });
    }
  }

  if (options.sortCol !== undefined && options.sortCol >= 0 && options.sortCol < table.headers.length) {
    const col = options.sortCol;
    const dir = options.sortDir === "desc" ? -1 : 1;
    rows.sort((a, b) => {
      const av = (a[col] ?? "").trim();
      const bv = (b[col] ?? "").trim();
      const an = Number(av);
      const bn = Number(bv);
      if (av !== "" && bv !== "" && !Number.isNaN(an) && !Number.isNaN(bn)) {
        return (an - bn) * dir;
      }
      return av.localeCompare(bv) * dir;
    });
  }

  return { headers: table.headers, rows };
}

export function buildHistogramBins(values: number[], binCount = 8): Array<{ label: string; count: number }> {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return [{ label: String(min), count: values.length }];
  const bins = Math.max(2, Math.min(20, Math.round(binCount)));
  const step = (max - min) / bins;
  const counts = new Array<number>(bins).fill(0);
  for (const v of values) {
    const idx = Math.min(bins - 1, Math.floor((v - min) / step));
    counts[idx]++;
  }
  return counts.map((count, i) => ({
    label: `${(min + i * step).toFixed(1)}–${(min + (i + 1) * step).toFixed(1)}`,
    count,
  }));
}
