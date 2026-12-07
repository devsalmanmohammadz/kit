import { PDFDocument } from "pdf-lib";
import type { PDFDocumentProxy } from "pdfjs-dist";

let workerConfigured = false;

async function getPdfJs() {
  const pdfjs = await import("pdfjs-dist");
  if (!workerConfigured && typeof window !== "undefined") {
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    workerConfigured = true;
  }
  return pdfjs;
}

/**
 * Loads a PDF into PDF.js locally using the self-hosted worker in /public/pdf.worker.min.mjs.
 */
export async function loadPdfJsDocument(
  bytes: Uint8Array,
  password?: string,
): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfJs();
  // Copy buffer because PDF.js transfers the ArrayBuffer to the Web Worker.
  const dataCopy = new Uint8Array(bytes.byteLength);
  dataCopy.set(bytes);
  const task = pdfjs.getDocument({
    data: dataCopy,
    password,
    useSystemFonts: true,
  });
  return task.promise;
}

export function destroyPdfJsDocument(doc: PDFDocumentProxy | null | undefined): void {
  if (!doc) return;
  const maybeDestroyable = doc as unknown as { destroy?: () => Promise<void> | void; cleanup?: () => Promise<void> | void };
  if (typeof maybeDestroyable.destroy === "function") {
    void maybeDestroyable.destroy();
  } else if (typeof maybeDestroyable.cleanup === "function") {
    void maybeDestroyable.cleanup();
  }
}

export interface RenderedPageMetrics {
  width: number;
  height: number;
  pageWidthPt: number;
  pageHeightPt: number;
}

/**
 * Renders a 1-based page from a PDFDocumentProxy onto a target HTMLCanvasElement.
 */
export async function renderPdfPageToCanvas(
  doc: PDFDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1.5,
): Promise<RenderedPageMetrics> {
  const page = await doc.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale });
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not acquire 2D canvas context.");
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: ctx,
    canvas,
    viewport,
  }).promise;

  return {
    width: canvas.width,
    height: canvas.height,
    pageWidthPt: Math.round(baseViewport.width * 10) / 10,
    pageHeightPt: Math.round(baseViewport.height * 10) / 10,
  };
}

export async function renderPdfPageToBlob(
  doc: PDFDocumentProxy,
  pageNumber: number,
  format: "png" | "jpeg" | "webp",
  scale = 2,
  quality = 0.92,
): Promise<{ blob: Blob; width: number; height: number }> {
  const canvas = document.createElement("canvas");
  const metrics = await renderPdfPageToCanvas(doc, pageNumber, canvas, scale);
  const mime =
    format === "png" ? "image/png" : format === "webp" ? "image/webp" : "image/jpeg";
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error(`Canvas failed to export ${format.toUpperCase()}.`))),
      mime,
      format === "png" ? undefined : quality,
    );
  });
  return { blob, width: metrics.width, height: metrics.height };
}

export interface ExtractedTextPage {
  pageNumber: number;
  text: string;
  wordCount: number;
  charCount: number;
}

/**
 * Extracts readable text line-by-line from every page of a PDF using PDF.js text items.
 */
export async function extractPdfTextPages(doc: PDFDocumentProxy): Promise<ExtractedTextPage[]> {
  const results: ExtractedTextPage[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const lines: string[] = [];
    let currentLine = "";
    let lastY: number | null = null;

    for (const rawItem of content.items) {
      if (!("str" in rawItem)) continue;
      const item = rawItem as { str: string; transform?: number[]; hasEOL?: boolean };
      const y: number | null = Array.isArray(item.transform) ? Math.round(item.transform[5]) : lastY;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = item.str;
      } else {
        currentLine += currentLine && item.str && !currentLine.endsWith(" ") && !item.str.startsWith(" ")
          ? ` ${item.str}`
          : item.str;
      }
      if (item.hasEOL) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = "";
      }
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    const text = lines.join("\n");
    const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
    results.push({
      pageNumber: p,
      text,
      wordCount,
      charCount: text.length,
    });
  }
  return results;
}

