"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Plus, Trash2 } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  calculateCagr,
  calculateDpiPrint,
  calculateElectricityCost,
  calculateExponentAndRoot,
  calculateFractions,
  calculateFuelCost,
  calculateInflation,
  calculateLogarithms,
  calculateModulo,
  calculateResolution,
  calculateRuleOf72,
  calculateRunningPace,
  calculateSavingsGoal,
  calculateSip,
  calculateTdeeCalories,
  calculateTipAndSplit,
  calculateWeightedAverage,
  compareUnitPrices,
  computeExactFactorial,
  evaluateScientificExpression,
  solveQuadratic,
  solveRatioProportion,
} from "@/lib/engines/util-math-finance";

export const UTIL_MATH_FINANCE_SLUGS = new Set([
  "scientific-calculator",
  "scientific-calculator-pro",
  "ratio-calculator",
  "proportion-calculator",
  "cagr-calculator",
  "tip-calculator",
  "split-bill",
  "dpi-calculator",
  "resolution-calculator",
  "sip-calculator",
  "inflation-calculator",
  "savings-goal",
  "rule-of-72",
  "unit-price",
  "weighted-average",
  "factorial-calculator",
  "exponent-calculator",
  "logarithm-calculator",
  "modulo-calculator",
  "quadratic-solver",
  "fraction-calculator",
  "calorie-calculator",
  "fuel-cost-calculator",
  "electricity-cost-calculator",
  "pace-calculator",
]);

const PRIMARY_BTN =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const INPUT_CLS =
  "w-full rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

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

function MetricCard({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="text-[11px] font-medium text-zinc-500">{label}</div>
      <div
        className={`mt-1 break-words font-mono text-base font-bold ${
          accent ? "text-blue-600 dark:text-blue-400" : "text-zinc-950 dark:text-zinc-100"
        }`}
      >
        {value}
      </div>
    </div>
  );
}

export default function UtilMathFinanceWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "scientific-calculator":
    case "scientific-calculator-pro":
      return <ScientificCalculatorTool pro={tool.slug === "scientific-calculator-pro"} />;
    case "factorial-calculator":
      return <FactorialTool />;
    case "fraction-calculator":
      return <FractionTool />;
    case "quadratic-solver":
      return <QuadraticTool />;
    case "ratio-calculator":
    case "proportion-calculator":
      return <RatioProportionTool />;
    case "exponent-calculator":
      return <ExponentRootTool />;
    case "logarithm-calculator":
      return <LogarithmTool />;
    case "modulo-calculator":
      return <ModuloTool />;
    case "weighted-average":
      return <WeightedAverageTool />;
    case "cagr-calculator":
      return <CagrTool />;
    case "sip-calculator":
      return <SipTool />;
    case "inflation-calculator":
      return <InflationTool />;
    case "savings-goal":
      return <SavingsGoalTool />;
    case "rule-of-72":
      return <RuleOf72Tool />;
    case "unit-price":
      return <UnitPriceTool />;
    case "tip-calculator":
    case "split-bill":
      return <TipSplitTool />;
    case "dpi-calculator":
      return <DpiTool />;
    case "resolution-calculator":
      return <ResolutionTool />;
    case "calorie-calculator":
      return <CalorieTool />;
    case "fuel-cost-calculator":
      return <FuelCostTool />;
    case "electricity-cost-calculator":
      return <ElectricityCostTool />;
    case "pace-calculator":
      return <RunningPaceTool />;
    default:
      return null;
  }
}

