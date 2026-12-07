/**
 * Vector Business Document PDF Generator built on MIT-licensed pdf-lib.
 * Runs 100% locally in the browser with zero external servers or paid services.
 */

import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { calculateDocumentTotals, type DocumentLineItem } from "./business";

export type BusinessDocType =
  | "invoice"
  | "receipt"
  | "quote"
  | "bill"
  | "expense-report"
  | "packing-slip"
  | "timesheet-invoice"
  | "purchase-order"
  | "proforma-invoice"
  | "credit-note";

export interface BusinessDocumentInput {
  docType: BusinessDocType;
  title: string;
  docNumber: string;
  referenceNumber?: string;
  issueDate: string;
  dueDate?: string;
  currencySymbol: string;
  fromName: string;
  fromDetails: string;
  toName: string;
  toDetails: string;
  paymentMethod?: string;
  carrier?: string;
  items: DocumentLineItem[];
  discountPercent: number;
  taxPercent: number;
  shipping: number;
  notes: string;
}

function sanitizePdfText(text: string): string {
  // StandardFonts (Helvetica) use WinAnsi encoding; replace unsupported glyphs cleanly
  return (text || "")
    .replace(/₹/g, "INR ")
    .replace(/€/g, "EUR ")
    .replace(/£/g, "GBP ")
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, " ");
}

