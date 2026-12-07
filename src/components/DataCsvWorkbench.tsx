"use client";

import { useMemo, useRef, useState } from "react";
import { Check, Copy, Download, Upload } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  analyzeCsvMissing,
  buildHistogramBins,
  mergeCsvColumns,
  parseCsvTable,
  serializeCsvTable,
  sortAndFilterCsv,
  splitCsvColumn,
} from "@/lib/engines/data-csv";

export const DATA_CSV_SLUGS = new Set([
  "csv-chart",
  "csv-missing",
  "csv-split-column",
  "csv-merge-columns",
  "csv-sort-filter",
  "csv-formatter",
]);

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const TEXTAREA_CLS =
  "w-full rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs leading-relaxed text-zinc-900 outline-none transition focus:border-zinc-400 focus:bg-white dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-zinc-600";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

function downloadText(content: string, filename: string, mime = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CopyButton({ text, label = "Copy CSV" }: { text: string; label?: string }) {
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

const SAMPLE_SALES_CSV = `month,revenue,orders,visitors
Jan,12400,210,3200
Feb,14800,245,3800
Mar,17900,302,4450
Apr,16200,278,4120
May,21500,365,5300
Jun,24900,418,6100`;

const SAMPLE_MISSING_CSV = `id,name,email,city,score
1,Ada Lovelace,ada@allkit.dev,London,98
2,Grace Hopper,,New York,99
3,Alan Turing,alan@allkit.dev,N/A,
4,Linus Torvalds,linus@kernel.org,Portland,95
5,Katherine Johnson,katherine@nasa.gov,,100`;

const SAMPLE_SPLIT_CSV = `id,full_name,location
1,Ada Lovelace,London - UK
2,Grace Hopper,New York - US
3,Margaret Hamilton,Cambridge - US`;

const SAMPLE_MERGE_CSV = `first_name,last_name,department,city
Ada,Lovelace,Engineering,London
Grace,Hopper,Architecture,New York
Alan,Turing,Research,Manchester`;

const CHART_COLORS = ["#2563eb", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16"];

export default function DataCsvWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "csv-chart":
      return <CsvChartTool />;
    case "csv-missing":
      return <CsvMissingTool />;
    case "csv-split-column":
      return <CsvSplitColumnTool />;
    case "csv-merge-columns":
      return <CsvMergeColumnsTool />;
    case "csv-sort-filter":
      return <CsvSortFilterTool />;
    case "csv-formatter":
      return <CsvFormatterTool />;
    default:
      return null;
  }
}

function CsvUploadButton({ onLoad }: { onLoad: (txt: string) => void }) {
  return (
    <label className={`${SECONDARY_BTN} cursor-pointer`}>
      <Upload className="h-3.5 w-3.5" /> Load CSV
      <input
        type="file"
        accept=".csv,.tsv,.txt"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          onLoad(await f.text());
        }}
      />
    </label>
  );
}

