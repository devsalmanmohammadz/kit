import { PDFDocument, PDFFont, StandardFonts, rgb } from "pdf-lib";
import { sanitizeWinAnsi } from "./pdf-create";

export const SAMPLE_LATEX_DOCUMENT = `\\documentclass{article}
\\title{Local Browser Typesetting with LaTeX}
\\author{ALLKIT Document Lab}
\\date{\\today}

\\begin{document}
\\maketitle

\\begin{abstract}
This document demonstrates local LaTeX parsing and PDF generation directly inside the browser. No remote TeX server or paid compiler API is required.
\\end{abstract}

\\section{Introduction}
Structured technical writing separates semantic markup from final page layout. Inline expressions such as $E = mc^2$ and $\\alpha + \\beta = \\gamma$ render cleanly alongside body prose.

\\section{Mathematical Formulation}
Consider the discrete energy summation across $N$ samples:

\\begin{equation}
E(N) = \\sum_{i=1}^{N} \\frac{x_i^2}{N} + \\lambda \\sqrt{\\sigma^2}
\\end{equation}

\\subsection{Key Properties}
\\begin{itemize}
  \\item \\textbf{Deterministic layout:} Consistent serif typography and numbered sections.
  \\item \\textbf{Privacy first:} Your manuscript stays completely offline inside browser memory.
  \\item \\textbf{Instant PDF export:} Download standards-compliant PDF output in milliseconds.
\\end{itemize}

\\section{Conclusion}
Browser-native typesetting makes quick drafts, lab reports, and equation sheets accessible anywhere.
\\end{document}`;

export interface ParsedLatexBlock {
  type: "abstract" | "section" | "subsection" | "paragraph" | "list" | "equation" | "code";
  text?: string;
  items?: string[];
  ordered?: boolean;
  number?: string;
}

export interface ParsedLatexDocument {
  title: string;
  author: string;
  date: string;
  blocks: ParsedLatexBlock[];
  previewHtml: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatMathExpression(raw: string): string {
  let out = raw.trim();
  // Replace \frac{a}{b} with (a)/(b)
  for (let i = 0; i < 4; i++) {
    out = out.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, "($1)/($2)");
    out = out.replace(/\\sqrt\{([^{}]+)\}/g, "√($1)");
  }
  const replacements: Array<[RegExp, string]> = [
    [/\\sum/g, "∑"],
    [/\\int/g, "∫"],
    [/\\prod/g, "∏"],
    [/\\infty/g, "∞"],
    [/\\alpha/g, "α"],
    [/\\beta/g, "β"],
    [/\\gamma/g, "γ"],
    [/\\delta/g, "δ"],
    [/\\epsilon/g, "ε"],
    [/\\theta/g, "θ"],
    [/\\lambda/g, "λ"],
    [/\\mu/g, "μ"],
    [/\\pi/g, "π"],
    [/\\sigma/g, "σ"],
    [/\\omega/g, "ω"],
    [/\\Delta/g, "Δ"],
    [/\\Sigma/g, "Σ"],
    [/\\Omega/g, "Ω"],
    [/\\le(?:q)?\b/g, "≤"],
    [/\\ge(?:q)?\b/g, "≥"],
    [/\\ne(?:q)?\b/g, "≠"],
    [/\\approx\b/g, "≈"],
    [/\\times\b/g, "×"],
    [/\\cdot\b/g, "·"],
    [/\\pm\b/g, "±"],
    [/\\to\b|\\rightarrow\b/g, "→"],
    [/\\leftarrow\b/g, "←"],
    [/\\left|\\right/g, ""],
    [/\\,/g, " "],
    [/\\quad/g, "  "],
  ];
  for (const [pattern, replacement] of replacements) {
    out = out.replace(pattern, replacement);
  }
  out = out.replace(/_\{([^{}]+)\}/g, "_($1)").replace(/\^\{([^{}]+)\}/g, "^($1)");
  return out.replace(/\s+/g, " ").trim();
}

