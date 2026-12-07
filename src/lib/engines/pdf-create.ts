import JSZip from "jszip";
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";

export type PdfPagePreset = "letter" | "a4";
export type PdfFontFamily = "helvetica" | "times" | "courier";

export interface PdfCreationOptions {
  title?: string;
  pageSize?: PdfPagePreset;
  fontFamily?: PdfFontFamily;
  fontSize?: number;
  margin?: number;
  lineHeight?: number;
}

const PAGE_DIMENSIONS: Record<PdfPagePreset, [number, number]> = {
  letter: [612, 792],
  a4: [595.28, 841.89],
};

/**
 * Replaces characters outside WinAnsi (Windows-1252) so pdf-lib's StandardFonts
 * never throw encoding errors while preserving readable typography.
 */
export function sanitizeWinAnsi(input: string): string {
  return input
    .replace(/\u2018|\u2019/g, "'")
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2013/g, "-")
    .replace(/\u2014/g, "--")
    .replace(/\u2026/g, "...")
    .replace(/\u2022/g, "*")
    .replace(/\u00A0/g, " ")
    .replace(/\u2264/g, "<=")
    .replace(/\u2265/g, ">=")
    .replace(/\u2260/g, "!=")
    .replace(/\u2192/g, "->")
    .replace(/\u2190/g, "<-")
    .replace(/\u221E/g, "inf")
    .replace(/\u03C0/g, "pi")
    .replace(/\u03B1/g, "alpha")
    .replace(/\u03B2/g, "beta")
    .replace(/\u03B3/g, "gamma")
    .replace(/\u03B4/g, "delta")
    .replace(/\u03B8/g, "theta")
    .replace(/\u03BB/g, "lambda")
    .replace(/\u03BC/g, "mu")
    .replace(/\u03C3/g, "sigma")
    .replace(/\u03A3/g, "SUM")
    .replace(/\u2211/g, "SUM")
    .replace(/\u222B/g, "INT")
    .replace(/\u221A/g, "sqrt")
    .replace(/\u00D7/g, "x")
    .replace(/\u00B1/g, "+/-")
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "?");
}

