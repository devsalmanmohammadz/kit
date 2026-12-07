"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Plus, Trash2 } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  calculateCagr,
  calculateDpiPrintSize,
  calculateElectricityCost,
  calculateFuelCost,
  calculateInflation,
  calculateResolutionMetrics,
  calculateRuleOf72,
  calculateRunningPace,
  calculateSavingsGoal,
  calculateSip,
  calculateTdeeCalories,
  calculateTipAndSplit,
  computeFractions,
  computeModuloVsRemainder,
  computeWeightedAverage,
  evaluateScientificExpression,
  exactFactorialBigInt,
  simplifyRatioAndProportion,
  solveQuadratic,
} from "@/lib/engines/math-finance";

export const MATH_FINANCE_SLUGS = new Set([
  "scientific-calculator-pro",
  "scientific-calculator",
  "ratio-calculator",
  "proportion-calculator",
  "weighted-average",
  "factorial-calculator",
  "exponent-calculator",
  "logarithm-calculator",
  "modulo-calculator",
  "quadratic-solver",
  "fraction-calculator",
  "cagr-calculator",
  "sip-calculator",
  "inflation-calculator",
  "savings-goal",
  "rule-of-72",
  "unit-price",
  "tip-calculator",
  "split-bill",
  "calorie-calculator",
  "fuel-cost-calculator",
  "electricity-cost-calculator",
  "pace-calculator",
  "dpi-calculator",
  "resolution-calculator",
]);

const PRIMARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3.5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200";
const SECONDARY_BTN =
  "inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800";
const INPUT_CLS =
  "rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm text-zinc-900 outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100";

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

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="min-w-0 rounded-xl border border-zinc-200 bg-white p-3.5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="text-[11px] text-zinc-500">{label}</div>
      <div className="mt-1 break-all font-mono text-base font-bold text-zinc-950 dark:text-white">{value}</div>
    </div>
  );
}

export default function MathAndFinanceWorkbench({ tool }: { tool: Tool }) {
  switch (tool.slug) {
    case "scientific-calculator":
    case "scientific-calculator-pro":
      return <ScientificCalculatorTool />;
    case "ratio-calculator":
    case "proportion-calculator":
      return <RatioProportionTool />;
    case "weighted-average":
      return <WeightedAverageTool />;
    case "factorial-calculator":
      return <FactorialTool />;
    case "exponent-calculator":
      return <ExponentRootTool />;
    case "logarithm-calculator":
      return <LogarithmTool />;
    case "modulo-calculator":
      return <ModuloTool />;
    case "quadratic-solver":
      return <QuadraticTool />;
    case "fraction-calculator":
      return <FractionTool />;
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
    case "calorie-calculator":
      return <CalorieTdeeTool />;
    case "fuel-cost-calculator":
      return <FuelCostTool />;
    case "electricity-cost-calculator":
      return <ElectricityCostTool />;
    case "pace-calculator":
      return <RunningPaceTool />;
    case "dpi-calculator":
      return <DpiPrintTool />;
    case "resolution-calculator":
      return <ResolutionTool />;
    default:
      return null;
  }
}

