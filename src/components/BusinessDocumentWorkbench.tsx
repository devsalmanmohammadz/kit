"use client";

import { useMemo, useState } from "react";
import { Check, Copy, Download, FileSpreadsheet, LoaderCircle, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { Tool } from "@/lib/tools";
import { calculateDocumentTotals, CURRENCY_NAMES, type DocumentLineItem } from "@/lib/engines/business";
import { generateBusinessDocumentPdf, type BusinessDocType } from "@/lib/engines/business-pdf";

interface DocPreset {
  docType: BusinessDocType;
  title: string;
  prefix: string;
  fromLabel: string;
  toLabel: string;
  notes: string;
  items: DocumentLineItem[];
}

function getDocPreset(slug: string): DocPreset {
  switch (slug) {
    case "receipt-generator":
      return {
        docType: "receipt",
        title: "Payment Receipt",
        prefix: "RCPT-2026-001",
        fromLabel: "Merchant / Seller",
        toLabel: "Received From",
        notes: "Thank you for your payment. This receipt confirms full settlement.",
        items: [
          { id: "1", description: "Annual Software License", quantity: 1, unitPrice: 240 },
          { id: "2", description: "Onboarding Consultation", quantity: 2, unitPrice: 75 },
        ],
      };
    case "quote-generator":
      return {
        docType: "quote",
        title: "Project Quote",
        prefix: "QT-2026-042",
        fromLabel: "Prepared By",
        toLabel: "Prepared For",
        notes: "Quote valid for 30 days. 50% deposit due upon approval.",
        items: [
          { id: "1", description: "UI/UX Design & Prototyping", quantity: 1, unitPrice: 1800 },
          { id: "2", description: "Frontend Engineering Sprint", quantity: 2, unitPrice: 1500 },
        ],
      };
    case "bill-generator":
      return {
        docType: "bill",
        title: "Bill",
        prefix: "BILL-104",
        fromLabel: "Biller",
        toLabel: "Customer",
        notes: "Payment due upon receipt.",
        items: [
          { id: "1", description: "Monthly Retainer Services", quantity: 1, unitPrice: 650 },
        ],
      };
    case "expense-report":
      return {
        docType: "expense-report",
        title: "Expense Report",
        prefix: "EXP-2026-Q1",
        fromLabel: "Employee / Submitter",
        toLabel: "Department / Approver",
        notes: "Receipts verified locally. Submit for reimbursement.",
        items: [
          { id: "1", date: "2026-03-04", category: "Travel", description: "Airport Rail Ticket", quantity: 1, unitPrice: 38.5 },
          { id: "2", date: "2026-03-05", category: "Meals", description: "Client Working Lunch", quantity: 1, unitPrice: 64.0 },
          { id: "3", date: "2026-03-06", category: "Lodging", description: "Conference Hotel (2 nights)", quantity: 2, unitPrice: 189.0 },
        ],
      };
    case "packing-slip":
      return {
        docType: "packing-slip",
        title: "Packing Slip",
        prefix: "PKG-8831",
        fromLabel: "Ship From",
        toLabel: "Ship To",
        notes: "Inspect contents immediately upon delivery and report discrepancies within 48 hours.",
        items: [
          { id: "1", sku: "SKU-4401", description: "Wireless Mechanical Keyboard", quantity: 2, unitPrice: 0 },
          { id: "2", sku: "SKU-4409", description: "USB-C Braided Cable (2m)", quantity: 5, unitPrice: 0 },
        ],
      };
    case "invoice-hours":
      return {
        docType: "timesheet-invoice",
        title: "Timesheet Invoice",
        prefix: "TS-2026-019",
        fromLabel: "Contractor / Freelancer",
        toLabel: "Client",
        notes: "Logged hours verified against project milestones. Net 15 terms.",
        items: [
          { id: "1", date: "2026-03-02", description: "Architecture & API Specification", quantity: 6.5, unitPrice: 120 },
          { id: "2", date: "2026-03-03", description: "Core Component Implementation", quantity: 8, unitPrice: 120 },
          { id: "3", date: "2026-03-04", description: "Automated Test Suite & QA", quantity: 4.5, unitPrice: 120 },
        ],
      };
    case "purchase-order":
      return {
        docType: "purchase-order",
        title: "Purchase Order",
        prefix: "PO-2026-510",
        fromLabel: "Buyer / Organization",
        toLabel: "Vendor",
        notes: "Please reference this PO number on all shipping labels and invoices.",
        items: [
          { id: "1", sku: "MAT-101", description: "Ergonomic Desk Stand", quantity: 10, unitPrice: 85 },
          { id: "2", sku: "MAT-204", description: "27-inch 4K IPS Monitor", quantity: 4, unitPrice: 360 },
        ],
      };
    case "proforma-invoice":
      return {
        docType: "proforma-invoice",
        title: "Proforma Invoice",
        prefix: "PRO-2026-008",
        fromLabel: "Exporter / Seller",
        toLabel: "Importer / Buyer",
        notes: "Incoterms: FOB. This proforma invoice is for customs estimation and order confirmation.",
        items: [
          { id: "1", sku: "HS-8471", description: "Industrial Sensor Module", quantity: 25, unitPrice: 140 },
          { id: "2", sku: "HS-8544", description: "Shielded Connector Harness", quantity: 25, unitPrice: 18 },
        ],
      };
    case "credit-note":
      return {
        docType: "credit-note",
        title: "Credit Note",
        prefix: "CN-2026-012",
        fromLabel: "Issued By",
        toLabel: "Credit To",
        notes: "Credit applied toward future invoices or refunded to original payment method.",
        items: [
          { id: "1", description: "Returned Hardware Unit (Damaged in Transit)", quantity: 1, unitPrice: 299 },
        ],
      };
    case "invoice-generator":
    default:
      return {
        docType: "invoice",
        title: "Invoice",
        prefix: "INV-2026-001",
        fromLabel: "From (Your Business)",
        toLabel: "Bill To (Client)",
        notes: "Payment due within 14 days via bank transfer or card. Thank you for your business.",
        items: [
          { id: "1", description: "Product Design & Engineering", quantity: 10, unitPrice: 110 },
          { id: "2", description: "Performance & Accessibility Audit", quantity: 1, unitPrice: 450 },
        ],
      };
  }
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function BusinessDocumentWorkbench({ tool }: { tool: Tool }) {
  const preset = useMemo(() => getDocPreset(tool.slug), [tool.slug]);

  const [docNumber, setDocNumber] = useState(preset.prefix);
  const [referenceNumber, setReferenceNumber] = useState(tool.slug === "credit-note" ? "INV-2026-001" : "");
  const [issueDate, setIssueDate] = useState("2026-03-10");
  const [dueDate, setDueDate] = useState("2026-03-24");
  const [currency, setCurrency] = useState("USD");
  const [paymentMethod, setPaymentMethod] = useState(tool.slug === "receipt-generator" ? "Credit Card" : "");
  const [carrier, setCarrier] = useState(tool.slug === "packing-slip" ? "UPS Ground" : "");
  const [fromName, setFromName] = useState("Northstar Studio LLC");
  const [fromDetails, setFromDetails] = useState("420 Market Street, Suite 300\nSan Francisco, CA 94105\nbilling@northstar.example");
  const [toName, setToName] = useState("Acme Digital Corp");
  const [toDetails, setToDetails] = useState("742 Evergreen Terrace\nAustin, TX 78701\nap@acmedigital.example");
  const [items, setItems] = useState<DocumentLineItem[]>(preset.items);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [taxPercent, setTaxPercent] = useState(tool.slug === "packing-slip" || tool.slug === "expense-report" ? 0 : 8.5);
  const [shipping, setShipping] = useState(0);
  const [notes, setNotes] = useState(preset.notes);

  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [error, setError] = useState("");

  const isPackingSlip = preset.docType === "packing-slip";
  const isCreditNote = preset.docType === "credit-note";
  const isTimesheet = preset.docType === "timesheet-invoice";
  const isExpense = preset.docType === "expense-report";
  const currSymbol = CURRENCY_NAMES[currency]?.symbol ?? "$";

  const totals = useMemo(
    () => calculateDocumentTotals(items, { discountPercent, taxPercent, shipping }),
    [items, discountPercent, taxPercent, shipping],
  );

  const addItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        description: "",
        sku: isPackingSlip ? "SKU-NEW" : undefined,
        category: isExpense ? "General" : undefined,
        date: isExpense || isTimesheet ? issueDate : undefined,
        quantity: 1,
        unitPrice: isPackingSlip ? 0 : 50,
      },
    ]);
  };

  const updateItem = (id: string, patch: Partial<DocumentLineItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const removeItem = (id: string) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
  };

  const reset = () => {
    setDocNumber(preset.prefix);
    setReferenceNumber(tool.slug === "credit-note" ? "INV-2026-001" : "");
    setItems(preset.items);
    setDiscountPercent(0);
    setTaxPercent(isPackingSlip || isExpense ? 0 : 8.5);
    setShipping(0);
    setNotes(preset.notes);
    setStatusMsg("");
    setError("");
  };

  const handleDownloadPdf = async () => {
    if (!items.length) {
      setError("Add at least one line item.");
      return;
    }
    setGenerating(true);
    setError("");
    setStatusMsg("");
    try {
      const pdfBytes = await generateBusinessDocumentPdf({
        docType: preset.docType,
        title: preset.title,
        docNumber,
        referenceNumber,
        issueDate,
        dueDate: isPackingSlip || preset.docType === "receipt" ? undefined : dueDate,
        currencySymbol: currSymbol,
        fromName,
        fromDetails,
        toName,
        toDetails,
        paymentMethod,
        carrier,
        items,
        discountPercent,
        taxPercent,
        shipping,
        notes,
      });
      const blob = new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" });
      const safeNum = (docNumber || tool.slug).replace(/[^a-zA-Z0-9_-]/g, "-");
      triggerDownload(blob, `${safeNum}.pdf`);
      setStatusMsg(`Generated vector PDF (${(pdfBytes.byteLength / 1024).toFixed(1)} KB).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate PDF.");
    } finally {
      setGenerating(false);
    }
  };

  const handleExportCsv = () => {
    const header = isPackingSlip
      ? ["SKU", "Description", "Quantity"]
      : ["Date", "Category", "Description", isTimesheet ? "Hours" : "Qty", "UnitPrice", "LineTotal"];
    const rows = items.map((item) =>
      isPackingSlip
        ? [item.sku || "", item.description, String(item.quantity)]
        : [
            item.date || "",
            item.category || "",
            item.description,
            String(item.quantity),
            String(item.unitPrice),
            (item.quantity * item.unitPrice).toFixed(2),
          ],
    );
    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    triggerDownload(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${docNumber || tool.slug}.csv`);
    setStatusMsg("Exported line items to CSV.");
  };

  const handleCopyJson = async () => {
    const payload = {
      type: preset.docType,
      docNumber,
      issueDate,
      dueDate,
      currency,
      from: { name: fromName, details: fromDetails },
      to: { name: toName, details: toDetails },
      items,
      totals,
      notes,
    };
    await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const fmt = (n: number) => `${currSymbol}${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-zinc-950 dark:text-white">{preset.title} Builder</h2>
          <button
            type="button"
            onClick={reset}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <RotateCcw size={13} /> Reset
          </button>
        </div>

        {/* Metadata Row */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Document #
            <input value={docNumber} onChange={(e) => setDocNumber(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
          </label>
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Issue Date
            <input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
          </label>
          {!isPackingSlip && preset.docType !== "receipt" && (
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              {preset.docType === "quote" ? "Valid Until" : "Due Date"}
              <input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
          )}
          {!isPackingSlip && (
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Currency
              <select value={currency} onChange={(e) => setCurrency(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                {Object.entries(CURRENCY_NAMES).map(([code, meta]) => (
                  <option key={code} value={code}>{code} ({meta.symbol})</option>
                ))}
              </select>
            </label>
          )}
          {preset.docType === "receipt" && (
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Payment Method
              <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950">
                <option value="Credit Card">Credit Card</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Check">Check</option>
              </select>
            </label>
          )}
          {isPackingSlip && (
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Carrier / Tracking
              <input value={carrier} onChange={(e) => setCarrier(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
          )}
          {isCreditNote && (
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              Original Invoice Ref
              <input value={referenceNumber} onChange={(e) => setReferenceNumber(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-white px-3 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950" />
            </label>
          )}
        </div>

        {/* Parties */}
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              {preset.fromLabel}
              <input value={fromName} onChange={(e) => setFromName(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium dark:border-zinc-700 dark:bg-zinc-900" />
            </label>
            <textarea rows={3} value={fromDetails} onChange={(e) => setFromDetails(e.target.value)} placeholder="Address, email, tax ID" className="w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900" />
          </div>
          <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
            <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
              {preset.toLabel}
              <input value={toName} onChange={(e) => setToName(e.target.value)} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-3 text-sm font-medium dark:border-zinc-700 dark:bg-zinc-900" />
            </label>
            <textarea rows={3} value={toDetails} onChange={(e) => setToDetails(e.target.value)} placeholder="Client address and contact details" className="w-full rounded-lg border border-zinc-200 bg-white p-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-900" />
          </div>
        </div>

        {/* Line Items */}
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
              {isTimesheet ? "Logged Hours" : isExpense ? "Expense Entries" : "Line Items"}
            </span>
            <button
              type="button"
              onClick={addItem}
              className="flex items-center gap-1 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Plus size={13} /> Add row
            </button>
          </div>
          <div className="space-y-2">
            {items.map((item) => (
              <div key={item.id} className="grid grid-cols-12 items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50/60 p-2.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                {(isPackingSlip || preset.docType === "purchase-order" || preset.docType === "proforma-invoice") && (
                  <input
                    value={item.sku || ""}
                    onChange={(e) => updateItem(item.id, { sku: e.target.value })}
                    placeholder="SKU"
                    aria-label="Item SKU"
                    className="col-span-12 h-9 rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-xs sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-900"
                  />
                )}
                {(isExpense || isTimesheet) && (
                  <input
                    type="date"
                    value={item.date || ""}
                    onChange={(e) => updateItem(item.id, { date: e.target.value })}
                    aria-label="Entry date"
                    className="col-span-6 h-9 rounded-lg border border-zinc-200 bg-white px-2 text-xs sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-900"
                  />
                )}
                <input
                  value={item.description}
                  onChange={(e) => updateItem(item.id, { description: e.target.value })}
                  placeholder="Item or service description"
                  aria-label="Description"
                  className={`h-9 rounded-lg border border-zinc-200 bg-white px-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-900 ${
                    isPackingSlip
                      ? "col-span-12 sm:col-span-7"
                      : isExpense || isTimesheet || preset.docType === "purchase-order" || preset.docType === "proforma-invoice"
                        ? "col-span-12 sm:col-span-4"
                        : "col-span-12 sm:col-span-6"
                  }`}
                />
                <input
                  type="number"
                  min={0}
                  step={isTimesheet ? 0.25 : 1}
                  value={item.quantity}
                  onChange={(e) => updateItem(item.id, { quantity: Math.max(0, Number(e.target.value) || 0) })}
                  aria-label={isTimesheet ? "Hours" : "Quantity"}
                  className="col-span-4 h-9 rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-sm sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-900"
                />
                {!isPackingSlip && (
                  <>
                    <input
                      type="number"
                      min={0}
                      step={0.01}
                      value={item.unitPrice}
                      onChange={(e) => updateItem(item.id, { unitPrice: Math.max(0, Number(e.target.value) || 0) })}
                      aria-label={isTimesheet ? "Hourly rate" : "Unit price"}
                      className="col-span-5 h-9 rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-sm sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-900"
                    />
                    <span className="col-span-2 text-right font-mono text-xs font-semibold tabular-nums text-zinc-700 sm:col-span-1 dark:text-zinc-300">
                      {fmt(item.quantity * item.unitPrice)}
                    </span>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  aria-label="Remove row"
                  className="col-span-1 grid size-9 place-items-center justify-self-end rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Totals & Notes */}
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <label className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400">
            Notes & Payment Terms
            <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 w-full rounded-lg border border-zinc-200 bg-white p-3 text-sm dark:border-zinc-700 dark:bg-zinc-950" />
          </label>

          {!isPackingSlip ? (
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="grid grid-cols-3 gap-2">
                <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Discount %
                  <input type="number" min={0} max={100} step={0.5} value={discountPercent} onChange={(e) => setDiscountPercent(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-900" />
                </label>
                <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Tax %
                  <input type="number" min={0} max={100} step={0.1} value={taxPercent} onChange={(e) => setTaxPercent(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-900" />
                </label>
                <label className="text-xs font-semibold text-zinc-600 dark:text-zinc-400">
                  Shipping
                  <input type="number" min={0} step={0.01} value={shipping} onChange={(e) => setShipping(Math.max(0, Number(e.target.value) || 0))} className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-white px-2.5 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-900" />
                </label>
              </div>
              <div className="space-y-1.5 border-t border-zinc-200 pt-3 text-sm dark:border-zinc-800">
                <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{fmt(totals.subtotal)}</span>
                </div>
                {totals.discountAmount > 0 && (
                  <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                    <span>Discount ({discountPercent}%)</span>
                    <span className="font-mono tabular-nums">-{fmt(totals.discountAmount)}</span>
                  </div>
                )}
                {totals.taxAmount > 0 && (
                  <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                    <span>Tax ({taxPercent}%)</span>
                    <span className="font-mono tabular-nums">{fmt(totals.taxAmount)}</span>
                  </div>
                )}
                {totals.shipping > 0 && (
                  <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                    <span>Shipping</span>
                    <span className="font-mono tabular-nums">{fmt(totals.shipping)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-zinc-200 pt-2 text-base font-bold text-zinc-950 dark:border-zinc-800 dark:text-white">
                  <span>{isCreditNote ? "Total Credit" : preset.docType === "receipt" ? "Amount Paid" : "Total Due"}</span>
                  <span className="font-mono tabular-nums" data-testid="doc-grand-total">
                    {isCreditNote ? "-" : ""}{fmt(totals.grandTotal)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col justify-center rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-950">
              <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Shipment Summary</p>
              <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-zinc-950 dark:text-white">
                {items.reduce((sum, i) => sum + Math.max(0, i.quantity), 0)} units
              </p>
              <p className="mt-1 text-xs text-zinc-500">Across {items.length} SKU line(s) · Prices hidden on packing slip</p>
            </div>
          )}
        </div>

        {error && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
        {statusMsg && <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">{statusMsg}</p>}

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={generating}
            className="flex h-10 items-center gap-2 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white transition hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {generating ? <LoaderCircle size={15} className="animate-spin" /> : <Download size={15} />}
            Download Vector PDF
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <FileSpreadsheet size={15} /> Export CSV
          </button>
          <button
            type="button"
            onClick={handleCopyJson}
            className="flex h-10 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Copied JSON" : "Copy JSON"}
          </button>
        </div>
      </div>
    </div>
  );
}