function wrapLine(text: string, font: PDFFont, fontSize: number, maxWidth: number): string[] {
  const safe = sanitizeWinAnsi(text);
  if (!safe.trim()) return [""];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
        current = word;
      } else {
        // Hard-break long unbreakable tokens (URLs, hashes)
        let chunk = "";
        for (const ch of word) {
          if (font.widthOfTextAtSize(chunk + ch, fontSize) > maxWidth && chunk) {
            lines.push(chunk);
            chunk = ch;
          } else {
            chunk += ch;
          }
        }
        current = chunk;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

interface LayoutCursor {
  doc: PDFDocument;
  page: PDFPage;
  width: number;
  height: number;
  margin: number;
  y: number;
  regular: PDFFont;
  bold: PDFFont;
  italic: PDFFont;
  mono: PDFFont;
}

async function createLayoutCursor(options: PdfCreationOptions): Promise<LayoutCursor> {
  const doc = await PDFDocument.create();
  if (options.title) {
    doc.setTitle(sanitizeWinAnsi(options.title));
  }
  doc.setCreator("ALLKIT Local PDF Engine");
  doc.setProducer("ALLKIT Browser Toolkit");

  const family = options.fontFamily ?? "helvetica";
  const regular = await doc.embedFont(
    family === "times"
      ? StandardFonts.TimesRoman
      : family === "courier"
        ? StandardFonts.Courier
        : StandardFonts.Helvetica,
  );
  const bold = await doc.embedFont(
    family === "times"
      ? StandardFonts.TimesRomanBold
      : family === "courier"
        ? StandardFonts.CourierBold
        : StandardFonts.HelveticaBold,
  );
  const italic = await doc.embedFont(
    family === "times"
      ? StandardFonts.TimesRomanItalic
      : family === "courier"
        ? StandardFonts.CourierOblique
        : StandardFonts.HelveticaOblique,
  );
  const mono = await doc.embedFont(StandardFonts.Courier);

  const [width, height] = PAGE_DIMENSIONS[options.pageSize ?? "letter"];
  const margin = options.margin ?? 54;
  const page = doc.addPage([width, height]);
  return {
    doc,
    page,
    width,
    height,
    margin,
    y: height - margin,
    regular,
    bold,
    italic,
    mono,
  };
}

function ensureSpace(cursor: LayoutCursor, neededHeight: number): void {
  if (cursor.y - neededHeight < cursor.margin) {
    cursor.page = cursor.doc.addPage([cursor.width, cursor.height]);
    cursor.y = cursor.height - cursor.margin;
  }
}

function drawWrappedBlock(
  cursor: LayoutCursor,
  text: string,
  opts: {
    font: PDFFont;
    size: number;
    lineHeight?: number;
    indent?: number;
    color?: ReturnType<typeof rgb>;
    prefix?: string;
    gapAfter?: number;
  },
): void {
  const indent = opts.indent ?? 0;
  const lineH = opts.lineHeight ?? opts.size * 1.45;
  const maxWidth = cursor.width - cursor.margin * 2 - indent;
  const lines = wrapLine(text, opts.font, opts.size, maxWidth);
  const color = opts.color ?? rgb(0.11, 0.13, 0.17);

  lines.forEach((line, idx) => {
    ensureSpace(cursor, lineH);
    if (idx === 0 && opts.prefix) {
      cursor.page.drawText(sanitizeWinAnsi(opts.prefix), {
        x: cursor.margin + Math.max(0, indent - 14),
        y: cursor.y - opts.size,
        size: opts.size,
        font: opts.font,
        color,
      });
    }
    cursor.page.drawText(line, {
      x: cursor.margin + indent,
      y: cursor.y - opts.size,
      size: opts.size,
      font: opts.font,
      color,
    });
    cursor.y -= lineH;
  });

  cursor.y -= opts.gapAfter ?? 6;
}

function addPageFooters(cursor: LayoutCursor): void {
  const pages = cursor.doc.getPages();
  pages.forEach((p, idx) => {
    const label = `${idx + 1} / ${pages.length}`;
    const w = cursor.regular.widthOfTextAtSize(label, 9);
    p.drawText(label, {
      x: (cursor.width - w) / 2,
      y: 24,
      size: 9,
      font: cursor.regular,
      color: rgb(0.45, 0.48, 0.55),
    });
  });
}

/**
 * Converts plain text into a clean multi-page PDF.
 */
export async function textToPdf(
  text: string,
  options: PdfCreationOptions = {},
): Promise<Uint8Array> {
  const cursor = await createLayoutCursor(options);
  const fontSize = options.fontSize ?? 11;
  const lineHeight = fontSize * (options.lineHeight ?? 1.45);

  if (options.title?.trim()) {
    drawWrappedBlock(cursor, options.title.trim(), {
      font: cursor.bold,
      size: Math.min(24, fontSize + 7),
      gapAfter: 14,
      color: rgb(0.06, 0.09, 0.16),
    });
  }

  const rawLines = text.replace(/\r\n/g, "\n").split("\n");
  for (const rawLine of rawLines) {
    if (!rawLine.trim()) {
      cursor.y -= lineHeight * 0.7;
      ensureSpace(cursor, lineHeight);
      continue;
    }
    drawWrappedBlock(cursor, rawLine, {
      font: cursor.regular,
      size: fontSize,
      lineHeight,
      gapAfter: 2,
    });
  }

  addPageFooters(cursor);
  return cursor.doc.save();
}

function stripInlineMarkdown(line: string): string {
  return line
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, "[$1]")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/_(.+?)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

/**
 * Converts Markdown into a formatted multi-page PDF supporting headings,
 * bullet/numbered lists, blockquotes, horizontal rules, and fenced code blocks.
 */
export async function markdownToPdf(
  markdown: string,
  options: PdfCreationOptions = {},
): Promise<Uint8Array> {
  const cursor = await createLayoutCursor(options);
  const baseSize = options.fontSize ?? 11;
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");

  let inCodeFence = false;
  let codeLines: string[] = [];

  const flushCode = () => {
    if (codeLines.length === 0) return;
    const lineH = 13;
    const padding = 10;
    const blockHeight = Math.min(cursor.height - cursor.margin * 2, codeLines.length * lineH + padding * 2);
    ensureSpace(cursor, Math.min(blockHeight, lineH * 3 + padding * 2));

    cursor.y -= 4;
    for (const cLine of codeLines) {
      ensureSpace(cursor, lineH + 4);
      cursor.page.drawRectangle({
        x: cursor.margin,
        y: cursor.y - lineH - 2,
        width: cursor.width - cursor.margin * 2,
        height: lineH + 2,
        color: rgb(0.95, 0.96, 0.98),
      });
      const safe = sanitizeWinAnsi(cLine).slice(0, 96);
      cursor.page.drawText(safe, {
        x: cursor.margin + 10,
        y: cursor.y - 10,
        size: 9.5,
        font: cursor.mono,
        color: rgb(0.15, 0.2, 0.3),
      });
      cursor.y -= lineH;
    }
    cursor.y -= 10;
    codeLines = [];
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("```")) {
      if (inCodeFence) {
        flushCode();
        inCodeFence = false;
      } else {
        inCodeFence = true;
      }
      continue;
    }

    if (inCodeFence) {
      codeLines.push(rawLine);
      continue;
    }

    if (!trimmed) {
      cursor.y -= 7;
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      ensureSpace(cursor, 16);
      cursor.page.drawLine({
        start: { x: cursor.margin, y: cursor.y - 6 },
        end: { x: cursor.width - cursor.margin, y: cursor.y - 6 },
        thickness: 0.75,
        color: rgb(0.8, 0.83, 0.88),
      });
      cursor.y -= 16;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const size = level === 1 ? baseSize + 10 : level === 2 ? baseSize + 6 : level === 3 ? baseSize + 3 : baseSize + 1;
      cursor.y -= level === 1 ? 6 : 4;
      drawWrappedBlock(cursor, stripInlineMarkdown(headingMatch[2]), {
        font: cursor.bold,
        size,
        gapAfter: level === 1 ? 10 : 6,
        color: rgb(0.06, 0.09, 0.16),
      });
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quoteText = stripInlineMarkdown(trimmed.replace(/^>\s?/, ""));
      const startY = cursor.y;
      drawWrappedBlock(cursor, quoteText, {
        font: cursor.italic,
        size: baseSize,
        indent: 18,
        color: rgb(0.28, 0.33, 0.42),
        gapAfter: 8,
      });
      const endY = cursor.y + 6;
      if (startY > endY) {
        cursor.page.drawLine({
          start: { x: cursor.margin + 6, y: startY },
          end: { x: cursor.margin + 6, y: endY },
          thickness: 2,
          color: rgb(0.35, 0.45, 0.65),
        });
      }
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*+]\s+(.+)$/);
    if (bulletMatch) {
      drawWrappedBlock(cursor, stripInlineMarkdown(bulletMatch[1]), {
        font: cursor.regular,
        size: baseSize,
        indent: 18,
        prefix: "•",
        gapAfter: 4,
      });
      continue;
    }

    const numMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
    if (numMatch) {
      drawWrappedBlock(cursor, stripInlineMarkdown(numMatch[2]), {
        font: cursor.regular,
        size: baseSize,
        indent: 22,
        prefix: numMatch[1],
        gapAfter: 4,
      });
      continue;
    }

    drawWrappedBlock(cursor, stripInlineMarkdown(trimmed), {
      font: cursor.regular,
      size: baseSize,
      gapAfter: 7,
    });
  }

  flushCode();
  addPageFooters(cursor);
  return cursor.doc.save();
}

