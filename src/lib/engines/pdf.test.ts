import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { createSamplePdf } from "./pdf-sample";
import {
  extractPdfAttachments,
  extractPdfImages,
  inspectPdfStructure,
} from "./pdf-inspect";
import {
  addBatesNumbersToPdf,
  addMarginsToPdf,
  applyVectorOverlaysToPdf,
  compressPdfStructural,
  createBookletPdf,
  createNUpPdf,
  cropPdfPages,
  extractOddEvenPages,
  flattenPdfForm,
  inspectPdfFormFields,
  interleaveTwoPdfs,
  parsePageRangeSpec,
  removePagesByRange,
  resizePdfPages,
  stampDateOnPdf,
} from "./pdf-transform";
import {
  createSampleDocx,
  createSamplePptx,
  docxToPdf,
  htmlToPdf,
  markdownToPdf,
  pptxToPdf,
  sanitizeHtmlForPreview,
  textToPdf,
} from "./pdf-create";
import {
  compileLatexToPdf,
  parseLatexDocument,
  SAMPLE_LATEX_DOCUMENT,
} from "./pdf-latex";
import {
  changePdfPassword,
  inspectPdfEncryption,
  protectPdfWithPassword,
  restrictPdfPermissions,
  unlockPdfWithPassword,
} from "./pdf-security";

describe("PDF Inspection & Extraction Engine", () => {
  it("inspects structure, fonts, metadata, forms, embedded images, and attachments", async () => {
    const sample = await createSamplePdf("primary");
    const report = await inspectPdfStructure(sample);

    expect(report.pageCount).toBe(3);
    expect(report.pdfVersion).toMatch(/^\d+\.\d+$/);
    expect(report.isEncrypted).toBe(false);
    expect(report.metadata.title).toContain("ALLKIT Sample Quarterly Report");
    expect(report.fonts.length).toBeGreaterThanOrEqual(2);
    expect(report.imageCount).toBeGreaterThanOrEqual(1);
    expect(report.attachmentCount).toBe(1);
    expect(report.attachmentNames).toContain("summary-notes.txt");
    expect(report.formFieldCount).toBe(2);

    const attachments = await extractPdfAttachments(sample);
    expect(attachments).toHaveLength(1);
    expect(attachments[0].name).toBe("summary-notes.txt");
    expect(new TextDecoder().decode(attachments[0].bytes)).toContain("ALLKIT Sample Attachment");

    const images = await extractPdfImages(sample);
    expect(images.length).toBeGreaterThanOrEqual(1);
    expect(images[0].width).toBe(2);
    expect(images[0].height).toBe(2);
    // Verify PNG magic signature
    expect(Array.from(images[0].bytes.slice(0, 4))).toEqual([137, 80, 78, 71]);
  });
});

