import { PDFDocument, rgb, StandardFonts } from "pdf-lib";

// Minimal valid 2x2 blue/teal PNG (69 bytes) for embedded image inspection & extraction tests
const SAMPLE_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DwH4j+//9PhAYAAAD//wMAn0kH8bK3nAAAAABJRU5ErkJggg==";

function base64ToBytes(b64: string): Uint8Array {
  if (typeof atob === "function") {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, "base64"));
}

export async function createSamplePdf(variant: "primary" | "revised" = "primary"): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(variant === "primary" ? "ALLKIT Sample Quarterly Report" : "ALLKIT Sample Quarterly Report (Rev B)");
  doc.setAuthor("ALLKIT Local Engine");
  doc.setSubject("Browser-local PDF verification sample");
  doc.setCreator("ALLKIT Toolkit");
  doc.setProducer("pdf-lib (MIT)");

  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const courier = await doc.embedFont(StandardFonts.Courier);
  const pngImage = await doc.embedPng(base64ToBytes(SAMPLE_PNG_BASE64));

  const p1 = doc.addPage([612, 792]);
  p1.drawRectangle({ x: 48, y: 706, width: 516, height: 42, color: rgb(0.09, 0.13, 0.24) });
  p1.drawText(variant === "primary" ? "ALLKIT QUARTERLY BRIEF — Q3" : "ALLKIT QUARTERLY BRIEF — Q4 REVISED", {
    x: 64,
    y: 721,
    size: 16,
    font: bold,
    color: rgb(1, 1, 1),
  });

  p1.drawText("1. Executive Overview", { x: 48, y: 668, size: 13, font: bold, color: rgb(0.1, 0.1, 0.12) });
  const lines1 =
    variant === "primary"
      ? [
          "All document workflows in ALLKIT execute locally inside the browser without external uploads.",
          "This multi-page sample contains selectable text, embedded images, metadata, and form fields.",
          "Total revenue grew 18.4% year-over-year across core browser productivity segments.",
        ]
      : [
          "All document workflows in ALLKIT execute locally inside the browser without external uploads.",
          "This revised edition updates quarterly revenue metrics and adds compliance review notes.",
          "Total revenue grew 24.9% year-over-year across core browser productivity segments.",
        ];
  lines1.forEach((line, idx) => {
    p1.drawText(line, { x: 48, y: 642 - idx * 20, size: 11, font: helvetica, color: rgb(0.22, 0.24, 0.28) });
  });

  p1.drawText("Embedded Graphic Preview:", { x: 48, y: 562, size: 11, font: bold, color: rgb(0.15, 0.15, 0.18) });
  p1.drawImage(pngImage, { x: 48, y: 472, width: 120, height: 80 });
  p1.drawRectangle({ x: 48, y: 472, width: 120, height: 80, borderColor: rgb(0.75, 0.78, 0.84), borderWidth: 1 });

  p1.drawText("Interactive Form Fields (for Flatten Form testing):", { x: 48, y: 432, size: 11, font: bold, color: rgb(0.15, 0.15, 0.18) });
  const form = doc.getForm();
  p1.drawText("Reviewer Name:", { x: 48, y: 404, size: 10, font: helvetica, color: rgb(0.25, 0.25, 0.3) });
  const reviewerField = form.createTextField("reviewer_name");
  reviewerField.setText(variant === "primary" ? "Alex Morgan" : "Jordan Lee");
  reviewerField.addToPage(p1, { x: 148, y: 396, width: 220, height: 22 });

  p1.drawText("Approved:", { x: 48, y: 368, size: 10, font: helvetica, color: rgb(0.25, 0.25, 0.3) });
  const approvedBox = form.createCheckBox("approved_flag");
  approvedBox.check();
  approvedBox.addToPage(p1, { x: 148, y: 364, width: 16, height: 16 });

  p1.drawText("Page 1 of 3  •  Document ID: AK-2026-001", { x: 48, y: 42, size: 9, font: courier, color: rgb(0.45, 0.45, 0.5) });

  const p2 = doc.addPage([612, 792]);
  p2.drawText("2. Operational Metrics & Privacy Audit", { x: 48, y: 724, size: 14, font: bold, color: rgb(0.1, 0.1, 0.12) });
  const rows = [
    ["Metric", "Baseline", variant === "primary" ? "Current" : "Revised"],
    ["Local Processing Share", "100%", "100%"],
    ["Average PDF Load Time", "42 ms", variant === "primary" ? "36 ms" : "29 ms"],
    ["Supported Paper Formats", "A4 / Letter", "A3 / A4 / A5 / Letter / Legal"],
    ["External Server Uploads", "0 bytes", "0 bytes"],
  ];
  rows.forEach((row, rIdx) => {
    const y = 682 - rIdx * 28;
    if (rIdx === 0) {
      p2.drawRectangle({ x: 48, y: y - 6, width: 516, height: 24, color: rgb(0.93, 0.95, 0.98) });
    }
    row.forEach((cell, cIdx) => {
      p2.drawText(cell, {
        x: 56 + cIdx * 175,
        y,
        size: 10,
        font: rIdx === 0 ? bold : helvetica,
        color: rgb(0.15, 0.16, 0.2),
      });
    });
  });
  p2.drawText("Notes: Use this second page to test Bates numbering, N-up imposition, redaction, and comparison.", {
    x: 48,
    y: 510,
    size: 10,
    font: helvetica,
    color: rgb(0.3, 0.32, 0.38),
  });
  p2.drawText("Page 2 of 3  •  Document ID: AK-2026-001", { x: 48, y: 42, size: 9, font: courier, color: rgb(0.45, 0.45, 0.5) });

  const p3 = doc.addPage([612, 792]);
  p3.drawText("3. Approval & Signature Block", { x: 48, y: 724, size: 14, font: bold, color: rgb(0.1, 0.1, 0.12) });
  p3.drawText(
    "By signing below, the reviewer confirms this document was inspected and processed locally.",
    { x: 48, y: 690, size: 11, font: helvetica, color: rgb(0.22, 0.24, 0.28) },
  );
  p3.drawLine({ start: { x: 48, y: 580 }, end: { x: 290, y: 580 }, thickness: 1, color: rgb(0.3, 0.3, 0.35) });
  p3.drawText("Authorized Signature", { x: 48, y: 562, size: 9, font: helvetica, color: rgb(0.45, 0.45, 0.5) });
  p3.drawLine({ start: { x: 340, y: 580 }, end: { x: 520, y: 580 }, thickness: 1, color: rgb(0.3, 0.3, 0.35) });
  p3.drawText("Date", { x: 340, y: 562, size: 9, font: helvetica, color: rgb(0.45, 0.45, 0.5) });
  p3.drawText("Page 3 of 3  •  Document ID: AK-2026-001", { x: 48, y: 42, size: 9, font: courier, color: rgb(0.45, 0.45, 0.5) });

  const attachmentBytes = new TextEncoder().encode(
    "ALLKIT Sample Attachment\nGenerated locally in your browser.\nDocument: AK-2026-001\n",
  );
  await doc.attach(attachmentBytes, "summary-notes.txt", {
    mimeType: "text/plain",
    description: "Embedded sample summary notes",
  });

  return new Uint8Array(await doc.save());
}