/**
 * Strips executable elements and unsafe URL schemes from HTML for sandboxed preview.
 */
export function sanitizeHtmlForPreview(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<(iframe|object|embed|form|meta|link|base)[\s\S]*?(?:<\/\1>|\/?>)/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '$1="#"');
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

interface HtmlBlock {
  kind: "h1" | "h2" | "h3" | "p" | "li" | "quote" | "code" | "hr";
  text: string;
}

function parseHtmlToBlocks(html: string): HtmlBlock[] {
  const cleaned = sanitizeHtmlForPreview(html)
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<head[\s\S]*?<\/head>/gi, "");

  const blocks: HtmlBlock[] = [];
  const tokenRegex =
    /<(h1|h2|h3|h4|p|li|blockquote|pre|tr|hr)\b[^>]*>([\s\S]*?)<\/\1>|<hr\b[^>]*\/?>/gi;

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(cleaned)) !== null) {
    const tag = (match[1] ?? "hr").toLowerCase();
    if (tag === "hr") {
      blocks.push({ kind: "hr", text: "" });
      continue;
    }
    const inner = match[2] ?? "";
    const text = decodeHtmlEntities(
      inner
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<\/td>\s*<td[^>]*>/gi, "  |  ")
        .replace(/<\/th>\s*<th[^>]*>/gi, "  |  ")
        .replace(/<[^>]+>/g, " ")
        .replace(/[ \t]+/g, " ")
        .trim(),
    );
    if (!text) continue;
    if (tag === "h1") blocks.push({ kind: "h1", text });
    else if (tag === "h2") blocks.push({ kind: "h2", text });
    else if (tag === "h3" || tag === "h4") blocks.push({ kind: "h3", text });
    else if (tag === "li") blocks.push({ kind: "li", text });
    else if (tag === "blockquote") blocks.push({ kind: "quote", text });
    else if (tag === "pre") blocks.push({ kind: "code", text });
    else blocks.push({ kind: "p", text });
  }

  if (blocks.length === 0) {
    const fallback = decodeHtmlEntities(cleaned.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
    if (fallback) blocks.push({ kind: "p", text: fallback });
  }
  return blocks;
}