function cleanInlineLatex(input: string): string {
  let out = input
    .replace(/\\textbf\{([^{}]+)\}/g, "$1")
    .replace(/\\textit\{([^{}]+)\}/g, "$1")
    .replace(/\\emph\{([^{}]+)\}/g, "$1")
    .replace(/\\texttt\{([^{}]+)\}/g, "$1")
    .replace(/\\underline\{([^{}]+)\}/g, "$1")
    .replace(/\\today\b/g, new Date().toISOString().slice(0, 10))
    .replace(/\$([^$]+)\$/g, (_, math) => formatMathExpression(math))
    .replace(/\\([%$&#_{}])/g, "$1")
    .replace(/~/g, " ");
  // Strip remaining simple control words without losing arguments
  out = out.replace(/\\[a-zA-Z]+\*?\{([^{}]*)\}/g, "$1");
  return out.replace(/\s+/g, " ").trim();
}

function extractCommandArg(source: string, command: string): string {
  const regex = new RegExp(`\\\\${command}\\{([^{}]+)\\}`);
  const match = source.match(regex);
  return match ? cleanInlineLatex(match[1]) : "";
}

/**
 * Parses a LaTeX source document into a structured AST and safe preview HTML.
 */
export function parseLatexDocument(source: string): ParsedLatexDocument {
  // Strip LaTeX % comments (preserving escaped \%)
  const uncommented = source
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/(^|[^\\])%.*$/, "$1"))
    .join("\n");

  const title = extractCommandArg(uncommented, "title") || "Untitled LaTeX Document";
  const author = extractCommandArg(uncommented, "author");
  const date = extractCommandArg(uncommented, "date") || new Date().toISOString().slice(0, 10);

  const bodyMatch = uncommented.match(/\\begin\{document\}([\s\S]*?)\\end\{document\}/);
  const body = (bodyMatch ? bodyMatch[1] : uncommented).replace(/\\maketitle\b/g, "").trim();

  const blocks: ParsedLatexBlock[] = [];
  let sectionNum = 0;
  let subsectionNum = 0;
  let equationNum = 0;

  // Tokenize environments and headings cleanly
  const envRegex =
    /\\begin\{(abstract|itemize|enumerate|equation\*?|align\*?|verbatim)\}([\s\S]*?)\\end\{\1\}|\\\[([\s\S]*?)\\\]|\\(section|subsection)\*?\{([^{}]+)\}/g;

  const pushParagraphs = (chunk: string) => {
    const paras = chunk
      .split(/\n\s*\n/)
      .map((p) => cleanInlineLatex(p.replace(/\\\\/g, " ")))
      .filter(Boolean);
    for (const p of paras) {
      blocks.push({ type: "paragraph", text: p });
    }
  };

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = envRegex.exec(body)) !== null) {
    if (match.index > lastIndex) {
      pushParagraphs(body.slice(lastIndex, match.index));
    }

    if (match[1]) {
      const env = match[1];
      const inner = match[2].trim();
      if (env === "abstract") {
        blocks.push({ type: "abstract", text: cleanInlineLatex(inner) });
      } else if (env === "itemize" || env === "enumerate") {
        const items = inner
          .split(/\\item\b/)
          .map((item) => cleanInlineLatex(item))
          .filter(Boolean);
        if (items.length > 0) {
          blocks.push({ type: "list", ordered: env === "enumerate", items });
        }
      } else if (env.startsWith("equation") || env.startsWith("align")) {
        equationNum++;
        blocks.push({
          type: "equation",
          text: formatMathExpression(inner.replace(/&/g, " ").replace(/\\\\/g, " ; ")),
          number: env.endsWith("*") ? undefined : `(${equationNum})`,
        });
      } else if (env === "verbatim") {
        blocks.push({ type: "code", text: inner });
      }
    } else if (match[3]) {
      blocks.push({ type: "equation", text: formatMathExpression(match[3]) });
    } else if (match[4]) {
      const kind = match[4];
      const heading = cleanInlineLatex(match[5]);
      if (kind === "section") {
        sectionNum++;
        subsectionNum = 0;
        blocks.push({ type: "section", number: `${sectionNum}`, text: heading });
      } else {
        subsectionNum++;
        blocks.push({
          type: "subsection",
          number: `${Math.max(1, sectionNum)}.${subsectionNum}`,
          text: heading,
        });
      }
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < body.length) {
    pushParagraphs(body.slice(lastIndex));
  }

  // Build self-contained safe preview HTML for sandboxed iframe srcDoc
  const bodyHtml = blocks
    .map((b) => {
      if (b.type === "abstract") {
        return `<div class="abstract"><strong>Abstract</strong><p>${escapeHtml(b.text ?? "")}</p></div>`;
      }
      if (b.type === "section") {
        return `<h2><span>${escapeHtml(b.number ?? "")}</span> ${escapeHtml(b.text ?? "")}</h2>`;
      }
      if (b.type === "subsection") {
        return `<h3><span>${escapeHtml(b.number ?? "")}</span> ${escapeHtml(b.text ?? "")}</h3>`;
      }
      if (b.type === "list") {
        const tag = b.ordered ? "ol" : "ul";
        const items = (b.items ?? []).map((it) => `<li>${escapeHtml(it)}</li>`).join("");
        return `<${tag}>${items}</${tag}>`;
      }
      if (b.type === "equation") {
        return `<div class="eq"><span class="eq-expr">${escapeHtml(b.text ?? "")}</span>${b.number ? `<span class="eq-num">${escapeHtml(b.number)}</span>` : ""}</div>`;
      }
      if (b.type === "code") {
        return `<pre>${escapeHtml(b.text ?? "")}</pre>`;
      }
      return `<p>${escapeHtml(b.text ?? "")}</p>`;
    })
    .join("\n");

  const previewHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { font-family: Georgia, "Times New Roman", serif; color: #111827; background: #ffffff; margin: 0; padding: 28px 34px; line-height: 1.6; font-size: 14px; }
  header { text-align: center; margin-bottom: 22px; border-bottom: 1px solid #e5e7eb; padding-bottom: 16px; }
  h1 { font-size: 22px; margin: 0 0 6px; font-weight: 700; }
  .meta { color: #4b5563; font-size: 13px; margin: 2px 0; }
  .abstract { margin: 16px 24px; padding: 12px 16px; background: #f9fafb; border-left: 3px solid #374151; font-size: 13px; }
  .abstract strong { display: block; text-align: center; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.06em; font-size: 11px; }
  h2 { font-size: 16px; margin: 20px 0 8px; }
  h3 { font-size: 14px; margin: 14px 0 6px; }
  h2 span, h3 span { color: #374151; margin-right: 6px; }
  p { margin: 8px 0; text-align: justify; }
  ul, ol { margin: 8px 0 12px 22px; padding: 0; }
  li { margin: 4px 0; }
  .eq { display: flex; justify-content: space-between; align-items: center; margin: 14px 12px; padding: 10px 14px; background: #f8fafc; border-radius: 6px; font-family: "Cambria Math", Georgia, serif; font-style: italic; }
  .eq-expr { flex: 1; text-align: center; }
  .eq-num { font-style: normal; color: #4b5563; font-size: 12px; margin-left: 12px; }
  pre { background: #f3f4f6; padding: 10px 12px; border-radius: 6px; font-family: monospace; font-size: 12px; overflow-x: auto; }
</style>
</head>
<body>
  <header>
    <h1>${escapeHtml(title)}</h1>
    ${author ? `<div class="meta">${escapeHtml(author)}</div>` : ""}
    ${date ? `<div class="meta">${escapeHtml(date)}</div>` : ""}
  </header>
  ${bodyHtml}
</body>
</html>`;

  return { title, author, date, blocks, previewHtml };
}

function wrapSerif(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const safe = sanitizeWinAnsi(text);
  const words = safe.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      line = next;
    } else {
      if (line) lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * Compiles a LaTeX source document into a serif academic multi-page PDF locally.
 */
export async function compileLatexToPdf(
  source: string,
  pageSize: "letter" | "a4" = "letter",
): Promise<{ bytes: Uint8Array; parsed: ParsedLatexDocument }> {
  const parsed = parseLatexDocument(source);
  const doc = await PDFDocument.create();
  doc.setTitle(sanitizeWinAnsi(parsed.title));
  if (parsed.author) doc.setAuthor(sanitizeWinAnsi(parsed.author));
  doc.setCreator("ALLKIT Local LaTeX Typesetter");

  const serif = await doc.embedFont(StandardFonts.TimesRoman);
  const bold = await doc.embedFont(StandardFonts.TimesRomanBold);
  const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const mono = await doc.embedFont(StandardFonts.Courier);

  const [width, height] = pageSize === "a4" ? [595.28, 841.89] : [612, 792];
  const margin = 64;
  const maxW = width - margin * 2;

  let page = doc.addPage([width, height]);
  let y = height - margin;

  const ensureSpace = (needed: number) => {
    if (y - needed < margin) {
      page = doc.addPage([width, height]);
      y = height - margin;
    }
  };

  // Centered Academic Header
  const titleLines = wrapSerif(parsed.title, bold, 19, maxW);
  for (const line of titleLines) {
    const w = bold.widthOfTextAtSize(line, 19);
    page.drawText(line, {
      x: (width - w) / 2,
      y: y - 19,
      size: 19,
      font: bold,
      color: rgb(0.06, 0.08, 0.14),
    });
    y -= 24;
  }
  if (parsed.author) {
    const safeAuthor = sanitizeWinAnsi(parsed.author);
    const w = serif.widthOfTextAtSize(safeAuthor, 12);
    page.drawText(safeAuthor, {
      x: (width - w) / 2,
      y: y - 12,
      size: 12,
      font: serif,
      color: rgb(0.22, 0.25, 0.32),
    });
    y -= 17;
  }
  if (parsed.date) {
    const safeDate = sanitizeWinAnsi(parsed.date);
    const w = italic.widthOfTextAtSize(safeDate, 11);
    page.drawText(safeDate, {
      x: (width - w) / 2,
      y: y - 11,
      size: 11,
      font: italic,
      color: rgb(0.35, 0.38, 0.45),
    });
    y -= 22;
  }

  for (const block of parsed.blocks) {
    if (block.type === "abstract") {
      ensureSpace(44);
      const label = "Abstract";
      page.drawText(label, {
        x: (width - bold.widthOfTextAtSize(label, 11)) / 2,
        y: y - 11,
        size: 11,
        font: bold,
        color: rgb(0.1, 0.12, 0.18),
      });
      y -= 18;
      const lines = wrapSerif(block.text ?? "", italic, 10.5, maxW - 48);
      for (const line of lines) {
        ensureSpace(15);
        page.drawText(line, {
          x: margin + 24,
          y: y - 10.5,
          size: 10.5,
          font: italic,
          color: rgb(0.18, 0.21, 0.27),
        });
        y -= 14.5;
      }
      y -= 12;
    } else if (block.type === "section") {
      y -= 8;
      ensureSpace(24);
      const heading = sanitizeWinAnsi(`${block.number ? `${block.number}  ` : ""}${block.text ?? ""}`);
      page.drawText(heading, {
        x: margin,
        y: y - 14,
        size: 14,
        font: bold,
        color: rgb(0.06, 0.08, 0.14),
      });
      y -= 22;
    } else if (block.type === "subsection") {
      y -= 4;
      ensureSpace(20);
      const heading = sanitizeWinAnsi(`${block.number ? `${block.number}  ` : ""}${block.text ?? ""}`);
      page.drawText(heading, {
        x: margin,
        y: y - 12,
        size: 12,
        font: bold,
        color: rgb(0.12, 0.15, 0.22),
      });
      y -= 18;
    } else if (block.type === "equation") {
      ensureSpace(32);
      const eq = sanitizeWinAnsi(block.text ?? "");
      const eqW = italic.widthOfTextAtSize(eq, 12);
      page.drawRectangle({
        x: margin,
        y: y - 24,
        width: maxW,
        height: 24,
        color: rgb(0.96, 0.97, 0.99),
      });
      page.drawText(eq, {
        x: Math.max(margin + 10, (width - eqW) / 2),
        y: y - 16,
        size: 12,
        font: italic,
        color: rgb(0.08, 0.1, 0.16),
      });
      if (block.number) {
        const nw = serif.widthOfTextAtSize(block.number, 10.5);
        page.drawText(block.number, {
          x: width - margin - nw - 6,
          y: y - 16,
          size: 10.5,
          font: serif,
          color: rgb(0.35, 0.38, 0.45),
        });
      }
      y -= 34;
    } else if (block.type === "list") {
      (block.items ?? []).forEach((item, idx) => {
        const prefix = block.ordered ? `${idx + 1}.` : "•";
        const lines = wrapSerif(item, serif, 11, maxW - 24);
        lines.forEach((line, lIdx) => {
          ensureSpace(16);
          if (lIdx === 0) {
            page.drawText(sanitizeWinAnsi(prefix), {
              x: margin + 6,
              y: y - 11,
              size: 11,
              font: bold,
              color: rgb(0.1, 0.13, 0.2),
            });
          }
          page.drawText(line, {
            x: margin + 22,
            y: y - 11,
            size: 11,
            font: serif,
            color: rgb(0.12, 0.14, 0.2),
          });
          y -= 15.5;
        });
        y -= 3;
      });
      y -= 6;
    } else if (block.type === "code") {
      const codeLines = (block.text ?? "").split("\n");
      for (const cLine of codeLines) {
        ensureSpace(14);
        page.drawText(sanitizeWinAnsi(cLine).slice(0, 88), {
          x: margin + 10,
          y: y - 10,
          size: 9.5,
          font: mono,
          color: rgb(0.16, 0.2, 0.28),
        });
        y -= 13;
      }
      y -= 8;
    } else {
      const lines = wrapSerif(block.text ?? "", serif, 11, maxW);
      for (const line of lines) {
        ensureSpace(16);
        page.drawText(line, {
          x: margin,
          y: y - 11,
          size: 11,
          font: serif,
          color: rgb(0.12, 0.14, 0.2),
        });
        y -= 15.5;
      }
      y -= 7;
    }
  }

  // Page numbers
  const pages = doc.getPages();
  pages.forEach((p, idx) => {
    const label = `${idx + 1}`;
    const lw = serif.widthOfTextAtSize(label, 10);
    p.drawText(label, {
      x: (width - lw) / 2,
      y: 28,
      size: 10,
      font: serif,
      color: rgb(0.4, 0.43, 0.5),
    });
  });

  return { bytes: await doc.save(), parsed };
}