function money(symbol: string, value: number): string {
  const safeSym = sanitizePdfText(symbol);
  return `${safeSym}${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export async function generateBusinessDocumentPdf(input: BusinessDocumentInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]); // A4 portrait
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const { width, height } = page.getSize();
  const margin = 44;
  let y = height - margin;

  const dark = rgb(0.06, 0.06, 0.08);
  const muted = rgb(0.42, 0.44, 0.48);
  const accent = rgb(0.14, 0.39, 0.92);
  const border = rgb(0.88, 0.89, 0.91);
  const lightBg = rgb(0.97, 0.97, 0.98);

  const isPackingSlip = input.docType === "packing-slip";
  const isCreditNote = input.docType === "credit-note";
  const isTimesheet = input.docType === "timesheet-invoice";
  const isExpense = input.docType === "expense-report";

  // Header band
  page.drawText(sanitizePdfText(input.title.toUpperCase()), {
    x: margin,
    y,
    size: 20,
    font: bold,
    color: accent,
  });

  const docMetaLines = [
    `Number: ${input.docNumber || "DRAFT"}`,
    `Date: ${input.issueDate || "—"}`,
    input.dueDate ? `${input.docType === "quote" ? "Valid until" : "Due date"}: ${input.dueDate}` : "",
    input.referenceNumber ? `Reference: ${input.referenceNumber}` : "",
    input.paymentMethod ? `Payment: ${input.paymentMethod}` : "",
    input.carrier ? `Carrier: ${input.carrier}` : "",
  ].filter(Boolean);

  let metaY = y + 4;
  for (const line of docMetaLines) {
    const clean = sanitizePdfText(line);
    const w = font.widthOfTextAtSize(clean, 9.5);
    page.drawText(clean, { x: width - margin - w, y: metaY, size: 9.5, font, color: dark });
    metaY -= 14;
  }

  y -= 28;
  page.drawLine({
    start: { x: margin, y },
    end: { x: width - margin, y },
    thickness: 1,
    color: border,
  });

  // From / To columns
  y -= 22;
  const colMid = width / 2 + 12;

  const fromLabel = isExpense ? "SUBMITTED BY" : isPackingSlip ? "SHIP FROM" : "FROM";
  const toLabel =
    input.docType === "purchase-order"
      ? "VENDOR"
      : isPackingSlip
        ? "SHIP TO"
        : isExpense
          ? "DEPARTMENT / APPROVER"
          : "BILL TO";

  page.drawText(fromLabel, { x: margin, y, size: 8, font: bold, color: muted });
  page.drawText(toLabel, { x: colMid, y, size: 8, font: bold, color: muted });
  y -= 15;

  page.drawText(sanitizePdfText(input.fromName || "Your Company"), { x: margin, y, size: 11, font: bold, color: dark });
  page.drawText(sanitizePdfText(input.toName || "Client Name"), { x: colMid, y, size: 11, font: bold, color: dark });
  y -= 14;

  const fromLines = sanitizePdfText(input.fromDetails).split("\n").slice(0, 4);
  const toLines = sanitizePdfText(input.toDetails).split("\n").slice(0, 4);
  const partyRowCount = Math.max(fromLines.length, toLines.length);

  for (let i = 0; i < partyRowCount; i++) {
    if (fromLines[i]) {
      page.drawText(fromLines[i], { x: margin, y, size: 9.5, font, color: muted });
    }
    if (toLines[i]) {
      page.drawText(toLines[i], { x: colMid, y, size: 9.5, font, color: muted });
    }
    y -= 13;
  }

  // Table header
  y -= 16;
  const tableWidth = width - margin * 2;
  page.drawRectangle({
    x: margin,
    y: y - 6,
    width: tableWidth,
    height: 22,
    color: lightBg,
    borderColor: border,
    borderWidth: 0.75,
  });

  const colDescX = margin + 8;
  const colQtyX = isPackingSlip ? width - margin - 130 : width - margin - 210;
  const colRateX = width - margin - 140;
  const colAmtX = width - margin - 68;

  page.drawText(isExpense ? "DATE / EXPENSE DESCRIPTION" : isTimesheet ? "TASK / HOURS DESCRIPTION" : "DESCRIPTION", {
    x: colDescX,
    y: y + 1,
    size: 8.5,
    font: bold,
    color: dark,
  });
  page.drawText(isTimesheet ? "HOURS" : isPackingSlip ? "QTY SHIPPED" : "QTY", {
    x: colQtyX,
    y: y + 1,
    size: 8.5,
    font: bold,
    color: dark,
  });
  if (!isPackingSlip) {
    page.drawText(isTimesheet ? "RATE" : "UNIT PRICE", { x: colRateX, y: y + 1, size: 8.5, font: bold, color: dark });
    page.drawText("AMOUNT", { x: colAmtX, y: y + 1, size: 8.5, font: bold, color: dark });
  }

  y -= 24;

  // Table rows
  const items = input.items.slice(0, 18);
  for (const item of items) {
    const descPrefix = [item.date, item.category, item.sku].filter(Boolean).join(" · ");
    const fullDesc = sanitizePdfText(descPrefix ? `[${descPrefix}] ${item.description}` : item.description).slice(0, 62);
    const lineAmount = Math.max(0, item.quantity) * Math.max(0, item.unitPrice);

    page.drawText(fullDesc || "Line item", { x: colDescX, y, size: 9.5, font, color: dark });
    page.drawText(String(item.quantity), { x: colQtyX, y, size: 9.5, font, color: dark });
    if (!isPackingSlip) {
      page.drawText(money(input.currencySymbol, item.unitPrice), { x: colRateX, y, size: 9.5, font, color: dark });
      page.drawText(
        `${isCreditNote ? "-" : ""}${money(input.currencySymbol, lineAmount)}`,
        { x: colAmtX, y, size: 9.5, font: bold, color: dark },
      );
    }

    y -= 10;
    page.drawLine({
      start: { x: margin, y },
      end: { x: width - margin, y },
      thickness: 0.5,
      color: border,
    });
    y -= 14;
    if (y < 150) break;
  }

  // Totals summary (omitted on packing slips)
  if (!isPackingSlip) {
    const totals = calculateDocumentTotals(input.items, {
      discountPercent: input.discountPercent,
      taxPercent: input.taxPercent,
      shipping: input.shipping,
    });
    const sign = isCreditNote ? "-" : "";
    const sumLabelX = width - margin - 185;
    const sumValX = width - margin - 75;

    y -= 8;
    const rows: [string, string, boolean][] = [
      ["Subtotal", `${sign}${money(input.currencySymbol, totals.subtotal)}`, false],
    ];
    if (totals.discountAmount > 0) {
      rows.push([`Discount (${input.discountPercent}%)`, `-${money(input.currencySymbol, totals.discountAmount)}`, false]);
    }
    if (totals.taxAmount > 0) {
      rows.push([`Tax (${input.taxPercent}%)`, `${sign}${money(input.currencySymbol, totals.taxAmount)}`, false]);
    }
    if (totals.shipping > 0) {
      rows.push(["Shipping / Fees", money(input.currencySymbol, totals.shipping), false]);
    }
    rows.push([
      isCreditNote ? "TOTAL CREDIT" : input.docType === "receipt" ? "AMOUNT PAID" : "TOTAL DUE",
      `${sign}${money(input.currencySymbol, totals.grandTotal)}`,
      true,
    ]);

    for (const [label, val, isTotal] of rows) {
      page.drawText(label, {
        x: sumLabelX,
        y,
        size: isTotal ? 11 : 9.5,
        font: isTotal ? bold : font,
        color: isTotal ? accent : muted,
      });
      page.drawText(val, {
        x: sumValX,
        y,
        size: isTotal ? 11 : 9.5,
        font: isTotal ? bold : font,
        color: isTotal ? dark : dark,
      });
      y -= isTotal ? 20 : 15;
    }
  } else {
    const totalItems = input.items.reduce((sum, i) => sum + Math.max(0, i.quantity), 0);
    y -= 10;
    page.drawText(`Total units packed: ${totalItems}`, {
      x: margin,
      y,
      size: 10.5,
      font: bold,
      color: dark,
    });
    y -= 20;
  }

  // Notes footer
  if (input.notes.trim()) {
    y -= 8;
    page.drawText("NOTES & TERMS", { x: margin, y, size: 8, font: bold, color: muted });
    y -= 14;
    const noteLines = sanitizePdfText(input.notes).split("\n").slice(0, 5);
    for (const line of noteLines) {
      page.drawText(line.slice(0, 95), { x: margin, y, size: 9, font, color: muted });
      y -= 13;
    }
  }

  page.drawText("Generated locally in your browser with ALLKIT", {
    x: margin,
    y: 28,
    size: 8,
    font,
    color: muted,
  });

  return pdf.save();
}