describe("PDF Transform, Imposition & Forms Engine", () => {
  it("parses page range specifications cleanly", () => {
    expect(parsePageRangeSpec("1, 3-5", 6)).toEqual([0, 2, 3, 4]);
    expect(parsePageRangeSpec("", 3)).toEqual([0, 1, 2]);
    expect(() => parsePageRangeSpec("abc", 3)).toThrow();
  });

  it("removes pages, extracts odd/even, stamps date & Bates numbers, and flattens AcroForms", async () => {
    const sample = await createSamplePdf("primary");

    const removed = await removePagesByRange(sample, "2");
    expect(removed.removedCount).toBe(1);
    expect(removed.remainingCount).toBe(2);

    const odd = await extractOddEvenPages(sample, "odd");
    expect(odd.pageCount).toBe(2);
    const even = await extractOddEvenPages(sample, "even");
    expect(even.pageCount).toBe(1);

    const dated = await stampDateOnPdf(sample, { dateText: "2026-12-06", prefix: "Reviewed:" });
    expect((await PDFDocument.load(dated)).getPageCount()).toBe(3);

    const bates = await addBatesNumbersToPdf(sample, { prefix: "EX-", startNumber: 10, digits: 4 });
    expect(bates.firstCode).toBe("EX-0010");
    expect(bates.lastCode).toBe("EX-0012");
    expect(bates.stampedPages).toBe(3);

    const fieldsBefore = await inspectPdfFormFields(sample);
    expect(fieldsBefore.length).toBe(2);
    const flattened = await flattenPdfForm(sample, { reviewer_name: "Casey Rivera" });
    expect(flattened.flattenedFieldCount).toBe(2);
    const fieldsAfter = await inspectPdfFormFields(flattened.bytes);
    expect(fieldsAfter).toHaveLength(0);
  });

  it("handles N-up, booklet, crop, resize, margins, interleave, structural compress, and vector overlays", async () => {
    const sampleA = await createSamplePdf("primary");
    const sampleB = await createSamplePdf("revised");

    const nup = await createNUpPdf(sampleA, { pagesPerSheet: 2, paper: "A4" });
    expect(nup.sheetCount).toBe(2);

    const booklet = await createBookletPdf(sampleA, { paper: "Letter" });
    expect(booklet.paddedPages).toBe(4);
    expect(booklet.sheetCount).toBe(2);

    const cropped = await cropPdfPages(sampleA, { top: 20, right: 20, bottom: 20, left: 20 });
    const cropSize = (await PDFDocument.load(cropped)).getPage(0).getSize();
    expect(Math.round(cropSize.width)).toBe(572);
    expect(Math.round(cropSize.height)).toBe(752);

    const resized = await resizePdfPages(sampleA, { paper: "A4", orientation: "portrait" });
    const a4Size = (await PDFDocument.load(resized)).getPage(0).getSize();
    expect(Math.round(a4Size.width)).toBe(595);

    const margined = await addMarginsToPdf(sampleA, { top: 25, right: 25, bottom: 25, left: 25 });
    const mSize = (await PDFDocument.load(margined)).getPage(0).getSize();
    expect(Math.round(mSize.width)).toBe(662);

    const interleaved = await interleaveTwoPdfs(sampleA, sampleB, true);
    expect(interleaved.totalPages).toBe(6);

    const compressed = await compressPdfStructural(sampleA, true);
    expect(compressed.compressedSize).toBeGreaterThan(500);

    const overlaid = await applyVectorOverlaysToPdf(sampleA, [
      { id: "t1", kind: "text", page: 1, xNorm: 0.2, yNorm: 0.2, text: "Approved", fontSize: 14, colorHex: "#111827" },
      { id: "h1", kind: "highlight", page: 1, xNorm: 0.1, yNorm: 0.3, wNorm: 0.4, hNorm: 0.05, colorHex: "#fde047", opacity: 0.4 },
    ]);
    expect((await PDFDocument.load(overlaid)).getPageCount()).toBe(3);
  });
});

describe("PDF Creators (Text, Markdown, HTML, DOCX, PPTX, LaTeX)", () => {
  it("converts Text, Markdown, and HTML to valid PDFs and sanitizes unsafe HTML", async () => {
    const txtPdf = await textToPdf("Hello ALLKIT\nSecond line of content.", { title: "Notes" });
    expect((await PDFDocument.load(txtPdf)).getPageCount()).toBe(1);

    const mdPdf = await markdownToPdf("# Title\n\n- Item A\n- Item B\n\n> Quote\n\n```\ncode()\n```");
    expect((await PDFDocument.load(mdPdf)).getPageCount()).toBe(1);

    const dirtyHtml = `<h1>Safe</h1><script>alert(1)</script><p onclick="evil()">Body</p><a href="javascript:void(0)">Link</a>`;
    const clean = sanitizeHtmlForPreview(dirtyHtml);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");

    const htmlPdf = await htmlToPdf(dirtyHtml);
    expect((await PDFDocument.load(htmlPdf)).getPageCount()).toBe(1);
  });

  it("converts DOCX, PPTX, and LaTeX documents locally into valid PDFs", async () => {
    const sampleDocx = await createSampleDocx();
    const docxRes = await docxToPdf(sampleDocx);
    expect(docxRes.paragraphCount).toBeGreaterThanOrEqual(5);
    expect((await PDFDocument.load(docxRes.bytes)).getPageCount()).toBeGreaterThanOrEqual(1);

    const samplePptx = await createSamplePptx();
    const pptxRes = await pptxToPdf(samplePptx);
    expect(pptxRes.slideCount).toBe(3);
    expect((await PDFDocument.load(pptxRes.bytes)).getPageCount()).toBe(3);

    const parsedLatex = parseLatexDocument(SAMPLE_LATEX_DOCUMENT);
    expect(parsedLatex.title).toContain("Local Browser Typesetting");
    expect(parsedLatex.blocks.some((b) => b.type === "equation")).toBe(true);
    const compiled = await compileLatexToPdf(SAMPLE_LATEX_DOCUMENT);
    expect((await PDFDocument.load(compiled.bytes)).getPageCount()).toBeGreaterThanOrEqual(1);
  });
});