/**
 * Converts local HTML markup into a structured multi-page PDF without external servers.
 */
export async function htmlToPdf(
  html: string,
  options: PdfCreationOptions = {},
): Promise<Uint8Array> {
  const cursor = await createLayoutCursor(options);
  const baseSize = options.fontSize ?? 11;
  const blocks = parseHtmlToBlocks(html);

  for (const block of blocks) {
    if (block.kind === "hr") {
      ensureSpace(cursor, 16);
      cursor.page.drawLine({
        start: { x: cursor.margin, y: cursor.y - 6 },
        end: { x: cursor.width - cursor.margin, y: cursor.y - 6 },
        thickness: 0.75,
        color: rgb(0.78, 0.82, 0.87),
      });
      cursor.y -= 16;
      continue;
    }
    if (block.kind === "h1") {
      drawWrappedBlock(cursor, block.text, {
        font: cursor.bold,
        size: baseSize + 10,
        gapAfter: 10,
        color: rgb(0.05, 0.08, 0.15),
      });
    } else if (block.kind === "h2") {
      drawWrappedBlock(cursor, block.text, {
        font: cursor.bold,
        size: baseSize + 6,
        gapAfter: 8,
        color: rgb(0.08, 0.12, 0.2),
      });
    } else if (block.kind === "h3") {
      drawWrappedBlock(cursor, block.text, {
        font: cursor.bold,
        size: baseSize + 3,
        gapAfter: 6,
        color: rgb(0.12, 0.16, 0.24),
      });
    } else if (block.kind === "li") {
      drawWrappedBlock(cursor, block.text, {
        font: cursor.regular,
        size: baseSize,
        indent: 18,
        prefix: "•",
        gapAfter: 4,
      });
    } else if (block.kind === "quote") {
      drawWrappedBlock(cursor, block.text, {
        font: cursor.italic,
        size: baseSize,
        indent: 18,
        color: rgb(0.3, 0.35, 0.44),
        gapAfter: 8,
      });
    } else if (block.kind === "code") {
      for (const line of block.text.split("\n")) {
        drawWrappedBlock(cursor, line, {
          font: cursor.mono,
          size: 9.5,
          indent: 10,
          color: rgb(0.15, 0.2, 0.28),
          gapAfter: 2,
        });
      }
      cursor.y -= 6;
    } else {
      drawWrappedBlock(cursor, block.text, {
        font: cursor.regular,
        size: baseSize,
        gapAfter: 8,
      });
    }
  }

  addPageFooters(cursor);
  return cursor.doc.save();
}

function decodeXmlText(xml: string): string {
  return decodeHtmlEntities(xml).replace(/\s+/g, " ").trim();
}

export interface DocxConversionResult {
  bytes: Uint8Array;
  paragraphCount: number;
  wordCount: number;
}

/**
 * Parses an Office Open XML (.docx) archive locally via JSZip and renders
 * paragraphs, headings, lists, and table rows into a multi-page PDF.
 */