export interface PdfWordStats {
  totalPages: number;
  totalWords: number;
  totalChars: number;
  totalCharsNoSpaces: number;
  totalLines: number;
  readingTimeMinutes: number;
  perPage: ExtractedTextPage[];
}

export function countPdfWords(pages: ExtractedTextPage[]): PdfWordStats {
  const fullText = pages.map((p) => p.text).join("\n");
  const totalWords = pages.reduce((acc, p) => acc + p.wordCount, 0);
  const totalChars = fullText.length;
  const totalCharsNoSpaces = fullText.replace(/\s+/g, "").length;
  const totalLines = fullText ? fullText.split("\n").filter((l) => l.trim()).length : 0;
  const readingTimeMinutes = Math.max(1, Math.ceil(totalWords / 225));
  return {
    totalPages: pages.length,
    totalWords,
    totalChars,
    totalCharsNoSpaces,
    totalLines,
    readingTimeMinutes,
    perPage: pages,
  };
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Converts extracted PDF text pages into a clean, self-contained semantic HTML5 document.
 */
export function convertPdfTextToHtml(pages: ExtractedTextPage[], title = "Converted PDF"): string {
  const sections = pages
    .map((page) => {
      const paragraphs = page.text
        .split("\n")
        .filter((line) => line.trim().length > 0)
        .map((line) => `    <p>${escapeHtmlText(line)}</p>`)
        .join("\n");
      return `  <section class="pdf-page" data-page="${page.pageNumber}">\n    <h2>Page ${page.pageNumber}</h2>\n${paragraphs || "    <p><em>(No selectable text on this page)</em></p>"}\n  </section>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtmlText(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 820px; margin: 2rem auto; padding: 0 1.25rem; line-height: 1.65; color: #111827; background: #ffffff; }
    .pdf-page { margin-bottom: 2.5rem; padding-bottom: 1.5rem; border-bottom: 1px solid #e5e7eb; }
    h2 { font-size: 0.875rem; text-transform: uppercase; letter-spacing: 0.08em; color: #6b7280; margin-bottom: 0.75rem; }
    p { margin: 0.5rem 0; }
  </style>
</head>
<body>
${sections}
</body>
</html>`;
}

export interface CanvasDiffResult {
  diffPixels: number;
  totalPixels: number;
  diffPercent: number;
  similarityPercent: number;
}

/**
 * Compares two rendered PDF page canvases pixel-by-pixel and paints differences onto diffCanvas.
 */
export function computeCanvasPixelDiff(
  canvasA: HTMLCanvasElement,
  canvasB: HTMLCanvasElement,
  diffCanvas: HTMLCanvasElement,
  threshold = 24,
): CanvasDiffResult {
  const width = Math.max(canvasA.width, canvasB.width);
  const height = Math.max(canvasA.height, canvasB.height);
  diffCanvas.width = width;
  diffCanvas.height = height;

  const ctxA = canvasA.getContext("2d");
  const ctxB = canvasB.getContext("2d");
  const ctxD = diffCanvas.getContext("2d");
  if (!ctxA || !ctxB || !ctxD) {
    throw new Error("2D canvas context unavailable for diffing.");
  }

  const normA = document.createElement("canvas");
  normA.width = width;
  normA.height = height;
  const nCtxA = normA.getContext("2d")!;
  nCtxA.fillStyle = "#ffffff";
  nCtxA.fillRect(0, 0, width, height);
  nCtxA.drawImage(canvasA, 0, 0);

  const normB = document.createElement("canvas");
  normB.width = width;
  normB.height = height;
  const nCtxB = normB.getContext("2d")!;
  nCtxB.fillStyle = "#ffffff";
  nCtxB.fillRect(0, 0, width, height);
  nCtxB.drawImage(canvasB, 0, 0);

  const imgA = nCtxA.getImageData(0, 0, width, height).data;
  const imgB = nCtxB.getImageData(0, 0, width, height).data;
  const out = ctxD.createImageData(width, height);

  let diffPixels = 0;
  const totalPixels = width * height;

  for (let i = 0; i < imgA.length; i += 4) {
    const dr = Math.abs(imgA[i] - imgB[i]);
    const dg = Math.abs(imgA[i + 1] - imgB[i + 1]);
    const db = Math.abs(imgA[i + 2] - imgB[i + 2]);
    if (dr + dg + db > threshold) {
      diffPixels++;
      out.data[i] = 225;
      out.data[i + 1] = 29;
      out.data[i + 2] = 72;
      out.data[i + 3] = 255;
    } else {
      // Softened grayscale base so red diffs stand out sharply
      const gray = Math.round((imgA[i] * 0.3 + imgA[i + 1] * 0.59 + imgA[i + 2] * 0.11) * 0.35 + 166);
      out.data[i] = gray;
      out.data[i + 1] = gray;
      out.data[i + 2] = gray;
      out.data[i + 3] = 255;
    }
  }

  ctxD.putImageData(out, 0, 0);
  const diffPercent = totalPixels > 0 ? Math.round((diffPixels / totalPixels) * 10000) / 100 : 0;
  return {
    diffPixels,
    totalPixels,
    diffPercent,
    similarityPercent: Math.round((100 - diffPercent) * 100) / 100,
  };
}

export interface BlankPageAnalysis {
  blankPages: number[];
  pageStats: Array<{ pageNumber: number; inkPercent: number; isBlank: boolean }>;
}

/**
 * Rasterizes each page at low resolution to measure ink coverage and detect blank pages.
 */
export async function detectBlankPagesInPdf(
  doc: PDFDocumentProxy,
  thresholdPercent = 0.25,
): Promise<BlankPageAnalysis> {
  const canvas = document.createElement("canvas");
  const blankPages: number[] = [];
  const pageStats: BlankPageAnalysis["pageStats"] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    await renderPdfPageToCanvas(doc, p, canvas, 0.35);
    const ctx = canvas.getContext("2d")!;
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const total = canvas.width * canvas.height;
    let nonWhite = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) {
        nonWhite++;
      }
    }
    const inkPercent = total > 0 ? Math.round((nonWhite / total) * 10000) / 100 : 0;
    const isBlank = inkPercent <= thresholdPercent;
    if (isBlank) blankPages.push(p);
    pageStats.push({ pageNumber: p, inkPercent, isBlank });
  }

  return { blankPages, pageStats };
}

