"use client";

import { useMemo, useState } from "react";
import { Check, Copy, RotateCcw } from "lucide-react";
import type { Tool } from "@/lib/tools";
import {
  calculateBreakEven,
  calculateCommission,
  calculateConversionRate,
  calculateCpc,
  calculateCpm,
  calculateCtr,
  calculateFreelanceRate,
  calculateRevenue,
  calculateRoas,
  calculateRoi,
  calculateSimpleInterest,
  calculateVat,
  convertSalary,
} from "@/lib/engines/business";

const moneyFmt = (n: number) =>
  `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function BusinessCalculatorWorkbench({ tool }: { tool: Tool }) {
  const [copied, setCopied] = useState(false);

  // Shared numeric state inputs keyed cleanly by slug
  const [a, setA] = useState(() => {
    switch (tool.slug) {
      case "break-even-calculator": return 15000;
      case "revenue-calculator": return 49;
      case "commission-calculator": return 85000;
      case "salary-calculator": return 45;
      case "roi-calculator": return 10000;
      case "roas-calculator": return 2500;
      case "conversion-rate": return 12500;
      case "ctr-calculator": return 50000;
      case "cpm-calculator": return 1200;
      case "cpc-calculator": return 950;
      case "freelance-rate-calculator": return 95000;
      case "simple-interest": return 10000;
      case "vat-calculator": return 250;
      default: return 100;
    }
  });

  const [b, setB] = useState(() => {
    switch (tool.slug) {
      case "break-even-calculator": return 22;
      case "revenue-calculator": return 420;
      case "commission-calculator": return 8;
      case "salary-calculator": return 40;
      case "roi-calculator": return 14800;
      case "roas-calculator": return 11250;
      case "conversion-rate": return 385;
      case "ctr-calculator": return 1450;
      case "cpm-calculator": return 150000;
      case "cpc-calculator": return 640;
      case "freelance-rate-calculator": return 12000;
      case "simple-interest": return 6.5;
      case "vat-calculator": return 20;
      default: return 10;
    }
  });

  const [c, setC] = useState(() => {
    switch (tool.slug) {
      case "break-even-calculator": return 60;
      case "revenue-calculator": return 5;
      case "commission-calculator": return 3500;
      case "salary-calculator": return 52;
      case "roi-calculator": return 2;
      case "roas-calculator": return 45;
      case "conversion-rate": return 79;
      case "cpc-calculator": return 32;
      case "freelance-rate-calculator": return 25;
      case "simple-interest": return 3;
      default: return 0;
    }
  });

  const [d, setD] = useState(() => {
    switch (tool.slug) {
      case "break-even-calculator": return 10000;
      case "revenue-calculator": return 2;
      case "commission-calculator": return 75000;
      case "freelance-rate-calculator": return 28;
      default: return 0;
    }
  });

  const [e, setE] = useState(() => (tool.slug === "freelance-rate-calculator" ? 46 : 1500));
  const [salaryPeriod, setSalaryPeriod] = useState<"hourly" | "daily" | "weekly" | "biweekly" | "monthly" | "annual">("hourly");
  const [vatMode, setVatMode] = useState<"add" | "extract">("add");

  const computed = useMemo<{ metrics: { label: string; value: string; accent?: boolean }[]; error?: string }>(() => {
    try {
      switch (tool.slug) {
        case "break-even-calculator": {
          const r = calculateBreakEven(a, b, c, d);
          return {
            metrics: [
              { label: "Break-even units", value: `${Math.ceil(r.breakEvenUnits).toLocaleString()} units`, accent: true },
              { label: "Break-even revenue", value: moneyFmt(r.breakEvenRevenue) },
              { label: "Contribution margin", value: `${moneyFmt(r.contributionMargin)} (${r.contributionRatio.toFixed(1)}%)` },
              { label: "Units for target profit", value: `${Math.ceil(r.targetUnits).toLocaleString()} (${moneyFmt(r.targetRevenue)})` },
            ],
          };
        }
        case "revenue-calculator": {
          const r = calculateRevenue(a, b, c, d);
          return {
            metrics: [
              { label: "Net Revenue", value: moneyFmt(r.net), accent: true },
              { label: "Gross Revenue", value: moneyFmt(r.gross) },
              { label: "Discounts & Refunds", value: `-${moneyFmt(r.discounts + r.refunds)}` },
              { label: "Annualized Run Rate (×12)", value: moneyFmt(r.annualRunRate) },
            ],
          };
        }
        case "commission-calculator": {
          const r = calculateCommission(a, b, c, d, e);
          return {
            metrics: [
              { label: "Total Compensation", value: moneyFmt(r.totalPay), accent: true },
              { label: "Commission Earned", value: moneyFmt(r.commission) },
              { label: "Tier Bonus Earned", value: moneyFmt(r.bonus) },
              { label: "Effective Rate on Sales", value: `${r.effectiveRate.toFixed(2)}%` },
            ],
          };
        }
        case "salary-calculator": {
          const r = convertSalary(a, salaryPeriod, b, c);
          return {
            metrics: [
              { label: "Annual Salary", value: moneyFmt(r.annual), accent: true },
              { label: "Monthly", value: moneyFmt(r.monthly) },
              { label: "Bi-weekly", value: moneyFmt(r.biweekly) },
              { label: "Weekly", value: moneyFmt(r.weekly) },
              { label: "Daily (5d/wk)", value: moneyFmt(r.daily) },
              { label: "Hourly", value: moneyFmt(r.hourly) },
            ],
          };
        }
        case "roi-calculator": {
          const r = calculateRoi(a, b, c);
          return {
            metrics: [
              { label: "Total ROI", value: `${r.roiPercent.toFixed(2)}%`, accent: true },
              { label: "Net Profit / Loss", value: moneyFmt(r.netProfit) },
              { label: "Annualized ROI (CAGR)", value: `${r.annualizedRoi.toFixed(2)}% / yr` },
            ],
          };
        }
        case "roas-calculator": {
          const r = calculateRoas(a, b, c);
          return {
            metrics: [
              { label: "ROAS Multiple", value: `${r.roasRatio.toFixed(2)}×`, accent: true },
              { label: "ROAS Percentage", value: `${r.roasPercent.toFixed(1)}%` },
              { label: "Break-even ROAS", value: `${r.breakEvenRoas.toFixed(2)}×` },
              { label: "Estimated Net Profit", value: moneyFmt(r.netProfit) },
            ],
          };
        }
        case "conversion-rate": {
          const r = calculateConversionRate(a, b, c);
          return {
            metrics: [
              { label: "Conversion Rate", value: `${r.rate.toFixed(2)}%`, accent: true },
              { label: "Total Attributed Revenue", value: moneyFmt(r.revenue) },
              { label: "Revenue per Visitor", value: moneyFmt(r.revenuePerVisitor) },
            ],
          };
        }
        case "ctr-calculator": {
          const r = calculateCtr(a, b);
          return {
            metrics: [
              { label: "Click-Through Rate (CTR)", value: `${r.ctrPercent.toFixed(2)}%`, accent: true },
              { label: "Clicks per 1,000 Impressions", value: r.clicksPerThousand.toFixed(2) },
            ],
          };
        }
        case "cpm-calculator": {
          const r = calculateCpm(a, b);
          return {
            metrics: [
              { label: "Cost per Mille (CPM)", value: moneyFmt(r.cpm), accent: true },
              { label: "Cost per Single Impression", value: `$${r.costPerImpression.toFixed(5)}` },
            ],
          };
        }
        case "cpc-calculator": {
          const r = calculateCpc(a, b, c);
          return {
            metrics: [
              { label: "Cost per Click (CPC)", value: moneyFmt(r.cpc), accent: true },
              { label: "Cost per Acquisition (CPA)", value: c > 0 ? moneyFmt(r.cpa) : "—" },
            ],
          };
        }
        case "freelance-rate-calculator": {
          const r = calculateFreelanceRate({
            targetAnnualIncome: a,
            annualExpenses: b,
            taxRatePercent: c,
            billableHoursPerWeek: d,
            workingWeeksPerYear: e,
          });
          return {
            metrics: [
              { label: "Recommended Hourly Rate", value: `${moneyFmt(r.hourlyRate)} / hr`, accent: true },
              { label: "Recommended Day Rate (8h)", value: moneyFmt(r.dayRate) },
              { label: "Required Gross Revenue / Yr", value: moneyFmt(r.grossRevenueNeeded) },
              { label: "Monthly Billing Target", value: moneyFmt(r.monthlyTarget) },
              { label: "Total Billable Hours / Yr", value: `${r.totalBillableHours.toLocaleString()} hrs` },
            ],
          };
        }
        case "simple-interest": {
          const r = calculateSimpleInterest(a, b, c);
          return {
            metrics: [
              { label: "Simple Interest Earned", value: moneyFmt(r.interest), accent: true },
              { label: "Total Final Amount", value: moneyFmt(r.totalAmount) },
              { label: "Average Monthly Interest", value: moneyFmt(r.monthlyInterest) },
            ],
          };
        }
        case "vat-calculator": {
          const r = calculateVat(a, b, vatMode);
          return {
            metrics: [
              { label: "Gross Amount (Incl. Tax)", value: moneyFmt(r.gross), accent: vatMode === "add" },
              { label: "Net Amount (Excl. Tax)", value: moneyFmt(r.net), accent: vatMode === "extract" },
              { label: `Tax Amount (${b}%)`, value: moneyFmt(r.vat) },
            ],
          };
        }
        default:
          return { metrics: [] };
      }
    } catch (err) {
      return { metrics: [], error: err instanceof Error ? err.message : "Invalid inputs." };
    }
  }, [tool.slug, a, b, c, d, e, salaryPeriod, vatMode]);

  const copySummary = async () => {
    const text = computed.metrics.map((m) => `${m.label}: ${m.value}`).join("\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const reset = () => {
    setA(1000);
    setB(10);
    setC(20);
    setD(0);
    setE(48);
  };

  const numInput = (label: string, value: number, onChange: (v: number) => void, step = 1) => (
    <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
      {label}
      <input
        type="number"
        step={step}
        value={value}
        onChange={(ev) => onChange(Number(ev.target.value) || 0)}
        className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
      />
    </label>
  );

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Inputs</h2>
        <button
          type="button"
          onClick={reset}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          <RotateCcw size={13} /> Reset
        </button>
      </div>

      {tool.slug === "break-even-calculator" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {numInput("Fixed Costs ($)", a, setA, 100)}
          {numInput("Variable Cost / Unit ($)", b, setB, 1)}
          {numInput("Selling Price / Unit ($)", c, setC, 1)}
          {numInput("Target Profit ($, optional)", d, setD, 100)}
        </div>
      )}

      {tool.slug === "revenue-calculator" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {numInput("Unit Price / ARPU ($)", a, setA, 1)}
          {numInput("Units Sold / Customers", b, setB, 1)}
          {numInput("Discount Rate (%)", c, setC, 0.5)}
          {numInput("Refund / Churn Rate (%)", d, setD, 0.5)}
        </div>
      )}

      {tool.slug === "commission-calculator" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {numInput("Total Sales ($)", a, setA, 500)}
          {numInput("Commission Rate (%)", b, setB, 0.5)}
          {numInput("Base Salary ($)", c, setC, 100)}
          {numInput("Bonus Quota ($)", d, setD, 500)}
          {numInput("Quota Bonus ($)", e, setE, 100)}
        </div>
      )}

      {tool.slug === "salary-calculator" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {numInput("Amount ($)", a, setA, 1)}
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Input Period
            <select
              value={salaryPeriod}
              onChange={(ev) => setSalaryPeriod(ev.target.value as typeof salaryPeriod)}
              className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            >
              <option value="hourly">Hourly</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="biweekly">Bi-weekly</option>
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
            </select>
          </label>
          {numInput("Hours / Week", b, setB, 1)}
          {numInput("Weeks / Year", c, setC, 1)}
        </div>
      )}

      {tool.slug === "roi-calculator" && (
        <div className="grid gap-4 sm:grid-cols-3">
          {numInput("Initial Investment ($)", a, setA, 100)}
          {numInput("Final Returned Value ($)", b, setB, 100)}
          {numInput("Holding Period (Years)", c, setC, 0.5)}
        </div>
      )}

      {tool.slug === "roas-calculator" && (
        <div className="grid gap-4 sm:grid-cols-3">
          {numInput("Ad Spend ($)", a, setA, 50)}
          {numInput("Attributed Revenue ($)", b, setB, 100)}
          {numInput("Gross Profit Margin (%)", c, setC, 1)}
        </div>
      )}

      {tool.slug === "conversion-rate" && (
        <div className="grid gap-4 sm:grid-cols-3">
          {numInput("Total Visitors / Leads", a, setA, 100)}
          {numInput("Conversions", b, setB, 1)}
          {numInput("Average Order Value ($)", c, setC, 1)}
        </div>
      )}

      {tool.slug === "ctr-calculator" && (
        <div className="grid gap-4 sm:grid-cols-2">
          {numInput("Total Impressions", a, setA, 1000)}
          {numInput("Total Clicks", b, setB, 10)}
        </div>
      )}

      {tool.slug === "cpm-calculator" && (
        <div className="grid gap-4 sm:grid-cols-2">
          {numInput("Campaign Spend ($)", a, setA, 50)}
          {numInput("Total Impressions", b, setB, 1000)}
        </div>
      )}

      {tool.slug === "cpc-calculator" && (
        <div className="grid gap-4 sm:grid-cols-3">
          {numInput("Campaign Spend ($)", a, setA, 25)}
          {numInput("Total Clicks", b, setB, 10)}
          {numInput("Conversions (optional)", c, setC, 1)}
        </div>
      )}

      {tool.slug === "freelance-rate-calculator" && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {numInput("Target Net Income / Yr ($)", a, setA, 1000)}
          {numInput("Annual Overhead ($)", b, setB, 500)}
          {numInput("Tax Reserve (%)", c, setC, 1)}
          {numInput("Billable Hours / Week", d, setD, 1)}
          {numInput("Working Weeks / Yr", e, setE, 1)}
        </div>
      )}

      {tool.slug === "simple-interest" && (
        <div className="grid gap-4 sm:grid-cols-3">
          {numInput("Principal ($)", a, setA, 100)}
          {numInput("Annual Interest Rate (%)", b, setB, 0.25)}
          {numInput("Time (Years)", c, setC, 0.5)}
        </div>
      )}

      {tool.slug === "vat-calculator" && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(["add", "extract"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setVatMode(m)}
                className={`rounded-lg px-4 py-2 text-xs font-semibold transition ${
                  vatMode === m
                    ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                    : "border border-zinc-200 text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
                }`}
              >
                {m === "add" ? "Add VAT / Tax to Net" : "Extract VAT / Tax from Gross"}
              </button>
            ))}
            {[5, 7.5, 10, 15, 18, 20].map((rate) => (
              <button
                key={rate}
                type="button"
                onClick={() => setB(rate)}
                className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 font-mono text-xs font-medium text-zinc-700 hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
              >
                {rate}%
              </button>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {numInput(vatMode === "add" ? "Net Amount (Excl. Tax)" : "Gross Amount (Incl. Tax)", a, setA, 10)}
            {numInput("VAT / GST / Sales Tax Rate (%)", b, setB, 0.5)}
          </div>
        </div>
      )}

      {computed.error ? (
        <p className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {computed.error}
        </p>
      ) : (
        <div className="mt-6 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {computed.metrics.map((m) => (
              <div
                key={m.label}
                className={`rounded-xl border p-4 ${
                  m.accent
                    ? "border-blue-200 bg-blue-50/70 dark:border-blue-900/60 dark:bg-blue-950/30"
                    : "border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950"
                }`}
              >
                <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{m.label}</p>
                <p className="mt-1 font-mono text-xl font-bold tabular-nums text-zinc-950 dark:text-white">{m.value}</p>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={copySummary}
            className="flex h-9 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? "Copied summary" : "Copy result summary"}
          </button>
        </div>
      )}
    </div>
  );
}