function ScientificCalculatorTool({ pro }: { pro: boolean }) {
  const [expr, setExpr] = useState("sin(30) + sqrt(144) * 2^3");
  const [angleMode, setAngleMode] = useState<"deg" | "rad">("deg");
  const [ans, setAns] = useState(0);
  const [history, setHistory] = useState<Array<{ expr: string; result: string }>>([]);

  const live = useMemo(() => evaluateScientificExpression(expr, { angleMode, ans }), [expr, angleMode, ans]);

  const commit = () => {
    if (live.value !== undefined && live.formatted !== undefined) {
      setAns(live.value);
      setHistory((prev) => [{ expr, result: live.formatted! }, ...prev].slice(0, 12));
    }
  };

  const keys = pro
    ? ["sin(", "cos(", "tan(", "asin(", "ln(", "log(", "log2(", "sqrt(", "cbrt(", "abs(", "pi", "e", "^", "!", "(", ")", "7", "8", "9", "/", "4", "5", "6", "*", "1", "2", "3", "-", "0", ".", "%", "+"]
    : ["sin(", "cos(", "tan(", "sqrt(", "ln(", "log(", "pi", "^", "!", "(", ")", "/", "7", "8", "9", "*", "4", "5", "6", "-", "1", "2", "3", "+", "0", ".", "ans", "%"];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg border border-zinc-200 p-0.5 dark:border-zinc-700">
          {(["deg", "rad"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setAngleMode(m)}
              className={`rounded-md px-3 py-1 text-xs font-semibold uppercase ${
                angleMode === m ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-950" : "text-zinc-500"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setExpr("")} className={SECONDARY_BTN}>Clear</button>
          <CopyButton text={live.formatted ?? ""} label="Copy Result" />
        </div>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-zinc-950 p-4 text-right font-mono text-white dark:border-zinc-800">
        <input
          type="text"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") commit(); }}
          placeholder="Enter expression e.g. sin(45)^2 + cos(45)^2"
          className="w-full bg-transparent text-right text-sm text-zinc-300 outline-none"
        />
        <div className="mt-2 min-h-[2.25rem] break-all text-2xl font-bold text-emerald-400">
          {live.error ? <span className="text-sm text-red-400">{live.error}</span> : `= ${live.formatted}`}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setExpr((prev) => prev + k)}
            className="rounded-lg border border-zinc-200 bg-zinc-50 py-2 font-mono text-xs font-semibold text-zinc-900 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            {k}
          </button>
        ))}
        <button type="button" onClick={() => setExpr((p) => p.slice(0, -1))} className={SECONDARY_BTN}>⌫</button>
        <button type="button" onClick={commit} className={`${PRIMARY_BTN} col-span-3`}>= Evaluate &amp; Save</button>
      </div>

      {history.length > 0 && (
        <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="text-xs font-semibold text-zinc-500">History (click to reuse)</div>
          {history.map((h, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setExpr(h.expr)}
              className="flex w-full items-center justify-between rounded-lg px-2 py-1 font-mono text-xs hover:bg-zinc-200/70 dark:hover:bg-zinc-800"
            >
              <span className="truncate text-zinc-600 dark:text-zinc-400">{h.expr}</span>
              <span className="font-bold text-zinc-900 dark:text-zinc-100">= {h.result}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FactorialTool() {
  const [n, setN] = useState(50);
  const res = useMemo(() => computeExactFactorial(n), [n]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs font-medium text-zinc-500">
          Integer n (0 – 1000)
          <input type="number" min={0} max={1000} value={n} onChange={(e) => setN(Number(e.target.value))} className={`${INPUT_CLS} w-28 font-mono`} />
        </label>
        {[10, 25, 50, 100, 250].map((v) => (
          <button key={v} type="button" onClick={() => setN(v)} className={SECONDARY_BTN}>{v}!</button>
        ))}
        <div className="ml-auto">
          <CopyButton text={res.exact} label="Copy Exact Digits" />
        </div>
      </div>

      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{res.error}</div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <MetricCard label="Scientific Notation" value={res.scientific} accent />
            <MetricCard label="Total Digits" value={res.digits.toLocaleString()} />
            <MetricCard label="Trailing Zeros" value={res.trailingZeros.toLocaleString()} />
          </div>
          <pre className="max-h-64 max-w-full overflow-auto whitespace-pre-wrap break-all rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950">
            {res.exact}
          </pre>
        </>
      )}
    </div>
  );
}

function FractionTool() {
  const [n1, setN1] = useState(3);
  const [d1, setD1] = useState(4);
  const [op, setOp] = useState<"+" | "-" | "*" | "/">("+");
  const [n2, setN2] = useState(5);
  const [d2, setD2] = useState(6);

  const res = useMemo(() => calculateFractions(n1, d1, op, n2, d2), [n1, d1, op, n2, d2]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div className="w-24 space-y-1">
          <input type="number" value={n1} onChange={(e) => setN1(Number(e.target.value))} className={`${INPUT_CLS} text-center font-mono`} />
          <div className="h-0.5 bg-zinc-400" />
          <input type="number" value={d1} onChange={(e) => setD1(Number(e.target.value))} className={`${INPUT_CLS} text-center font-mono`} />
        </div>
        <select value={op} onChange={(e) => setOp(e.target.value as "+" | "-" | "*" | "/")} className={`${INPUT_CLS} w-20 text-center font-mono text-lg font-bold`}>
          <option value="+">+</option>
          <option value="-">−</option>
          <option value="*">×</option>
          <option value="/">÷</option>
        </select>
        <div className="w-24 space-y-1">
          <input type="number" value={n2} onChange={(e) => setN2(Number(e.target.value))} className={`${INPUT_CLS} text-center font-mono`} />
          <div className="h-0.5 bg-zinc-400" />
          <input type="number" value={d2} onChange={(e) => setD2(Number(e.target.value))} className={`${INPUT_CLS} text-center font-mono`} />
        </div>
      </div>

      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricCard label="Simplified Fraction" value={res.simplified} accent />
          <MetricCard label="Mixed Number" value={res.mixed} />
          <MetricCard label="Decimal Value" value={String(res.decimal)} />
        </div>
      )}
    </div>
  );
}

function QuadraticTool() {
  const [a, setA] = useState(1);
  const [b, setB] = useState(-5);
  const [c, setC] = useState(6);
  const res = useMemo(() => solveQuadratic(a, b, c), [a, b, c]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">a (x²)<input type="number" value={a} onChange={(e) => setA(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">b (x)<input type="number" value={b} onChange={(e) => setB(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">c (const)<input type="number" value={c} onChange={(e) => setC(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard label="Roots" value={res.roots.join(" , ")} accent />
          <MetricCard label="Discriminant (Δ)" value={String(res.discriminant)} />
          <MetricCard label="Nature" value={res.nature} />
          <MetricCard label="Vertex (h, k)" value={`(${res.vertex.x}, ${res.vertex.y})`} />
        </div>
      )}
    </div>
  );
}

function RatioProportionTool() {
  const [a, setA] = useState(16);
  const [b, setB] = useState(9);
  const [c, setC] = useState(1920);
  const res = useMemo(() => solveRatioProportion(a, b, c), [a, b, c]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">a<input type="number" value={a} onChange={(e) => setA(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">b<input type="number" value={b} onChange={(e) => setB(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">c (solve a:b = c:x)<input type="number" value={c} onChange={(e) => setC(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Solved x" value={res.x !== null ? String(res.x) : "Undefined (a = 0)"} accent />
        <MetricCard label="Simplified Ratio (a : b)" value={res.simplified} />
        <MetricCard label="Scale Factor (b / a)" value={res.factor !== null ? String(res.factor) : "—"} />
      </div>
    </div>
  );
}

function ExponentRootTool() {
  const [base, setBase] = useState(27);
  const [exp, setExp] = useState(2);
  const [root, setRoot] = useState(3);
  const res = useMemo(() => calculateExponentAndRoot(base, exp, root), [base, exp, root]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">Base (x)<input type="number" value={base} onChange={(e) => setBase(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Exponent (y)<input type="number" value={exp} onChange={(e) => setExp(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Root Index (n)<input type="number" value={root} onChange={(e) => setRoot(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <MetricCard label={`Power (${base}^${exp})`} value={res.power !== null ? String(res.power) : "Overflow"} accent />
        <MetricCard label={`${root}√${base}`} value={res.rootError || (res.nthRoot !== null ? String(res.nthRoot) : "—")} />
      </div>
    </div>
  );
}

function LogarithmTool() {
  const [val, setVal] = useState(1024);
  const [base, setBase] = useState(2);
  const res = useMemo(() => calculateLogarithms(val, base), [val, base]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <label className="space-y-1 text-xs text-zinc-500">Value (x &gt; 0)<input type="number" value={val} onChange={(e) => setVal(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Custom Base (b)<input type="number" value={base} onChange={(e) => setBase(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-4">
          <MetricCard label={`log_${base}(${val})`} value={String(res.custom)} accent />
          <MetricCard label="Natural Log (ln)" value={String(res.ln)} />
          <MetricCard label="Common Log (log₁₀)" value={String(res.log10)} />
          <MetricCard label="Binary Log (log₂)" value={String(res.log2)} />
        </div>
      )}
    </div>
  );
}

function ModuloTool() {
  const [dividend, setDividend] = useState(-17);
  const [divisor, setDivisor] = useState(5);
  const res = useMemo(() => calculateModulo(dividend, divisor), [dividend, divisor]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <label className="space-y-1 text-xs text-zinc-500">Dividend (a)<input type="number" value={dividend} onChange={(e) => setDividend(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Divisor (n)<input type="number" value={divisor} onChange={(e) => setDivisor(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-4">
          <MetricCard label="Euclidean Modulo (≥ 0)" value={String(res.euclideanMod)} accent />
          <MetricCard label="JS / C Remainder (%)" value={String(res.jsRemainder)} />
          <MetricCard label="Floor Quotient ⌊a/n⌋" value={String(res.floorQuotient)} />
          <MetricCard label="Truncated Quotient" value={String(res.truncQuotient)} />
        </div>
      )}
    </div>
  );
}

function WeightedAverageTool() {
  const [rows, setRows] = useState([
    { label: "Homework", value: 92, weight: 20 },
    { label: "Midterm", value: 84, weight: 30 },
    { label: "Final Exam", value: 95, weight: 50 },
  ]);
  const res = useMemo(() => calculateWeightedAverage(rows), [rows]);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-12 gap-2">
            <input type="text" value={r.label} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? { ...x, label: e.target.value } : x)))} className={`${INPUT_CLS} col-span-5`} />
            <input type="number" value={r.value} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? { ...x, value: Number(e.target.value) } : x)))} placeholder="Value" className={`${INPUT_CLS} col-span-3 font-mono`} />
            <input type="number" value={r.weight} onChange={(e) => setRows((p) => p.map((x, idx) => (idx === i ? { ...x, weight: Number(e.target.value) } : x)))} placeholder="Weight" className={`${INPUT_CLS} col-span-3 font-mono`} />
            <button type="button" onClick={() => setRows((p) => p.filter((_, idx) => idx !== i))} className="col-span-1 flex items-center justify-center rounded-lg border border-zinc-200 text-zinc-400 hover:text-red-600 dark:border-zinc-700">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => setRows((p) => [...p, { label: `Item ${p.length + 1}`, value: 80, weight: 10 }])} className={SECONDARY_BTN}>
          <Plus className="h-3.5 w-3.5" /> Add Row
        </button>
      </div>
      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricCard label="Weighted Average" value={String(res.weightedAverage)} accent />
          <MetricCard label="Simple Average" value={String(res.simpleAverage)} />
          <MetricCard label="Total Weight" value={String(res.totalWeight)} />
        </div>
      )}
    </div>
  );
}

function CagrTool() {
  const [startVal, setStartVal] = useState(10000);
  const [endVal, setEndVal] = useState(19672);
  const [years, setYears] = useState(5);
  const res = useMemo(() => calculateCagr(startVal, endVal, years), [startVal, endVal, years]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">Beginning Value<input type="number" value={startVal} onChange={(e) => setStartVal(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Ending Value<input type="number" value={endVal} onChange={(e) => setEndVal(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Years<input type="number" step="0.5" value={years} onChange={(e) => setYears(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricCard label="CAGR (Annualized)" value={`${res.cagrPct}%`} accent />
          <MetricCard label="Total Cumulative Growth" value={`${res.totalGrowthPct}%`} />
          <MetricCard label="Absolute Gain" value={res.absoluteGain!.toLocaleString()} />
        </div>
      )}
    </div>
  );
}

function SipTool() {
  const [monthly, setMonthly] = useState(500);
  const [rate, setRate] = useState(10);
  const [years, setYears] = useState(15);
  const res = useMemo(() => calculateSip(monthly, rate, years), [monthly, rate, years]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">Monthly Investment<input type="number" value={monthly} onChange={(e) => setMonthly(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Expected Annual Return (%)<input type="number" step="0.5" value={rate} onChange={(e) => setRate(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Time Horizon (Years)<input type="number" value={years} onChange={(e) => setYears(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Estimated Future Value" value={`$${res.futureValue.toLocaleString()}`} accent />
        <MetricCard label="Total Invested" value={`$${res.invested.toLocaleString()}`} />
        <MetricCard label="Estimated Returns" value={`$${res.estimatedReturns.toLocaleString()}`} />
      </div>
    </div>
  );
}

function InflationTool() {
  const [amount, setAmount] = useState(1000);
  const [rate, setRate] = useState(3.2);
  const [years, setYears] = useState(10);
  const res = useMemo(() => calculateInflation(amount, rate, years), [amount, rate, years]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">Today&apos;s Amount ($)<input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Annual Inflation (%)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Years<input type="number" value={years} onChange={(e) => setYears(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label={`Future Equivalent Cost (+${years}y)`} value={`$${res.futureCost.toLocaleString()}`} accent />
        <MetricCard label="Purchasing Power of Today's $" value={`$${res.purchasingPower.toLocaleString()}`} />
        <MetricCard label="Cumulative Inflation" value={`${res.cumulativeInflationPct}%`} />
      </div>
    </div>
  );
}

function SavingsGoalTool() {
  const [target, setTarget] = useState(50000);
  const [current, setCurrent] = useState(8000);
  const [monthly, setMonthly] = useState(750);
  const [apy, setApy] = useState(4.5);
  const res = useMemo(() => calculateSavingsGoal(target, current, monthly, apy), [target, current, monthly, apy]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="space-y-1 text-xs text-zinc-500">Target Goal ($)<input type="number" value={target} onChange={(e) => setTarget(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Current Savings ($)<input type="number" value={current} onChange={(e) => setCurrent(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Monthly Deposit ($)<input type="number" value={monthly} onChange={(e) => setMonthly(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Annual APY (%)<input type="number" step="0.1" value={apy} onChange={(e) => setApy(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricCard label="Time to Goal" value={`${res.months} months (${res.years} yrs)`} accent />
          <MetricCard label="New Contributions" value={`$${res.totalContributed.toLocaleString()}`} />
          <MetricCard label="Interest Earned" value={`$${res.interestEarned.toLocaleString()}`} />
        </div>
      )}
    </div>
  );
}

function RuleOf72Tool() {
  const [rate, setRate] = useState(8);
  const res = useMemo(() => calculateRuleOf72(rate), [rate]);

  return (
    <div className="space-y-4">
      <label className="block max-w-xs space-y-1 text-xs text-zinc-500">
        Annual Rate of Return (%)
        <input type="number" step="0.25" value={rate} onChange={(e) => setRate(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} />
      </label>
      {res.error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <MetricCard label="Rule of 72 Estimate" value={`${res.rule72Years} years`} accent />
          <MetricCard label="Exact Compound Doubling Time" value={`${res.exactYears} years`} />
        </div>
      )}
    </div>
  );
}

function UnitPriceTool() {
  const [items, setItems] = useState([
    { label: "Pack A (500g)", price: 4.99, quantity: 500 },
    { label: "Pack B (1200g)", price: 9.79, quantity: 1200 },
    { label: "Pack C (250g)", price: 2.89, quantity: 250 },
  ]);
  const evaluated = useMemo(() => compareUnitPrices(items), [items]);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-12 gap-2">
            <input type="text" value={it.label} onChange={(e) => setItems((p) => p.map((x, idx) => (idx === i ? { ...x, label: e.target.value } : x)))} className={`${INPUT_CLS} col-span-4`} />
            <input type="number" step="0.01" value={it.price} onChange={(e) => setItems((p) => p.map((x, idx) => (idx === i ? { ...x, price: Number(e.target.value) } : x)))} placeholder="Price" className={`${INPUT_CLS} col-span-3 font-mono`} />
            <input type="number" value={it.quantity} onChange={(e) => setItems((p) => p.map((x, idx) => (idx === i ? { ...x, quantity: Number(e.target.value) } : x)))} placeholder="Qty" className={`${INPUT_CLS} col-span-3 font-mono`} />
            <div className="col-span-2 flex items-center justify-end font-mono text-xs font-semibold">
              {evaluated[i].isBest ? <span className="rounded bg-emerald-100 px-2 py-1 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">Best</span> : `+${evaluated[i].pctMoreExpensive}%`}
            </div>
          </div>
        ))}
        <button type="button" onClick={() => setItems((p) => [...p, { label: `Option ${p.length + 1}`, price: 5, quantity: 500 }])} className={SECONDARY_BTN}>
          <Plus className="h-3.5 w-3.5" /> Add Pack
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {evaluated.map((e, idx) => (
          <MetricCard key={idx} label={`${e.label} (per 100 units)`} value={Number.isFinite(e.unitPrice) ? `$${(e.unitPrice * 100).toFixed(3)}` : "—"} accent={e.isBest} />
        ))}
      </div>
    </div>
  );
}

function TipSplitTool() {
  const [bill, setBill] = useState(128.5);
  const [tipPct, setTipPct] = useState(18);
  const [people, setPeople] = useState(4);
  const res = useMemo(() => calculateTipAndSplit(bill, tipPct, people), [bill, tipPct, people]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">Bill Subtotal ($)<input type="number" step="0.01" value={bill} onChange={(e) => setBill(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Tip (%)<input type="number" value={tipPct} onChange={(e) => setTipPct(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">People<input type="number" min={1} value={people} onChange={(e) => setPeople(Math.max(1, Number(e.target.value) || 1))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {[10, 15, 18, 20, 25].map((p) => (
          <button key={p} type="button" onClick={() => setTipPct(p)} className={SECONDARY_BTN}>{p}% Tip</button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <MetricCard label="Per Person Total" value={`$${res.perPersonTotal.toFixed(2)}`} accent />
        <MetricCard label="Per Person Tip" value={`$${res.perPersonTip.toFixed(2)}`} />
        <MetricCard label="Total Tip" value={`$${res.tipAmount.toFixed(2)}`} />
        <MetricCard label="Grand Total" value={`$${res.total.toFixed(2)}`} />
      </div>
    </div>
  );
}

function DpiTool() {
  const [w, setW] = useState(3600);
  const [h, setH] = useState(2400);
  const [dpi, setDpi] = useState(300);
  const res = useMemo(() => calculateDpiPrint(w, h, dpi), [w, h, dpi]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">Width (px)<input type="number" value={w} onChange={(e) => setW(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Height (px)<input type="number" value={h} onChange={(e) => setH(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Print DPI<input type="number" value={dpi} onChange={(e) => setDpi(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Print Size (Inches)" value={`${res.widthIn}" × ${res.heightIn}"`} accent />
        <MetricCard label="Print Size (cm)" value={`${res.widthCm} × ${res.heightCm} cm`} />
        <MetricCard label="Resolution" value={`${res.megapixels} MP`} />
      </div>
    </div>
  );
}

function ResolutionTool() {
  const [w, setW] = useState(2560);
  const [h, setH] = useState(1440);
  const [diag, setDiag] = useState(27);
  const res = useMemo(() => calculateResolution(w, h, diag), [w, h, diag]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">Width (px)<input type="number" value={w} onChange={(e) => setW(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Height (px)<input type="number" value={h} onChange={(e) => setH(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Diagonal (inches)<input type="number" step="0.1" value={diag} onChange={(e) => setDiag(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <MetricCard label="Pixel Density" value={`${res.ppi} PPI`} accent />
        <MetricCard label="Aspect Ratio" value={`${res.aspectRatio} (${res.decimalRatio})`} />
        <MetricCard label="Megapixels" value={`${res.megapixels} MP`} />
        <MetricCard label="Dot Pitch" value={`${res.dotPitchMm} mm`} />
      </div>
    </div>
  );
}

function CalorieTool() {
  const [sex, setSex] = useState<"male" | "female">("male");
  const [age, setAge] = useState(30);
  const [weightKg, setWeightKg] = useState(74);
  const [heightCm, setHeightCm] = useState(176);
  const [activity, setActivity] = useState(1.55);

  const res = useMemo(
    () => calculateTdeeCalories({ sex, age, weightKg, heightCm, activityMultiplier: activity }),
    [sex, age, weightKg, heightCm, activity],
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <label className="space-y-1 text-xs text-zinc-500">Sex
          <select value={sex} onChange={(e) => setSex(e.target.value as "male" | "female")} className={INPUT_CLS}>
            <option value="male">Male</option>
            <option value="female">Female</option>
          </select>
        </label>
        <label className="space-y-1 text-xs text-zinc-500">Age<input type="number" value={age} onChange={(e) => setAge(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Weight (kg)<input type="number" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Height (cm)<input type="number" value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="col-span-2 space-y-1 text-xs text-zinc-500 sm:col-span-1">Activity
          <select value={activity} onChange={(e) => setActivity(Number(e.target.value))} className={INPUT_CLS}>
            <option value={1.2}>Sedentary (1.2×)</option>
            <option value={1.375}>Light (1.375×)</option>
            <option value={1.55}>Moderate (1.55×)</option>
            <option value={1.725}>Active (1.725×)</option>
            <option value={1.9}>Athlete (1.9×)</option>
          </select>
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <MetricCard label="Maintenance (TDEE)" value={`${res.maintenance.toLocaleString()} kcal`} accent />
        <MetricCard label="Basal Metabolic Rate" value={`${res.bmr.toLocaleString()} kcal`} />
        <MetricCard label="Weight Loss (−500)" value={`${res.weightLoss.toLocaleString()} kcal`} />
        <MetricCard label="Lean Gain (+300)" value={`${res.leanGain.toLocaleString()} kcal`} />
      </div>
    </div>
  );
}

function FuelCostTool() {
  const [distance, setDistance] = useState(320);
  const [eff, setEff] = useState(14.5);
  const [price, setPrice] = useState(1.65);
  const [roundTrip, setRoundTrip] = useState(false);

  const res = useMemo(
    () => calculateFuelCost({ distance, efficiency: eff, pricePerUnit: price, roundTrip }),
    [distance, eff, price, roundTrip],
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">Distance (km or mi)<input type="number" value={distance} onChange={(e) => setDistance(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Economy (km/L or MPG)<input type="number" step="0.1" value={eff} onChange={(e) => setEff(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Fuel Price ($/L or $/gal)<input type="number" step="0.01" value={price} onChange={(e) => setPrice(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-300">
        <input type="checkbox" checked={roundTrip} onChange={(e) => setRoundTrip(e.target.checked)} /> Calculate round trip (2× distance)
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <MetricCard label="Estimated Fuel Cost" value={`$${res.totalCost.toFixed(2)}`} accent />
        <MetricCard label="Fuel Required" value={`${res.fuelNeeded} L / gal`} />
        <MetricCard label="Cost per km / mi" value={`$${res.costPerUnitDistance}`} />
      </div>
    </div>
  );
}

function ElectricityCostTool() {
  const [watts, setWatts] = useState(650);
  const [hours, setHours] = useState(6);
  const [rate, setRate] = useState(0.18);
  const res = useMemo(() => calculateElectricityCost(watts, hours, rate), [watts, hours, rate]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">Device Power (Watts)<input type="number" value={watts} onChange={(e) => setWatts(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Usage (Hours / Day)<input type="number" step="0.5" value={hours} onChange={(e) => setHours(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Rate ($ / kWh)<input type="number" step="0.01" value={rate} onChange={(e) => setRate(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <MetricCard label="Daily Cost" value={`$${res.dailyCost.toFixed(2)}`} />
        <MetricCard label="Monthly Cost (30d)" value={`$${res.monthlyCost.toFixed(2)}`} accent />
        <MetricCard label="Annual Cost (365d)" value={`$${res.yearlyCost.toFixed(2)}`} />
        <MetricCard label="Annual Energy" value={`${res.kwhPerYear} kWh`} />
      </div>
    </div>
  );
}

function RunningPaceTool() {
  const [distanceKm, setDistanceKm] = useState(10);
  const [mins, setMins] = useState(48);
  const [secs, setSecs] = useState(30);
  const res = useMemo(() => calculateRunningPace(distanceKm, Math.max(1, mins * 60 + secs)), [distanceKm, mins, secs]);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="space-y-1 text-xs text-zinc-500">Distance (km)<input type="number" step="0.1" value={distanceKm} onChange={(e) => setDistanceKm(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Minutes<input type="number" min={0} value={mins} onChange={(e) => setMins(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Seconds<input type="number" min={0} max={59} value={secs} onChange={(e) => setSecs(Number(e.target.value))} className={`${INPUT_CLS} font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <MetricCard label="Pace (/km)" value={res.pacePerKm} accent />
        <MetricCard label="Pace (/mile)" value={res.pacePerMile} />
        <MetricCard label="Speed (km/h)" value={`${res.speedKmh} km/h`} />
        <MetricCard label="Speed (mph)" value={`${res.speedMph} mph`} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {res.predictions.map((p) => (
          <MetricCard key={p.label} label={p.label} value={p.time} />
        ))}
      </div>
    </div>
  );
}