export interface DetectedCropMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Inspects rendered page ink bounds to suggest uniform whitespace crop margins (in PDF points).
 */
export async function detectAutoCropMargins(
  doc: PDFDocumentProxy,
  paddingPt = 12,
): Promise<DetectedCropMargins> {
  const canvas = document.createElement("canvas");
  const scale = 0.5;
  let minTop = Infinity;
  let minRight = Infinity;
  let minBottom = Infinity;
  let minLeft = Infinity;

  const samplePages = Math.min(doc.numPages, 6);
  for (let p = 1; p <= samplePages; p++) {
    const metrics = await renderPdfPageToCanvas(doc, p, canvas, scale);
    const ctx = canvas.getContext("2d")!;
    const { width, height } = canvas;
    const data = ctx.getImageData(0, 0, width, height).data;

    let top = height;
    let bottom = 0;
    let left = width;
    let right = 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        if (data[idx] < 244 || data[idx + 1] < 244 || data[idx + 2] < 244) {
          if (y < top) top = y;
          if (y > bottom) bottom = y;
          if (x < left) left = x;
          if (x > right) right = x;
        }
      }
    }

    if (top <= bottom && left <= right) {
      const ptPerPxX = metrics.pageWidthPt / width;
      const ptPerPxY = metrics.pageHeightPt / height;
      minTop = Math.min(minTop, Math.max(0, top * ptPerPxY - paddingPt));
      minBottom = Math.min(minBottom, Math.max(0, (height - 1 - bottom) * ptPerPxY - paddingPt));
      minLeft = Math.min(minLeft, Math.max(0, left * ptPerPxX - paddingPt));
      minRight = Math.min(minRight, Math.max(0, (width - 1 - right) * ptPerPxX - paddingPt));
    }
  }

  if (!Number.isFinite(minTop)) {
    return { top: 18, right: 18, bottom: 18, left: 18 };
  }
  return {
    top: Math.round(minTop),
    right: Math.round(minRight),
    bottom: Math.round(minBottom),
    left: Math.round(minLeft),
  };
}