describe("PDF ISO 32000-2 AES-256 Cryptography (QPDF WebAssembly)", () => {
  it("performs real AES-256 encrypt, rejects wrong password, unlocks, rotates password, and restricts permissions", async () => {
    const plain = await createSamplePdf("primary");
    const before = await inspectPdfEncryption(plain);
    expect(before.isEncrypted).toBe(false);

    // 1. Encrypt with AES-256
    const encrypted = await protectPdfWithPassword(plain, {
      userPassword: "user-secret-256",
      ownerPassword: "owner-secret-256",
    });

    // pdf-lib MUST reject loading without ignoreEncryption because file is truly encrypted
    await expect(PDFDocument.load(encrypted)).rejects.toThrow();

    // QPDF --show-encryption confirms R=6 AESv3
    const encReport = await inspectPdfEncryption(encrypted, "user-secret-256");
    expect(encReport.isEncrypted).toBe(true);
    expect(encReport.revision).toBe("6");
    expect(encReport.streamMethod).toMatch(/AESv3/i);

    // Wrong password must fail cleanly
    await expect(unlockPdfWithPassword(encrypted, "wrong-password")).rejects.toThrow(/incorrect password/i);

    // 2. Unlock with valid password
    const unlocked = await unlockPdfWithPassword(encrypted, "user-secret-256");
    const unlockedReport = await inspectPdfEncryption(unlocked);
    expect(unlockedReport.isEncrypted).toBe(false);
    expect((await PDFDocument.load(unlocked)).getPageCount()).toBe(3);

    // 3. Change / rotate password
    const rekeyed = await changePdfPassword(encrypted, {
      currentPassword: "user-secret-256",
      newUserPassword: "rotated-password-999",
    });
    await expect(unlockPdfWithPassword(rekeyed, "user-secret-256")).rejects.toThrow(/incorrect password/i);
    const rekeyedUnlocked = await unlockPdfWithPassword(rekeyed, "rotated-password-999");
    expect((await PDFDocument.load(rekeyedUnlocked)).getPageCount()).toBe(3);

    // 4. Restrict permissions (print=none, modify=none, extract=false)
    const restricted = await restrictPdfPermissions(plain, {
      ownerPassword: "lock-owner-pw",
      permissions: {
        print: "none",
        modify: "none",
        extract: false,
        accessibility: true,
      },
    });
    const restrictedReport = await inspectPdfEncryption(restricted, "lock-owner-pw");
    expect(restrictedReport.isEncrypted).toBe(true);
    expect(restrictedReport.permissions.printHigh).toBe(false);
    expect(restrictedReport.permissions.printLow).toBe(false);
    expect(restrictedReport.permissions.extractContent).toBe(false);
    expect(restrictedReport.permissions.modifyOther).toBe(false);
    expect(restrictedReport.permissions.extractAccessibility).toBe(true);
  });
});
