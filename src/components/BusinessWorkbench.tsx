"use client";

import type { Tool } from "@/lib/tools";
import BusinessCalculatorWorkbench from "./BusinessCalculatorWorkbench";
import BusinessDocumentWorkbench from "./BusinessDocumentWorkbench";
import BusinessUtilityWorkbench from "./BusinessUtilityWorkbench";

const DOCUMENT_SLUGS = new Set([
  "invoice-generator",
  "receipt-generator",
  "quote-generator",
  "bill-generator",
  "expense-report",
  "packing-slip",
  "invoice-hours",
  "purchase-order",
  "proforma-invoice",
  "credit-note",
]);

const UTILITY_SLUGS = new Set([
  "amount-in-words",
  "number-to-words",
  "utm-builder",
  "vcard-qr",
  "barcode-generator",
  "ean-barcode",
  "upc-barcode",
  "signature-extractor",
]);

export default function BusinessWorkbench({ tool }: { tool: Tool }) {
  if (DOCUMENT_SLUGS.has(tool.slug)) {
    return <BusinessDocumentWorkbench tool={tool} />;
  }
  if (UTILITY_SLUGS.has(tool.slug)) {
    return <BusinessUtilityWorkbench tool={tool} />;
  }
  return <BusinessCalculatorWorkbench tool={tool} />;
}