function ScientificCalculatorTool() {
  const [expr, setExpr] = useState("sin(30) + sqrt(144) * 2^3");
  const [angleMode, setAngleMode] = useState<"deg" | "rad">("deg");
  const [ans, setAns] = useState(0);
  const [history, setHistory] = useState<Array<{ expr: string; res: string }>>([]);

  const live = useMemo(() => evaluateScientificExpression(expr, angleMode, ans), [expr, angleMode, ans]);

  const commit = () => {
    if (live.value === undefined) return;
    setAns(live.value);
    setHistory((prev) => [{ expr, res: String(live.value) }, ...prev].slice(0, 12));
  };

  const keys = [
    "sin(", "cos(", "tan(", "ln(", "log(", "sqrt(",
    "7", "8", "9", "/", "(", ")",
    "4", "5", "6", "*", "^", "!",
    "1", "2", "3", "-", "pi", "e",
    "0", ".", "ans", "+", "%", "cbrt(",
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && commit()}
          className={`${INPUT_CLS} min-w-[14rem] flex-1 font-mono`}
          placeholder="Type expression e.g. cos(60) + log2(64)"
        />
        <select value={angleMode} onChange={(e) => setAngleMode(e.target.value as "deg" | "rad")} className={INPUT_CLS}>
          <option value="deg">DEG</option>
          <option value="rad">RAD</option>
        </select>
        <button type="button" onClick={commit} className={PRIMARY_BTN}>= Calculate</button>
        <button type="button" onClick={() => setExpr("")} className={SECONDARY_BTN}>Clear</button>
      </div>

      <div className="rounded-xl border border-zinc-200 bg-zinc-950 p-4 font-mono text-white dark:border-zinc-800">
        <div className="text-xs text-zinc-400">{expr || "0"}</div>
        <div className="mt-1 flex items-center justify-between gap-2">
          <div className={`text-2xl font-bold ${live.error ? "text-amber-400 text-sm" : "text-emerald-400"}`}>
            {live.error ? live.error : live.value}
          </div>
          {live.value !== undefined && <CopyButton text={String(live.value)} />}
        </div>
      </div>

      <div className="grid grid-cols-6 gap-1.5">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setExpr((prev) => prev + k)}
            className="rounded-lg border border-zinc-200 bg-zinc-50 py-2 font-mono text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
          >
            {k}
          </button>
        ))}
      </div>

      {history.length > 0 && (
        <div className="space-y-1 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <div className="text-xs font-semibold text-zinc-500">History</div>
          {history.map((h, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setExpr(h.expr)}
              className="flex w-full justify-between rounded px-2 py-1 text-left font-mono text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <span className="text-zinc-500">{h.expr}</span>
              <span className="font-bold">= {h.res}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function RatioProportionTool() {
  const [a, setA] = useState(1920);
  const [b, setB] = useState(1080);
  const [c, setC] = useState(1280);
  const res = useMemo(() => simplifyRatioAndProportion(a, b, c), [a, b, c]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">A<input type="number" value={a} onChange={(e) => setA(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">B<input type="number" value={b} onChange={(e) => setB(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Solve C : X (enter C)<input type="number" value={c} onChange={(e) => setC(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Simplified Ratio (A : B)" value={res.simplified} />
        <StatCard label="Decimal (A / B)" value={res.decimal ?? "—"} />
        <StatCard label={`Solved X (${a}:${b} = ${c}:X)`} value={res.solvedX ?? "—"} />
      </div>
    </div>
  );
}

function WeightedAverageTool() {
  const [rows, setRows] = useState([
    { label: "Homework", value: 92, weight: 20 },
    { label: "Midterm", value: 85, weight: 30 },
    { label: "Final Exam", value: 94, weight: 50 },
  ]);
  const res = useMemo(() => computeWeightedAverage(rows), [rows]);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1fr_90px_90px_auto] gap-2">
            <input type="text" value={r.label} onChange={(e) => setRows((p) => p.map((x, idx) => idx === i ? { ...x, label: e.target.value } : x))} className={INPUT_CLS} />
            <input type="number" value={r.value} onChange={(e) => setRows((p) => p.map((x, idx) => idx === i ? { ...x, value: Number(e.target.value) || 0 } : x))} className={`${INPUT_CLS} font-mono`} />
            <input type="number" value={r.weight} onChange={(e) => setRows((p) => p.map((x, idx) => idx === i ? { ...x, weight: Number(e.target.value) || 0 } : x))} className={`${INPUT_CLS} font-mono`} />
            <button type="button" onClick={() => setRows((p) => p.filter((_, idx) => idx !== i))} className="rounded-lg border border-zinc-200 px-2.5 text-zinc-400 hover:text-red-600 dark:border-zinc-700">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        <button type="button" onClick={() => setRows((p) => [...p, { label: `Item ${p.length + 1}`, value: 80, weight: 10 }])} className={SECONDARY_BTN}>
          <Plus className="h-3.5 w-3.5" /> Add Row
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Weighted Average" value={res.error ? res.error : res.weightedAverage} />
        <StatCard label="Total Weight" value={res.totalWeight} />
        <StatCard label="Unweighted Mean" value={res.simpleAverage} />
      </div>
    </div>
  );
}

function FactorialTool() {
  const [n, setN] = useState(50);
  const res = useMemo(() => exactFactorialBigInt(n), [n]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs text-zinc-500">
          n (0 – 2000)
          <input type="number" min={0} max={2000} value={n} onChange={(e) => setN(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-28 font-mono`} />
        </label>
        {res.value && <CopyButton text={res.value} label="Copy Exact Integer" />}
        {res.digits && <span className="font-mono text-xs text-zinc-500">{res.digits.toLocaleString()} digits</span>}
      </div>
      <pre className="max-h-72 max-w-full overflow-auto whitespace-pre-wrap break-all rounded-xl border border-zinc-200 bg-zinc-50 p-4 font-mono text-xs dark:border-zinc-800 dark:bg-zinc-950">
        {res.error || res.value}
      </pre>
    </div>
  );
}

function ExponentRootTool() {
  const [base, setBase] = useState(2);
  const [exp, setExp] = useState(16);
  const [radicand, setRadicand] = useState(256);
  const [rootN, setRootN] = useState(4);
  const power = Math.pow(base, exp);
  const nthRoot = rootN !== 0 ? Math.pow(Math.abs(radicand), 1 / rootN) * (radicand < 0 && rootN % 2 === 1 ? -1 : 1) : NaN;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <div className="text-xs font-semibold">Power (x^y)</div>
        <div className="grid grid-cols-2 gap-2">
          <input type="number" value={base} onChange={(e) => setBase(Number(e.target.value) || 0)} className={`${INPUT_CLS} font-mono`} />
          <input type="number" value={exp} onChange={(e) => setExp(Number(e.target.value) || 0)} className={`${INPUT_CLS} font-mono`} />
        </div>
        <StatCard label={`${base}^${exp}`} value={Number.isFinite(power) ? power.toLocaleString() : "Overflow"} />
      </div>
      <div className="space-y-3 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
        <div className="text-xs font-semibold">nth Root (ⁿ√x)</div>
        <div className="grid grid-cols-2 gap-2">
          <input type="number" value={radicand} onChange={(e) => setRadicand(Number(e.target.value) || 0)} className={`${INPUT_CLS} font-mono`} />
          <input type="number" value={rootN} onChange={(e) => setRootN(Number(e.target.value) || 1)} className={`${INPUT_CLS} font-mono`} />
        </div>
        <StatCard label={`${rootN}√${radicand}`} value={Number.isFinite(nthRoot) ? +nthRoot.toPrecision(10) : "Invalid"} />
      </div>
    </div>
  );
}

function LogarithmTool() {
  const [x, setX] = useState(1024);
  const [base, setBase] = useState(2);
  const valid = x > 0 && base > 0 && base !== 1;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <label className="space-y-1 text-xs text-zinc-500">Value (x &gt; 0)<input type="number" value={x} onChange={(e) => setX(Number(e.target.value))} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Custom Base (b)<input type="number" value={base} onChange={(e) => setBase(Number(e.target.value))} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard label={`log_${base}(${x})`} value={valid ? +(Math.log(x) / Math.log(base)).toFixed(6) : "Undefined"} />
        <StatCard label="Natural Log ln(x)" value={x > 0 ? +Math.log(x).toFixed(6) : "Undefined"} />
        <StatCard label="Common Log log₁₀(x)" value={x > 0 ? +Math.log10(x).toFixed(6) : "Undefined"} />
        <StatCard label="Binary Log log₂(x)" value={x > 0 ? +Math.log2(x).toFixed(6) : "Undefined"} />
      </div>
    </div>
  );
}

function ModuloTool() {
  const [a, setA] = useState(-17);
  const [b, setB] = useState(5);
  const res = useMemo(() => computeModuloVsRemainder(a, b), [a, b]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <label className="space-y-1 text-xs text-zinc-500">Dividend (a)<input type="number" value={a} onChange={(e) => setA(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Divisor (b)<input type="number" value={b} onChange={(e) => setB(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      {"error" in res ? (
        <div className="text-xs text-red-600">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-4">
          <StatCard label="Euclidean Modulo (≥ 0)" value={res.euclideanMod} />
          <StatCard label="JS / C Remainder (a % b)" value={res.jsRemainder} />
          <StatCard label="Truncated Quotient" value={res.truncQuotient} />
          <StatCard label="Floored Quotient" value={res.floorQuotient} />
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
      <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
        <label className="space-y-1 text-xs text-zinc-500">a (x²)<input type="number" value={a} onChange={(e) => setA(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">b (x)<input type="number" value={b} onChange={(e) => setB(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">c<input type="number" value={c} onChange={(e) => setC(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Roots" value={res.roots.join("  |  ")} />
        <StatCard label="Discriminant (b² − 4ac)" value={res.discriminant} />
        <StatCard label="Vertex" value={res.vertex ? `(${res.vertex.x}, ${res.vertex.y})` : "—"} />
      </div>
    </div>
  );
}

function FractionTool() {
  const [n1, setN1] = useState(3);
  const [d1, setD1] = useState(4);
  const [op, setOp] = useState<"+" | "-" | "*" | "/">("+");
  const [n2, setN2] = useState(5);
  const [d2, setD2] = useState(6);
  const res = useMemo(() => computeFractions(n1, d1, op, n2, d2), [n1, d1, op, n2, d2]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input type="number" value={n1} onChange={(e) => setN1(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-20 font-mono`} />
        <span>/</span>
        <input type="number" value={d1} onChange={(e) => setD1(Number(e.target.value) || 1)} className={`${INPUT_CLS} w-20 font-mono`} />
        <select value={op} onChange={(e) => setOp(e.target.value as typeof op)} className={`${INPUT_CLS} font-mono font-bold`}>
          <option value="+">+</option>
          <option value="-">−</option>
          <option value="*">×</option>
          <option value="/">÷</option>
        </select>
        <input type="number" value={n2} onChange={(e) => setN2(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-20 font-mono`} />
        <span>/</span>
        <input type="number" value={d2} onChange={(e) => setD2(Number(e.target.value) || 1)} className={`${INPUT_CLS} w-20 font-mono`} />
      </div>
      {res.error ? (
        <div className="text-xs text-red-600">{res.error}</div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Reduced Fraction" value={`${res.numerator}/${res.denominator}`} />
          <StatCard label="Mixed Number" value={res.mixed} />
          <StatCard label="Decimal" value={res.decimal} />
        </div>
      )}
    </div>
  );
}

function CagrTool() {
  const [start, setStart] = useState(10000);
  const [end, setEnd] = useState(24500);
  const [years, setYears] = useState(5);
  const res = useMemo(() => calculateCagr(start, end, years), [start, end, years]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">Start Value<input type="number" value={start} onChange={(e) => setStart(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">End Value<input type="number" value={end} onChange={(e) => setEnd(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Years<input type="number" value={years} onChange={(e) => setYears(Number(e.target.value) || 1)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      {"error" in res ? <div className="text-xs text-red-600">{res.error}</div> : (
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="CAGR (Annualized)" value={`${res.cagrPct}%`} />
          <StatCard label="Total Return" value={`${res.totalReturnPct}%`} />
          <StatCard label="Net Gain" value={res.netGain.toLocaleString()} />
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
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">Monthly Investment<input type="number" value={monthly} onChange={(e) => setMonthly(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Annual Return (%)<input type="number" value={rate} onChange={(e) => setRate(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Years<input type="number" value={years} onChange={(e) => setYears(Number(e.target.value) || 1)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Future Value" value={res.futureValue.toLocaleString()} />
        <StatCard label="Total Invested" value={res.invested.toLocaleString()} />
        <StatCard label="Estimated Returns" value={res.estReturns.toLocaleString()} />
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
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">Amount Today<input type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Annual Inflation (%)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Years<input type="number" value={years} onChange={(e) => setYears(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Equivalent Future Cost" value={res.futureCost.toLocaleString()} />
        <StatCard label="Purchasing Power in Today's Money" value={res.purchasingPowerToday.toLocaleString()} />
        <StatCard label="Cumulative Inflation" value={`${res.cumulativeInflationPct}%`} />
      </div>
    </div>
  );
}

function SavingsGoalTool() {
  const [target, setTarget] = useState(50000);
  const [initial, setInitial] = useState(5000);
  const [monthly, setMonthly] = useState(800);
  const [rate, setRate] = useState(5);
  const res = useMemo(() => calculateSavingsGoal(target, initial, monthly, rate), [target, initial, monthly, rate]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="space-y-1 text-xs text-zinc-500">Target Goal<input type="number" value={target} onChange={(e) => setTarget(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Starting Savings<input type="number" value={initial} onChange={(e) => setInitial(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Monthly Deposit<input type="number" value={monthly} onChange={(e) => setMonthly(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">APY (%)<input type="number" step="0.1" value={rate} onChange={(e) => setRate(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Time to Goal" value={`${res.months} months (${res.years} yrs)`} />
        <StatCard label="Total Contributed" value={res.totalContributed.toLocaleString()} />
        <StatCard label="Interest Earned" value={res.interestEarned.toLocaleString()} />
      </div>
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
        <input type="number" step="0.25" value={rate} onChange={(e) => setRate(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} />
      </label>
      {"error" in res ? <div className="text-xs text-red-600">{res.error}</div> : (
        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard label="Rule of 72 Estimate" value={`${res.ruleOf72Years} years`} />
          <StatCard label="Exact Compound Doubling Time" value={`${res.exactYears} years`} />
        </div>
      )}
    </div>
  );
}

function UnitPriceTool() {
  const [items, setItems] = useState([
    { name: "Standard Pack", price: 4.99, qty: 500 },
    { name: "Family Pack", price: 7.49, qty: 850 },
  ]);
  const evaluated = items.map((it) => ({ ...it, perUnit: it.qty > 0 ? it.price / it.qty : Infinity }));
  const bestPrice = Math.min(...evaluated.map((e) => e.perUnit));

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        {evaluated.map((it, i) => (
          <div key={i} className={`grid grid-cols-1 gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_110px_110px_140px] ${it.perUnit === bestPrice ? "border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20" : "border-zinc-200 dark:border-zinc-800"}`}>
            <input type="text" value={it.name} onChange={(e) => setItems((p) => p.map((x, idx) => idx === i ? { ...x, name: e.target.value } : x))} className={INPUT_CLS} />
            <input type="number" step="0.01" value={it.price} onChange={(e) => setItems((p) => p.map((x, idx) => idx === i ? { ...x, price: Number(e.target.value) || 0 } : x))} className={`${INPUT_CLS} font-mono`} />
            <input type="number" value={it.qty} onChange={(e) => setItems((p) => p.map((x, idx) => idx === i ? { ...x, qty: Number(e.target.value) || 0 } : x))} className={`${INPUT_CLS} font-mono`} />
            <div className="flex items-center justify-between font-mono text-xs font-bold">
              <span>{(it.perUnit * 100).toFixed(3)} / 100u</span>
              {it.perUnit === bestPrice && <span className="text-emerald-700 dark:text-emerald-400">BEST</span>}
            </div>
          </div>
        ))}
        <button type="button" onClick={() => setItems((p) => [...p, { name: `Option ${p.length + 1}`, price: 9.99, qty: 1000 }])} className={SECONDARY_BTN}>
          <Plus className="h-3.5 w-3.5" /> Add Option
        </button>
      </div>
    </div>
  );
}

function TipSplitTool() {
  const [bill, setBill] = useState(124.5);
  const [tipPct, setTipPct] = useState(18);
  const [people, setPeople] = useState(4);
  const res = useMemo(() => calculateTipAndSplit(bill, tipPct, people), [bill, tipPct, people]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">Bill Subtotal<input type="number" step="0.5" value={bill} onChange={(e) => setBill(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Tip (%)<input type="number" value={tipPct} onChange={(e) => setTipPct(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">People<input type="number" min={1} value={people} onChange={(e) => setPeople(Math.max(1, Number(e.target.value) || 1))} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard label="Per Person Total" value={res.perPersonTotal.toFixed(2)} />
        <StatCard label="Per Person Tip" value={res.perPersonTip.toFixed(2)} />
        <StatCard label="Total Tip" value={res.tipAmount.toFixed(2)} />
        <StatCard label="Grand Total" value={res.total.toFixed(2)} />
      </div>
    </div>
  );
}

function CalorieTdeeTool() {
  const [sex, setSex] = useState<"male" | "female">("male");
  const [age, setAge] = useState(30);
  const [weightKg, setWeightKg] = useState(74);
  const [heightCm, setHeightCm] = useState(176);
  const [activity, setActivity] = useState(1.55);
  const res = useMemo(() => calculateTdeeCalories({ sex, age, weightKg, heightCm, activityFactor: activity }), [sex, age, weightKg, heightCm, activity]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <select value={sex} onChange={(e) => setSex(e.target.value as "male" | "female")} className={INPUT_CLS}>
          <option value="male">Male</option>
          <option value="female">Female</option>
        </select>
        <input type="number" value={age} onChange={(e) => setAge(Number(e.target.value) || 0)} placeholder="Age" className={`${INPUT_CLS} font-mono`} />
        <input type="number" value={weightKg} onChange={(e) => setWeightKg(Number(e.target.value) || 0)} placeholder="Weight (kg)" className={`${INPUT_CLS} font-mono`} />
        <input type="number" value={heightCm} onChange={(e) => setHeightCm(Number(e.target.value) || 0)} placeholder="Height (cm)" className={`${INPUT_CLS} font-mono`} />
        <select value={activity} onChange={(e) => setActivity(Number(e.target.value))} className={INPUT_CLS}>
          <option value={1.2}>Sedentary</option>
          <option value={1.375}>Light (1–3d/wk)</option>
          <option value={1.55}>Moderate (3–5d/wk)</option>
          <option value={1.725}>Active (6–7d/wk)</option>
          <option value={1.9}>Athlete</option>
        </select>
      </div>
      <div className="grid gap-3 sm:grid-cols-5">
        <StatCard label="BMR (Rest)" value={`${res.bmr} kcal`} />
        <StatCard label="Maintain" value={`${res.maintenance} kcal`} />
        <StatCard label="Mild Loss" value={`${res.mildLoss} kcal`} />
        <StatCard label="Weight Loss" value={`${res.weightLoss} kcal`} />
        <StatCard label="Lean Gain" value={`${res.leanGain} kcal`} />
      </div>
    </div>
  );
}

function FuelCostTool() {
  const [dist, setDist] = useState(420);
  const [eff, setEff] = useState(6.8);
  const [price, setPrice] = useState(1.65);
  const res = useMemo(() => calculateFuelCost(dist, eff, price), [dist, eff, price]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">Distance (km)<input type="number" value={dist} onChange={(e) => setDist(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Consumption (L/100km)<input type="number" step="0.1" value={eff} onChange={(e) => setEff(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Fuel Price / L<input type="number" step="0.05" value={price} onChange={(e) => setPrice(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Total Trip Fuel Cost" value={res.totalCost.toFixed(2)} />
        <StatCard label="Fuel Needed" value={`${res.litersNeeded} L`} />
        <StatCard label="Cost per km" value={res.costPerKm.toFixed(3)} />
      </div>
    </div>
  );
}

function ElectricityCostTool() {
  const [watts, setWatts] = useState(1500);
  const [hours, setHours] = useState(4);
  const [rate, setRate] = useState(0.18);
  const res = useMemo(() => calculateElectricityCost(watts, hours, rate), [watts, hours, rate]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <label className="space-y-1 text-xs text-zinc-500">Power (Watts)<input type="number" value={watts} onChange={(e) => setWatts(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Hours / Day<input type="number" step="0.5" value={hours} onChange={(e) => setHours(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Cost / kWh<input type="number" step="0.01" value={rate} onChange={(e) => setRate(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard label="Daily Usage" value={`${res.kwhPerDay} kWh`} />
        <StatCard label="Daily Cost" value={res.dailyCost.toFixed(2)} />
        <StatCard label="Monthly (30d)" value={res.monthlyCost.toFixed(2)} />
        <StatCard label="Yearly (365d)" value={res.yearlyCost.toFixed(2)} />
      </div>
    </div>
  );
}

function RunningPaceTool() {
  const [km, setKm] = useState(10);
  const [mins, setMins] = useState(48);
  const [secs, setSecs] = useState(30);
  const res = useMemo(() => calculateRunningPace(km, mins * 60 + secs), [km, mins, secs]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 sm:max-w-md">
        <label className="space-y-1 text-xs text-zinc-500">Distance (km)<input type="number" step="0.1" value={km} onChange={(e) => setKm(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Minutes<input type="number" value={mins} onChange={(e) => setMins(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Seconds<input type="number" value={secs} onChange={(e) => setSecs(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      {"error" in res ? <div className="text-xs text-red-600">{res.error}</div> : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <StatCard label="Pace (/km)" value={res.pacePerKm} />
            <StatCard label="Pace (/mi)" value={res.pacePerMile} />
            <StatCard label="Speed (km/h)" value={res.speedKmh} />
            <StatCard label="Speed (mph)" value={res.speedMph} />
          </div>
          <div className="grid gap-3 sm:grid-cols-4">
            {res.predictions.map((p) => <StatCard key={p.race} label={p.race} value={p.time} />)}
          </div>
        </div>
      )}
    </div>
  );
}

function DpiPrintTool() {
  const [w, setW] = useState(3000);
  const [h, setH] = useState(2000);
  const [dpi, setDpi] = useState(300);
  const res = useMemo(() => calculateDpiPrintSize(w, h, dpi), [w, h, dpi]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
        <label className="space-y-1 text-xs text-zinc-500">Width (px)<input type="number" value={w} onChange={(e) => setW(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Height (px)<input type="number" value={h} onChange={(e) => setH(Number(e.target.value) || 0)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">DPI / PPI<input type="number" value={dpi} onChange={(e) => setDpi(Number(e.target.value) || 72)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Print Size (Inches)" value={`${res.widthIn}" × ${res.heightIn}"`} />
        <StatCard label="Print Size (cm)" value={`${res.widthCm} × ${res.heightCm} cm`} />
        <StatCard label="Megapixels" value={`${res.megapixels} MP`} />
      </div>
    </div>
  );
}

function ResolutionTool() {
  const [w, setW] = useState(3840);
  const [h, setH] = useState(2160);
  const [diag, setDiag] = useState(27);
  const res = useMemo(() => calculateResolutionMetrics(w, h, diag), [w, h, diag]);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 sm:max-w-lg">
        <label className="space-y-1 text-xs text-zinc-500">Width (px)<input type="number" value={w} onChange={(e) => setW(Number(e.target.value) || 1)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Height (px)<input type="number" value={h} onChange={(e) => setH(Number(e.target.value) || 1)} className={`${INPUT_CLS} w-full font-mono`} /></label>
        <label className="space-y-1 text-xs text-zinc-500">Diagonal (in)<input type="number" step="0.1" value={diag} onChange={(e) => setDiag(Number(e.target.value) || 1)} className={`${INPUT_CLS} w-full font-mono`} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <StatCard label="Pixel Density" value={`${res.ppi} PPI`} />
        <StatCard label="Aspect Ratio" value={res.aspectRatio} />
        <StatCard label="Megapixels" value={`${res.megapixels} MP`} />
        <StatCard label="Total Pixels" value={res.totalPixels.toLocaleString()} />
      </div>
    </div>
  );
}