export async function docxToPdf(
  docxBytes: Uint8Array | ArrayBuffer,
  options: PdfCreationOptions = {},
): Promise<DocxConversionResult> {
  const zip = await JSZip.loadAsync(docxBytes);
  const docXmlFile = zip.file("word/document.xml");
  if (!docXmlFile) {
    throw new Error("Invalid DOCX archive: missing word/document.xml.");
  }
  const xml = await docXmlFile.async("string");
  const cursor = await createLayoutCursor(options);
  const baseSize = options.fontSize ?? 11;

  const paragraphRegex = /<w:p\b[^>]*>([\s\S]*?)<\/w:p>/g;
  let paragraphCount = 0;
  let wordCount = 0;
  let match: RegExpExecArray | null;

  while ((match = paragraphRegex.exec(xml)) !== null) {
    const pBody = match[1];
    const styleMatch = pBody.match(/<w:pStyle\b[^>]*w:val="([^"]+)"/);
    const style = styleMatch?.[1] ?? "";
    const isList = /<w:numPr\b/.test(pBody);
    const isBoldParagraph = /<w:b(?:\s|\/|>)/.test(pBody) && !/<w:b\s+w:val="0"/.test(pBody);

    const textMatches = Array.from(pBody.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g));
    const rawText = decodeXmlText(textMatches.map((m) => m[1]).join(""));
    if (!rawText) {
      cursor.y -= 6;
      continue;
    }

    paragraphCount++;
    wordCount += rawText.split(/\s+/).filter(Boolean).length;

    if (/Heading1|Title/i.test(style)) {
      drawWrappedBlock(cursor, rawText, {
        font: cursor.bold,
        size: baseSize + 9,
        gapAfter: 10,
        color: rgb(0.06, 0.09, 0.16),
      });
    } else if (/Heading2|Subtitle/i.test(style)) {
      drawWrappedBlock(cursor, rawText, {
        font: cursor.bold,
        size: baseSize + 5,
        gapAfter: 8,
        color: rgb(0.1, 0.14, 0.22),
      });
    } else if (/Heading3/i.test(style)) {
      drawWrappedBlock(cursor, rawText, {
        font: cursor.bold,
        size: baseSize + 2,
        gapAfter: 6,
      });
    } else if (isList) {
      drawWrappedBlock(cursor, rawText, {
        font: cursor.regular,
        size: baseSize,
        indent: 18,
        prefix: "•",
        gapAfter: 4,
      });
    } else {
      drawWrappedBlock(cursor, rawText, {
        font: isBoldParagraph ? cursor.bold : cursor.regular,
        size: baseSize,
        gapAfter: 7,
      });
    }
  }

  if (paragraphCount === 0) {
    drawWrappedBlock(cursor, "(Empty DOCX document)", {
      font: cursor.italic,
      size: baseSize,
    });
  }

  addPageFooters(cursor);
  return {
    bytes: await cursor.doc.save(),
    paragraphCount,
    wordCount,
  };
}

export interface PptxConversionResult {
  bytes: Uint8Array;
  slideCount: number;
}

/**
 * Parses an Office Open XML (.pptx) presentation locally via JSZip and converts
 * each slide into a widescreen 16:9 PDF page.
 */
