import { describe, expect, it } from "vitest";
import {
  amountInWords,
  buildUtmUrl,
  buildVCardPayload,
  calculateBreakEven,
  calculateCommission,
  calculateConversionRate,
  calculateCpc,
  calculateCpm,
  calculateCtr,
  calculateDocumentTotals,
  calculateFreelanceRate,
  calculateRevenue,
  calculateRoas,
  calculateRoi,
  calculateSimpleInterest,
  calculateVat,
  computeEanCheckDigit,
  convertSalary,
  encodeBarcode,
  numberToWords,
  renderBarcodeSvg,
} from "./business";
import { generateBusinessDocumentPdf } from "./business-pdf";

describe("Business Finance & Marketing Calculators", () => {
  it("computes break-even, revenue, commission, and salary accurately", () => {
    const be = calculateBreakEven(10000, 20, 70, 5000);
    expect(be.contributionMargin).toBe(50);
    expect(be.breakEvenUnits).toBe(200);
    expect(be.breakEvenRevenue).toBe(14000);
    expect(be.targetUnits).toBe(300);
    expect(() => calculateBreakEven(1000, 50, 50)).toThrow();

    const rev = calculateRevenue(100, 10, 10, 5);
    expect(rev.gross).toBe(1000);
    expect(rev.net).toBeCloseTo(855, 2);

    const comm = calculateCommission(100000, 5, 3000, 80000, 2000);
    expect(comm.commission).toBe(5000);
    expect(comm.bonus).toBe(2000);
    expect(comm.totalPay).toBe(10000);

    const sal = convertSalary(50, "hourly", 40, 52);
    expect(sal.annual).toBe(104000);
    expect(sal.weekly).toBe(2000);
    expect(convertSalary(104000, "annual", 40, 52).hourly).toBe(50);
  });

  it("computes ROI, ROAS, conversion rate, CTR, CPM, CPC, freelance rate, simple interest, and VAT", () => {
    const roi = calculateRoi(1000, 1440, 2);
    expect(roi.roiPercent).toBeCloseTo(44, 2);
    expect(roi.annualizedRoi).toBeCloseTo(20, 1);
    expect(() => calculateRoi(0, 1000)).toThrow();

    const roas = calculateRoas(500, 2000, 50);
    expect(roas.roasRatio).toBe(4);
    expect(roas.breakEvenRoas).toBe(2);
    expect(roas.netProfit).toBe(500);

    expect(calculateConversionRate(1000, 25, 80).rate).toBe(2.5);
    expect(calculateCtr(10000, 250).ctrPercent).toBe(2.5);
    expect(calculateCpm(400, 100000).cpm).toBe(4);
    expect(calculateCpc(300, 150, 10)).toEqual({ cpc: 2, cpa: 30 });

    const fr = calculateFreelanceRate({
      targetAnnualIncome: 80000,
      annualExpenses: 10000,
      taxRatePercent: 25,
      billableHoursPerWeek: 30,
      workingWeeksPerYear: 40,
    });
    expect(fr.grossRevenueNeeded).toBe(120000);
    expect(fr.hourlyRate).toBe(100);

    expect(calculateSimpleInterest(10000, 5, 3)).toEqual({
      interest: 1500,
      totalAmount: 11500,
      monthlyInterest: 1500 / 36,
    });

    const addVat = calculateVat(100, 20, "add");
    expect(addVat).toEqual({ net: 100, vat: 20, gross: 120 });
    const extVat = calculateVat(120, 20, "extract");
    expect(extVat.net).toBeCloseTo(100, 5);
    expect(extVat.vat).toBeCloseTo(20, 5);
  });
});

describe("Amount-in-Words, UTM Builder, vCard 3.0 & Barcodes", () => {
  it("converts numbers and currency amounts to exact cheque wording", () => {
    expect(numberToWords(0)).toBe("Zero");
    expect(numberToWords(1234)).toBe("One Thousand Two Hundred Thirty-Four");
    expect(numberToWords(42.5)).toBe("Forty-Two Point Five");

    const amt = amountInWords(1234.56, "USD");
    expect(amt.fullWords).toBe("One Thousand Two Hundred Thirty-Four Dollars and Fifty-Six Cents");
    expect(amt.chequeFormat).toBe("One Thousand Two Hundred Thirty-Four Dollars and 56/100 Only");
    expect(() => amountInWords(-5, "USD")).toThrow();
  });

  it("builds valid UTM URLs and vCard 3.0 payloads", () => {
    const url = buildUtmUrl({
      baseUrl: "example.com/shop?ref=home",
      source: "newsletter",
      medium: "email",
      campaign: "q1",
    });
    expect(url).toBe("https://example.com/shop?ref=home&utm_source=newsletter&utm_medium=email&utm_campaign=q1");
    expect(() => buildUtmUrl({ baseUrl: "" })).toThrow();

    const vcard = buildVCardPayload({
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
      phone: "+15550100",
    });
    expect(vcard).toContain("BEGIN:VCARD");
    expect(vcard).toContain("FN:Ada Lovelace");
    expect(vcard).toContain("EMAIL;TYPE=INTERNET:ada@example.com");
    expect(vcard).toContain("END:VCARD");
    expect(() => buildVCardPayload({ firstName: "", lastName: "" })).toThrow();
  });

  it("encodes valid Code 128B, EAN-13, and UPC-A barcodes with check digits and SVG output", () => {
    const c128 = encodeBarcode("ALLKIT-2026", "CODE128");
    expect(c128.modules.length).toBeGreaterThan(80);
    expect(renderBarcodeSvg(c128)).toContain("<svg");

    // Known valid EAN-13: 4006381333931 (check digit 1)
    expect(computeEanCheckDigit("400638133393")).toBe(1);
    const ean = encodeBarcode("400638133393", "EAN13");
    expect(ean.value).toBe("4006381333931");
    expect(ean.modules).toHaveLength(95);
    expect(() => encodeBarcode("4006381333939", "EAN13")).toThrow();

    // Known valid UPC-A: 036000291452 (check digit 2)
    const upc = encodeBarcode("03600029145", "UPCA");
    expect(upc.value).toBe("036000291452");
    expect(upc.modules).toHaveLength(95);
    expect(() => encodeBarcode("12345", "UPCA")).toThrow();
  });
});

describe("Business Document Math & Vector PDF Generation", () => {
  it("computes document totals and generates real vector PDFs via pdf-lib", async () => {
    const items = [
      { id: "1", description: "Design Sprint", quantity: 2, unitPrice: 500 },
      { id: "2", description: "Audit", quantity: 1, unitPrice: 200 },
    ];
    const totals = calculateDocumentTotals(items, { discountPercent: 10, taxPercent: 10, shipping: 25 });
    expect(totals.subtotal).toBe(1200);
    expect(totals.discountAmount).toBe(120);
    expect(totals.taxAmount).toBe(108);
    expect(totals.grandTotal).toBe(1213);

    const pdfBytes = await generateBusinessDocumentPdf({
      docType: "invoice",
      title: "Invoice",
      docNumber: "INV-2026-001",
      issueDate: "2026-03-10",
      dueDate: "2026-03-24",
      currencySymbol: "$",
      fromName: "Northstar Studio",
      fromDetails: "San Francisco, CA",
      toName: "Acme Corp",
      toDetails: "Austin, TX",
      items,
      discountPercent: 10,
      taxPercent: 10,
      shipping: 25,
      notes: "Net 14 days",
    });

    expect(pdfBytes.byteLength).toBeGreaterThan(1000);
    expect(String.fromCharCode(...pdfBytes.slice(0, 5))).toBe("%PDF-");
  });
});