export interface RedactionBox {
  pageNumber: number; // 1-based
  xRatio: number; // 0..1 from left
  yRatio: number; // 0..1 from top
  widthRatio: number; // 0..1
  heightRatio: number; // 0..1
  color?: string;
}

/**
 * Permanently removes underlying text and graphics on redacted pages by
 * rasterizing redacted pages onto a canvas, painting solid redaction bars,
 * and re-embedding them as high-quality JPEG images inside a clean PDF.
 * Non-redacted pages are copied verbatim unless rasterizeAllPages is true.
 */
export async function buildDestructivelyRedactedPdf(
  pdfBytes: Uint8Array,
  redactions: RedactionBox[],
  options: { scale?: number; rasterizeAllPages?: boolean } = {},
): Promise<Uint8Array> {
  const scale = options.scale ?? 1.8;
  const pdfJsDoc = await loadPdfJsDocument(pdfBytes);
  const srcDoc = await PDFDocument.load(pdfBytes);
  const outDoc = await PDFDocument.create();
  outDoc.setCreator("ALLKIT Destructive PDF Redactor");

  const redactedPageSet = new Set(redactions.map((r) => r.pageNumber));
  const canvas = document.createElement("canvas");

  try {
    for (let p = 1; p <= pdfJsDoc.numPages; p++) {
      const shouldRasterize = options.rasterizeAllPages || redactedPageSet.has(p);
      if (!shouldRasterize) {
        const [copied] = await outDoc.copyPages(srcDoc, [p - 1]);
        outDoc.addPage(copied);
        continue;
      }

      const metrics = await renderPdfPageToCanvas(pdfJsDoc, p, canvas, scale);
      const ctx = canvas.getContext("2d")!;
      const pageRedactions = redactions.filter((r) => r.pageNumber === p);

      for (const box of pageRedactions) {
        ctx.fillStyle = box.color ?? "#000000";
        ctx.fillRect(
          Math.round(box.xRatio * canvas.width),
          Math.round(box.yRatio * canvas.height),
          Math.max(2, Math.round(box.widthRatio * canvas.width)),
          Math.max(2, Math.round(box.heightRatio * canvas.height)),
        );
      }

      // High-quality JPEG embedding via pdf-lib is ~100x faster than pure-JS PNG encoding
      // while remaining 100% destructive to underlying text/vectors.
      const jpgBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Failed to rasterize redacted page."))),
          "image/jpeg",
          0.94,
        );
      });
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([metrics.pageWidthPt, metrics.pageHeightPt]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: metrics.pageWidthPt,
        height: metrics.pageHeightPt,
      });
    }
  } finally {
    destroyPdfJsDocument(pdfJsDoc);
  }

  return outDoc.save();
}

/**
 * Compresses a PDF by rasterizing pages at controlled DPI and JPEG quality.
 */
export async function compressPdfViaRaster(
  pdfBytes: Uint8Array,
  options: { scale?: number; quality?: number } = {},
): Promise<{ bytes: Uint8Array; originalBytes: number; outputBytes: number }> {
  const scale = options.scale ?? 1.15;
  const quality = options.quality ?? 0.68;
  const pdfJsDoc = await loadPdfJsDocument(pdfBytes);
  const outDoc = await PDFDocument.create();
  const canvas = document.createElement("canvas");

  try {
    for (let p = 1; p <= pdfJsDoc.numPages; p++) {
      const metrics = await renderPdfPageToCanvas(pdfJsDoc, p, canvas, scale);
      const jpgBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Failed to encode compressed page."))),
          "image/jpeg",
          quality,
        );
      });
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([metrics.pageWidthPt, metrics.pageHeightPt]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: metrics.pageWidthPt,
        height: metrics.pageHeightPt,
      });
    }
  } finally {
    destroyPdfJsDocument(pdfJsDoc);
  }

  const bytes = await outDoc.save();
  return {
    bytes,
    originalBytes: pdfBytes.byteLength,
    outputBytes: bytes.byteLength,
  };
}