export async function pptxToPdf(
  pptxBytes: Uint8Array | ArrayBuffer,
): Promise<PptxConversionResult> {
  const zip = await JSZip.loadAsync(pptxBytes);
  const slidePaths = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml$/i)?.[1] ?? "0", 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml$/i)?.[1] ?? "0", 10);
      return na - nb;
    });

  if (slidePaths.length === 0) {
    throw new Error("Invalid PPTX archive: no slides found in ppt/slides/.");
  }

  const doc = await PDFDocument.create();
  doc.setCreator("ALLKIT Local PPTX to PDF Converter");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const slideW = 960;
  const slideH = 540;
  const marginX = 56;

  for (let i = 0; i < slidePaths.length; i++) {
    const xml = await zip.file(slidePaths[i])!.async("string");
    const page = doc.addPage([slideW, slideH]);

    // Clean slide background & top accent stripe
    page.drawRectangle({
      x: 0,
      y: 0,
      width: slideW,
      height: slideH,
      color: rgb(0.99, 0.99, 1),
    });
    page.drawRectangle({
      x: 0,
      y: slideH - 8,
      width: slideW,
      height: 8,
      color: rgb(0.08, 0.4, 0.72),
    });

    const paragraphs = Array.from(xml.matchAll(/<a:p\b[^>]*>([\s\S]*?)<\/a:p>/g))
      .map((m) => {
        const runs = Array.from(m[1].matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g)).map((t) => t[1]);
        return decodeXmlText(runs.join(""));
      })
      .filter(Boolean);

    let y = slideH - 64;
    if (paragraphs.length > 0) {
      const titleLines = wrapLine(paragraphs[0], bold, 28, slideW - marginX * 2);
      for (const line of titleLines) {
        page.drawText(line, {
          x: marginX,
          y,
          size: 28,
          font: bold,
          color: rgb(0.06, 0.1, 0.18),
        });
        y -= 36;
      }
      page.drawLine({
        start: { x: marginX, y: y + 10 },
        end: { x: slideW - marginX, y: y + 10 },
        thickness: 1.2,
        color: rgb(0.84, 0.87, 0.92),
      });
      y -= 18;
    }

    for (let pIdx = 1; pIdx < paragraphs.length; pIdx++) {
      const lines = wrapLine(paragraphs[pIdx], regular, 18, slideW - marginX * 2 - 22);
      for (let lIdx = 0; lIdx < lines.length; lIdx++) {
        if (y < 52) break;
        if (lIdx === 0) {
          page.drawText("*", {
            x: marginX,
            y,
            size: 18,
            font: bold,
            color: rgb(0.08, 0.4, 0.72),
          });
        }
        page.drawText(lines[lIdx], {
          x: marginX + 20,
          y,
          size: 18,
          font: regular,
          color: rgb(0.18, 0.22, 0.3),
        });
        y -= 26;
      }
      y -= 8;
    }

    const slideNum = `Slide ${i + 1} / ${slidePaths.length}`;
    page.drawText(slideNum, {
      x: slideW - marginX - regular.widthOfTextAtSize(slideNum, 11),
      y: 22,
      size: 11,
      font: regular,
      color: rgb(0.45, 0.49, 0.56),
    });
  }

  return {
    bytes: await doc.save(),
    slideCount: slidePaths.length,
  };
}

/**
 * Generates a real valid .docx file locally for one-click testing.
 */
export async function createSampleDocx(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Quarterly Engineering Brief</w:t></w:r></w:p>
    <w:p><w:r><w:t>This sample DOCX document was generated locally in your browser and converted directly to PDF without uploading any data to a remote server.</w:t></w:r></w:p>
    <w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Key Highlights</w:t></w:r></w:p>
    <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Zero-cost client-side Office Open XML parsing via JSZip.</w:t></w:r></w:p>
    <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Preserves heading hierarchy, list items, and clean multi-page wrapping.</w:t></w:r></w:p>
    <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Produces standards-compliant PDF files ready for archiving or sharing.</w:t></w:r></w:p>
  </w:body>
</w:document>`,
  );
  return zip.generateAsync({ type: "uint8array" });
}

/**
 * Generates a real valid 3-slide .pptx presentation locally for one-click testing.
 */
export async function createSamplePptx(): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
</Types>`,
  );
  const slides = [
    ["ALLKIT Local PDF Engine", "100% browser-based document workflows", "Zero external uploads and zero recurring API fees"],
    ["Supported Conversions", "Plain Text, Markdown, and HTML to PDF", "DOCX documents and PPTX slide decks parsed locally", "LaTeX academic typesetting to clean PDF"],
    ["Privacy & Verification", "All bytes stay inside browser memory", "Instant download with deterministic local output"],
  ];
  slides.forEach((lines, idx) => {
    const body = lines.map((line) => `<a:p><a:r><a:t>${line}</a:t></a:r></a:p>`).join("");
    zip.file(
      `ppt/slides/slide${idx + 1}.xml`,
      `<?xml version="1.0" encoding="UTF-8"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld><p:spTree><p:sp><p:txBody>${body}</p:txBody></p:sp></p:spTree></p:cSld></p:sld>`,
    );
  });
  return zip.generateAsync({ type: "uint8array" });
}