function CsvChartTool() {
  const [csv, setCsv] = useState(SAMPLE_SALES_CSV);
  const [chartType, setChartType] = useState<"bar" | "line" | "histogram" | "scatter" | "pie">("bar");
  const [xCol, setXCol] = useState(0);
  const [yCol, setYCol] = useState(1);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const table = useMemo(() => parseCsvTable(csv), [csv]);
  const safeX = Math.min(xCol, Math.max(0, table.headers.length - 1));
  const safeY = Math.min(yCol, Math.max(0, table.headers.length - 1));

  const points = useMemo(
    () =>
      table.rows.map((r, i) => ({
        label: r[safeX] || `#${i + 1}`,
        xNum: Number(r[safeX]),
        yNum: Number(r[safeY]),
      })),
    [table.rows, safeX, safeY],
  );

  const validY = points.filter((p) => Number.isFinite(p.yNum));
  const maxY = Math.max(1, ...validY.map((p) => p.yNum));
  const histBins = useMemo(() => buildHistogramBins(validY.map((p) => p.yNum), 6), [validY]);

  const exportSvg = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    downloadText(xml, `allkit-${chartType}-chart.svg`, "image/svg+xml;charset=utf-8");
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <CsvUploadButton onLoad={setCsv} />
          <select value={chartType} onChange={(e) => setChartType(e.target.value as typeof chartType)} className={INPUT_CLS}>
            <option value="bar">Bar Chart</option>
            <option value="line">Line Chart</option>
            <option value="histogram">Histogram</option>
            <option value="scatter">Scatter Plot</option>
            <option value="pie">Pie Chart</option>
          </select>
          {table.headers.length > 0 && (
            <>
              <select value={safeX} onChange={(e) => setXCol(Number(e.target.value))} className={INPUT_CLS}>
                {table.headers.map((h, i) => (
                  <option key={h + i} value={i}>X: {h}</option>
                ))}
              </select>
              <select value={safeY} onChange={(e) => setYCol(Number(e.target.value))} className={INPUT_CLS}>
                {table.headers.map((h, i) => (
                  <option key={h + i} value={i}>Y: {h}</option>
                ))}
              </select>
            </>
          )}
        </div>
        <button type="button" onClick={exportSvg} className={PRIMARY_BTN}>
          <Download className="h-4 w-4" /> Export SVG
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="min-w-0 space-y-1.5 lg:col-span-2">
          <label className="text-xs font-medium text-zinc-500">CSV Data ({table.rows.length} rows)</label>
          <textarea rows={12} value={csv} onChange={(e) => setCsv(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5 lg:col-span-3">
          <label className="text-xs font-medium text-zinc-500">Interactive SVG Chart</label>
          <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
            {validY.length === 0 ? (
              <div className="py-16 text-center text-xs text-zinc-500">Select a numeric Y column to plot data.</div>
            ) : (
              <svg ref={svgRef} viewBox="0 0 600 320" className="h-auto w-full" xmlns="http://www.w3.org/2000/svg">
                <rect width="600" height="320" fill="transparent" />
                {chartType === "bar" && (
                  <>
                    <line x1="56" y1="270" x2="575" y2="270" stroke="#71717a" strokeWidth="1" />
                    <line x1="56" y1="24" x2="56" y2="270" stroke="#71717a" strokeWidth="1" />
                    {validY.map((p, i) => {
                      const slot = 510 / validY.length;
                      const w = Math.max(8, slot * 0.68);
                      const h = (Math.max(0, p.yNum) / maxY) * 230;
                      const x = 64 + i * slot + (slot - w) / 2;
                      const y = 270 - h;
                      return (
                        <g key={i}>
                          <rect x={x} y={y} width={w} height={h} rx="4" fill={CHART_COLORS[i % CHART_COLORS.length]} />
                          <text x={x + w / 2} y={288} textAnchor="middle" fontSize="11" fill="#71717a">
                            {p.label.slice(0, 8)}
                          </text>
                          <text x={x + w / 2} y={Math.max(18, y - 5)} textAnchor="middle" fontSize="10" fill="#71717a">
                            {p.yNum}
                          </text>
                        </g>
                      );
                    })}
                  </>
                )}

                {chartType === "line" && (
                  <>
                    <line x1="56" y1="270" x2="575" y2="270" stroke="#71717a" strokeWidth="1" />
                    <line x1="56" y1="24" x2="56" y2="270" stroke="#71717a" strokeWidth="1" />
                    <polyline
                      fill="none"
                      stroke="#2563eb"
                      strokeWidth="3"
                      points={validY
                        .map((p, i) => {
                          const x = 68 + (i / Math.max(1, validY.length - 1)) * 490;
                          const y = 270 - (Math.max(0, p.yNum) / maxY) * 230;
                          return `${x},${y}`;
                        })
                        .join(" ")}
                    />
                    {validY.map((p, i) => {
                      const x = 68 + (i / Math.max(1, validY.length - 1)) * 490;
                      const y = 270 - (Math.max(0, p.yNum) / maxY) * 230;
                      return (
                        <g key={i}>
                          <circle cx={x} cy={y} r="4.5" fill="#2563eb" />
                          <text x={x} y={288} textAnchor="middle" fontSize="11" fill="#71717a">
                            {p.label.slice(0, 8)}
                          </text>
                        </g>
                      );
                    })}
                  </>
                )}

                {chartType === "histogram" && (
                  <>
                    <line x1="56" y1="270" x2="575" y2="270" stroke="#71717a" strokeWidth="1" />
                    {histBins.map((b, i) => {
                      const maxC = Math.max(1, ...histBins.map((x) => x.count));
                      const slot = 510 / histBins.length;
                      const w = slot - 6;
                      const h = (b.count / maxC) * 225;
                      const x = 60 + i * slot;
                      const y = 270 - h;
                      return (
                        <g key={i}>
                          <rect x={x} y={y} width={w} height={h} rx="3" fill="#0ea5e9" />
                          <text x={x + w / 2} y={y - 5} textAnchor="middle" fontSize="11" fill="#71717a">{b.count}</text>
                          <text x={x + w / 2} y={288} textAnchor="middle" fontSize="9" fill="#71717a">{b.label}</text>
                        </g>
                      );
                    })}
                  </>
                )}

                {chartType === "scatter" && (() => {
                  const pts = validY.map((p, i) => ({ x: Number.isFinite(p.xNum) ? p.xNum : i + 1, y: p.yNum }));
                  const minX = Math.min(...pts.map((p) => p.x));
                  const maxX = Math.max(minX + 1, ...pts.map((p) => p.x));
                  return (
                    <>
                      <line x1="56" y1="270" x2="575" y2="270" stroke="#71717a" strokeWidth="1" />
                      <line x1="56" y1="24" x2="56" y2="270" stroke="#71717a" strokeWidth="1" />
                      {pts.map((p, i) => {
                        const cx = 68 + ((p.x - minX) / (maxX - minX)) * 490;
                        const cy = 270 - (Math.max(0, p.y) / maxY) * 230;
                        return <circle key={i} cx={cx} cy={cy} r="5.5" fill={CHART_COLORS[i % CHART_COLORS.length]} />;
                      })}
                    </>
                  );
                })()}

                {chartType === "pie" && (() => {
                  const pos = validY.filter((p) => p.yNum > 0);
                  const total = pos.reduce((s, p) => s + p.yNum, 0) || 1;
                  return (
                    <g>
                      {pos.map((p, i) => {
                        const startVal = pos.slice(0, i).reduce((s, x) => s + x.yNum, 0);
                        const a0 = (startVal / total) * Math.PI * 2 - Math.PI / 2;
                        const a1 = ((startVal + p.yNum) / total) * Math.PI * 2 - Math.PI / 2;
                        const r = 110;
                        const cx = 190;
                        const cy = 160;
                        const x0 = cx + r * Math.cos(a0);
                        const y0 = cy + r * Math.sin(a0);
                        const x1 = cx + r * Math.cos(a1);
                        const y1 = cy + r * Math.sin(a1);
                        const large = a1 - a0 > Math.PI ? 1 : 0;
                        return (
                          <g key={i}>
                            <path
                              d={`M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`}
                              fill={CHART_COLORS[i % CHART_COLORS.length]}
                            />
                            <rect x="345" y={38 + i * 24} width="12" height="12" rx="2" fill={CHART_COLORS[i % CHART_COLORS.length]} />
                            <text x="365" y={48 + i * 24} fontSize="12" fill="#71717a">
                              {p.label} ({((p.yNum / total) * 100).toFixed(1)}%)
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  );
                })()}
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function CsvMissingTool() {
  const [csv, setCsv] = useState(SAMPLE_MISSING_CSV);
  const [treatNa, setTreatNa] = useState(true);
  const report = useMemo(() => analyzeCsvMissing(csv, treatNa), [csv, treatNa]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <CsvUploadButton onLoad={setCsv} />
          <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
            <input type="checkbox" checked={treatNa} onChange={(e) => setTreatNa(e.target.checked)} />
            Treat &quot;N/A&quot;, &quot;null&quot;, &quot;NaN&quot;, &quot;-&quot; as missing
          </label>
        </div>
        <span className="font-mono text-xs text-zinc-500">
          Complete rows: {report.completeRows}/{report.totalRows} · Missing cells: {report.totalMissing}/{report.totalCells}
        </span>
      </div>

      <textarea rows={7} value={csv} onChange={(e) => setCsv(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />

      <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-xs">
          <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2">Column</th>
              <th className="px-3 py-2">Filled</th>
              <th className="px-3 py-2">Missing</th>
              <th className="px-3 py-2">Missing %</th>
              <th className="px-3 py-2">Missing Row Lines</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200 font-mono dark:divide-zinc-800">
            {report.stats.map((s) => (
              <tr key={s.column} className="bg-white dark:bg-zinc-950">
                <td className="px-3 py-2 font-semibold">{s.column}</td>
                <td className="px-3 py-2 text-emerald-700 dark:text-emerald-400">{s.filledCount}</td>
                <td className={`px-3 py-2 font-semibold ${s.missingCount > 0 ? "text-red-600 dark:text-red-400" : "text-zinc-400"}`}>
                  {s.missingCount}
                </td>
                <td className="px-3 py-2">{s.missingPct}%</td>
                <td className="px-3 py-2 text-zinc-500">{s.sampleMissingRows.length ? s.sampleMissingRows.join(", ") : "None"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CsvSplitColumnTool() {
  const [csv, setCsv] = useState(SAMPLE_SPLIT_CSV);
  const [columnIndex, setColumnIndex] = useState(1);
  const [delimiter, setDelimiter] = useState(" ");
  const [keepOriginal, setKeepOriginal] = useState(false);

  const parsed = useMemo(() => parseCsvTable(csv), [csv]);
  const res = useMemo(
    () => splitCsvColumn(csv, { columnIndex, delimiter, keepOriginal }),
    [csv, columnIndex, delimiter, keepOriginal],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <CsvUploadButton onLoad={setCsv} />
          <select value={columnIndex} onChange={(e) => setColumnIndex(Number(e.target.value))} className={INPUT_CLS}>
            {parsed.headers.map((h, i) => (
              <option key={h + i} value={i}>Split: {h}</option>
            ))}
          </select>
          <input
            type="text"
            value={delimiter}
            onChange={(e) => setDelimiter(e.target.value)}
            placeholder="Delimiter (e.g. space, -)"
            className={`${INPUT_CLS} w-32 font-mono`}
          />
          <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
            <input type="checkbox" checked={keepOriginal} onChange={(e) => setKeepOriginal(e.target.checked)} /> Keep original
          </label>
        </div>
        <div className="flex items-center gap-2">
          <CopyButton text={res.csv} />
          <button type="button" onClick={() => downloadText(res.csv, "split-columns.csv")} className={PRIMARY_BTN}>
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Input CSV</label>
          <textarea rows={11} value={csv} onChange={(e) => setCsv(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Split Output ({res.table.headers.length} columns)</label>
          <pre className={`${TEXTAREA_CLS} min-h-[16.5rem] max-w-full overflow-x-auto whitespace-pre`}>{res.csv}</pre>
        </div>
      </div>
    </div>
  );
}

function CsvMergeColumnsTool() {
  const [csv, setCsv] = useState(SAMPLE_MERGE_CSV);
  const [selectedCols, setSelectedCols] = useState<number[]>([0, 1]);
  const [separator, setSeparator] = useState(" ");
  const [newName, setNewName] = useState("full_name");
  const [removeSource, setRemoveSource] = useState(true);

  const parsed = useMemo(() => parseCsvTable(csv), [csv]);
  const res = useMemo(
    () => mergeCsvColumns(csv, { columnIndices: selectedCols, separator, newColumnName: newName, removeSource }),
    [csv, selectedCols, separator, newName, removeSource],
  );

  const toggleCol = (idx: number) =>
    setSelectedCols((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <CsvUploadButton onLoad={setCsv} />
        <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New column name" className={`${INPUT_CLS} w-36 font-mono`} />
        <input type="text" value={separator} onChange={(e) => setSeparator(e.target.value)} placeholder="Separator" className={`${INPUT_CLS} w-24 font-mono`} />
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={removeSource} onChange={(e) => setRemoveSource(e.target.checked)} /> Remove source columns
        </label>
        <div className="ml-auto flex items-center gap-2">
          <CopyButton text={res.csv} />
          <button type="button" onClick={() => downloadText(res.csv, "merged-columns.csv")} className={PRIMARY_BTN}>
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-xs text-zinc-500">Select columns to join (in order):</span>
        {parsed.headers.map((h, i) => (
          <button
            key={h + i}
            type="button"
            onClick={() => toggleCol(i)}
            className={`rounded-lg border px-2.5 py-1 font-mono text-xs ${
              selectedCols.includes(i)
                ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                : "border-zinc-200 bg-white text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            {h}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Input CSV</label>
          <textarea rows={10} value={csv} onChange={(e) => setCsv(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Merged CSV</label>
          <pre className={`${TEXTAREA_CLS} min-h-[15rem] max-w-full overflow-x-auto whitespace-pre`}>{res.csv}</pre>
        </div>
      </div>
    </div>
  );
}

function CsvSortFilterTool() {
  const [csv, setCsv] = useState(SAMPLE_SALES_CSV);
  const [sortCol, setSortCol] = useState(1);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [filterCol, setFilterCol] = useState(1);
  const [filterOp, setFilterOp] = useState<"contains" | "equals" | "gt" | "lt" | "nonempty">("gt");
  const [filterVal, setFilterVal] = useState("15000");

  const parsed = useMemo(() => parseCsvTable(csv), [csv]);
  const res = useMemo(
    () =>
      sortAndFilterCsv(csv, {
        sortColumn: sortCol,
        sortDir,
        filterColumn: filterCol,
        filterOp,
        filterValue: filterVal,
      }),
    [csv, sortCol, sortDir, filterCol, filterOp, filterVal],
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <CsvUploadButton onLoad={setCsv} />
        <select value={sortCol} onChange={(e) => setSortCol(Number(e.target.value))} className={INPUT_CLS}>
          {parsed.headers.map((h, i) => <option key={h + i} value={i}>Sort: {h}</option>)}
        </select>
        <select value={sortDir} onChange={(e) => setSortDir(e.target.value as "asc" | "desc")} className={INPUT_CLS}>
          <option value="asc">Asc</option>
          <option value="desc">Desc</option>
        </select>
        <select value={filterCol} onChange={(e) => setFilterCol(Number(e.target.value))} className={INPUT_CLS}>
          {parsed.headers.map((h, i) => <option key={h + i} value={i}>Filter: {h}</option>)}
        </select>
        <select value={filterOp} onChange={(e) => setFilterOp(e.target.value as typeof filterOp)} className={INPUT_CLS}>
          <option value="contains">contains</option>
          <option value="equals">equals</option>
          <option value="gt">&gt; greater</option>
          <option value="lt">&lt; less</option>
          <option value="nonempty">non-empty</option>
        </select>
        <input type="text" value={filterVal} onChange={(e) => setFilterVal(e.target.value)} placeholder="Value..." className={`${INPUT_CLS} w-28 font-mono`} />
        <div className="ml-auto flex items-center gap-2">
          <CopyButton text={res.csv} />
          <button type="button" onClick={() => downloadText(res.csv, "filtered.csv")} className={PRIMARY_BTN}>
            <Download className="h-3.5 w-3.5" /> Export
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Source CSV</label>
          <textarea rows={10} value={csv} onChange={(e) => setCsv(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Matched Rows ({res.matchedRows} / {res.totalRows})</label>
          <pre className={`${TEXTAREA_CLS} min-h-[15rem] max-w-full overflow-x-auto whitespace-pre`}>{res.csv}</pre>
        </div>
      </div>
    </div>
  );
}

function CsvFormatterTool() {
  const [csv, setCsv] = useState(`name ; role ; note\n  Ada Lovelace ; Engineer ; "Built, first algorithm" \n Grace Hopper ; Architect ; Compilers `);
  const [outDelim, setOutDelim] = useState(",");
  const [quoteAll, setQuoteAll] = useState(false);
  const [trimCells, setTrimCells] = useState(true);
  const [eol, setEol] = useState<"\n" | "\r\n">("\n");

  const formatted = useMemo(() => {
    const table = parseCsvTable(csv);
    return serializeCsvTable(table, { delimiter: outDelim, quoteAll, trimCells, lineEnding: eol });
  }, [csv, outDelim, quoteAll, trimCells, eol]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <CsvUploadButton onLoad={setCsv} />
        <select value={outDelim} onChange={(e) => setOutDelim(e.target.value)} className={INPUT_CLS}>
          <option value=",">Comma (,)</option>
          <option value=";">Semicolon (;)</option>
          <option value="\t">Tab (TSV)</option>
          <option value="|">Pipe (|)</option>
        </select>
        <select value={eol} onChange={(e) => setEol(e.target.value as "\n" | "\r\n")} className={INPUT_CLS}>
          <option value="\n">LF (Unix)</option>
          <option value="\r\n">CRLF (Windows/RFC 4180)</option>
        </select>
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={trimCells} onChange={(e) => setTrimCells(e.target.checked)} /> Trim cells
        </label>
        <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
          <input type="checkbox" checked={quoteAll} onChange={(e) => setQuoteAll(e.target.checked)} /> Quote all
        </label>
        <div className="ml-auto flex items-center gap-2">
          <CopyButton text={formatted} />
          <button type="button" onClick={() => downloadText(formatted, "formatted.csv")} className={PRIMARY_BTN}>
            <Download className="h-3.5 w-3.5" /> Download
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Raw CSV (auto-detects delimiter)</label>
          <textarea rows={11} value={csv} onChange={(e) => setCsv(e.target.value)} className={TEXTAREA_CLS} spellCheck={false} />
        </div>
        <div className="min-w-0 space-y-1.5">
          <label className="text-xs font-medium text-zinc-500">Normalized RFC-4180 CSV</label>
          <pre className={`${TEXTAREA_CLS} min-h-[16.5rem] max-w-full overflow-x-auto whitespace-pre`}>{formatted}</pre>
        </div>
      </div>
    </div>
  );
}
