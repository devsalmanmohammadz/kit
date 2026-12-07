import {
  degrees,
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFRadioGroup,
  PDFTextField,
  rgb,
  StandardFonts,
} from "pdf-lib";

export type PaperFormat = "A4" | "Letter" | "A3" | "A5" | "Legal";
export type PageOrientation = "portrait" | "landscape";
export type StampPosition = "top-left" | "top-center" | "top-right" | "bottom-left" | "bottom-center" | "bottom-right";

export const PAPER_SIZES_PT: Record<PaperFormat, [number, number]> = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
  Legal: [612, 1008],
};

export function parsePageRangeSpec(spec: string, totalPages: number): number[] {
  if (totalPages <= 0) return [];
  if (!spec.trim()) return Array.from({ length: totalPages }, (_, i) => i);
  const selected = new Set<number>();
  for (const rawPart of spec.split(",")) {
    const part = rawPart.trim();
    if (!part) continue;
    if (part.includes("-")) {
      const [aStr, bStr] = part.split("-");
      const a = Number(aStr.trim());
      const b = Number(bStr.trim());
      if (!Number.isInteger(a) || !Number.isInteger(b)) {
        throw new Error(`Invalid page range "${part}". Use numbers like 1, 3-5.`);
      }
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      for (let p = lo; p <= hi; p++) {
        if (p >= 1 && p <= totalPages) selected.add(p - 1);
      }
    } else {
      const p = Number(part);
      if (!Number.isInteger(p)) {
        throw new Error(`Invalid page number "${part}".`);
      }
      if (p >= 1 && p <= totalPages) selected.add(p - 1);
    }
  }
  return [...selected].sort((a, b) => a - b);
}

export async function removePagesByRange(
  bytes: Uint8Array,
  rangeSpec: string,
  extraRemoveIndices: number[] = [],
): Promise<{ bytes: Uint8Array; removedCount: number; remainingCount: number }> {
  const source = await PDFDocument.load(bytes);
  const total = source.getPageCount();
  const toRemove = new Set<number>(extraRemoveIndices.filter((i) => i >= 0 && i < total));
  if (rangeSpec.trim()) {
    for (const idx of parsePageRangeSpec(rangeSpec, total)) toRemove.add(idx);
  }
  if (toRemove.size === 0) {
    throw new Error("Specify page ranges to remove (for example: 2-4, 9) or select blank pages.");
  }
  const keep = Array.from({ length: total }, (_, i) => i).filter((i) => !toRemove.has(i));
  if (keep.length === 0) {
    throw new Error("Cannot remove all pages — at least one page must remain.");
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(source, keep);
  copied.forEach((p) => out.addPage(p));
  return {
    bytes: new Uint8Array(await out.save()),
    removedCount: toRemove.size,
    remainingCount: keep.length,
  };
}

export async function extractOddEvenPages(
  bytes: Uint8Array,
  mode: "odd" | "even",
): Promise<{ bytes: Uint8Array; pageCount: number; sourceCount: number }> {
  const source = await PDFDocument.load(bytes);
  const total = source.getPageCount();
  const keep = Array.from({ length: total }, (_, i) => i).filter((i) =>
    mode === "odd" ? (i + 1) % 2 === 1 : (i + 1) % 2 === 0,
  );
  if (keep.length === 0) {
    throw new Error(`This ${total}-page PDF has no ${mode} pages to extract.`);
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(source, keep);
  copied.forEach((p) => out.addPage(p));
  return {
    bytes: new Uint8Array(await out.save()),
    pageCount: keep.length,
    sourceCount: total,
  };
}

function resolveStampCoords(
  position: StampPosition,
  pageWidth: number,
  pageHeight: number,
  textWidth: number,
  fontSize: number,
  margin = 32,
): { x: number; y: number } {
  const isTop = position.startsWith("top");
  const y = isTop ? pageHeight - margin - fontSize : margin;
  if (position.endsWith("left")) return { x: margin, y };
  if (position.endsWith("center")) return { x: Math.max(margin, (pageWidth - textWidth) / 2), y };
  return { x: Math.max(margin, pageWidth - margin - textWidth), y };
}

export async function stampDateOnPdf(
  bytes: Uint8Array,
  options: {
    dateText: string;
    prefix?: string;
    position?: StampPosition;
    fontSize?: number;
    opacity?: number;
    pageRange?: string;
  },
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const total = doc.getPageCount();
  const targets = new Set(parsePageRangeSpec(options.pageRange || "", total));
  const label = `${options.prefix ? `${options.prefix.trim()} ` : ""}${options.dateText.trim()}`.trim();
  if (!label) throw new Error("Enter a date stamp value.");
  const fontSize = Math.max(7, Math.min(36, options.fontSize ?? 11));
  const opacity = Math.max(0.1, Math.min(1, options.opacity ?? 0.85));
  const position = options.position ?? "top-right";

  doc.getPages().forEach((page, idx) => {
    if (!targets.has(idx)) return;
    const { width, height } = page.getSize();
    const tw = font.widthOfTextAtSize(label, fontSize);
    const { x, y } = resolveStampCoords(position, width, height, tw, fontSize);
    page.drawText(label, { x, y, size: fontSize, font, color: rgb(0.18, 0.2, 0.25), opacity });
  });

  return new Uint8Array(await doc.save());
}

export async function addBatesNumbersToPdf(
  bytes: Uint8Array,
  options: {
    prefix?: string;
    suffix?: string;
    startNumber?: number;
    digits?: number;
    position?: StampPosition;
    fontSize?: number;
    pageRange?: string;
  },
): Promise<{ bytes: Uint8Array; firstCode: string; lastCode: string; stampedPages: number }> {
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.CourierBold);
  const total = doc.getPageCount();
  const targets = parsePageRangeSpec(options.pageRange || "", total);
  if (targets.length === 0) throw new Error("No valid pages matched the page range.");

  const prefix = options.prefix ?? "DOC-";
  const suffix = options.suffix ?? "";
  const start = Math.max(0, Math.floor(options.startNumber ?? 1));
  const digits = Math.max(1, Math.min(12, Math.floor(options.digits ?? 6)));
  const fontSize = Math.max(7, Math.min(24, options.fontSize ?? 10));
  const position = options.position ?? "bottom-right";

  let firstCode = "";
  let lastCode = "";

  targets.forEach((pageIdx, seqIdx) => {
    const code = `${prefix}${String(start + seqIdx).padStart(digits, "0")}${suffix}`;
    if (seqIdx === 0) firstCode = code;
    lastCode = code;
    const page = doc.getPage(pageIdx);
    const { width, height } = page.getSize();
    const tw = font.widthOfTextAtSize(code, fontSize);
    const { x, y } = resolveStampCoords(position, width, height, tw, fontSize, 26);
    page.drawText(code, { x, y, size: fontSize, font, color: rgb(0.1, 0.1, 0.14) });
  });

  return {
    bytes: new Uint8Array(await doc.save()),
    firstCode,
    lastCode,
    stampedPages: targets.length,
  };
}

export type PdfFormFieldSummary = {
  name: string;
  type: "text" | "checkbox" | "dropdown" | "radio" | "other";
  value: string;
  options?: string[];
};

export async function inspectPdfFormFields(bytes: Uint8Array): Promise<PdfFormFieldSummary[]> {
  const doc = await PDFDocument.load(bytes);
  const form = doc.getForm();
  return form.getFields().map((field) => {
    const name = field.getName();
    if (field instanceof PDFTextField) return { name, type: "text", value: field.getText() || "" };
    if (field instanceof PDFCheckBox) return { name, type: "checkbox", value: field.isChecked() ? "true" : "false" };
    if (field instanceof PDFDropdown) return { name, type: "dropdown", value: field.getSelected().join(", "), options: field.getOptions() };
    if (field instanceof PDFRadioGroup) return { name, type: "radio", value: field.getSelected() || "", options: field.getOptions() };
    return { name, type: "other", value: "" };
  });
}

export async function flattenPdfForm(
  bytes: Uint8Array,
  updates: Record<string, string> = {},
): Promise<{ bytes: Uint8Array; flattenedFieldCount: number }> {
  const doc = await PDFDocument.load(bytes);
  const form = doc.getForm();
  const fields = form.getFields();
  const count = fields.length;

  for (const field of fields) {
    const name = field.getName();
    if (!(name in updates)) continue;
    const val = updates[name];
    if (field instanceof PDFTextField) field.setText(val);
    else if (field instanceof PDFCheckBox) {
      if (val === "true") field.check();
      else field.uncheck();
    } else if (field instanceof PDFDropdown && val) {
      try { field.select(val); } catch { /* ignore */ }
    } else if (field instanceof PDFRadioGroup && val) {
      try { field.select(val); } catch { /* ignore */ }
    }
  }

  form.flatten();
  return {
    bytes: new Uint8Array(await doc.save()),
    flattenedFieldCount: count,
  };
}

export async function createNUpPdf(
  bytes: Uint8Array,
  options: {
    pagesPerSheet: 2 | 4 | 6 | 9 | 16;
    paper?: PaperFormat;
    orientation?: PageOrientation;
    marginPt?: number;
    gutterPt?: number;
    drawBorders?: boolean;
  },
): Promise<{ bytes: Uint8Array; sheetCount: number; sourcePages: number }> {
  const source = await PDFDocument.load(bytes);
  const sourcePages = source.getPageCount();
  const out = await PDFDocument.create();
  const [rawW, rawH] = PAPER_SIZES_PT[options.paper ?? "A4"];
  const orientation = options.orientation ?? (options.pagesPerSheet === 2 || options.pagesPerSheet === 6 ? "landscape" : "portrait");
  const sheetW = orientation === "landscape" ? Math.max(rawW, rawH) : Math.min(rawW, rawH);
  const sheetH = orientation === "landscape" ? Math.min(rawW, rawH) : Math.max(rawW, rawH);

  const gridMap: Record<2 | 4 | 6 | 9 | 16, [number, number]> = {
    2: orientation === "landscape" ? [2, 1] : [1, 2],
    4: [2, 2],
    6: orientation === "landscape" ? [3, 2] : [2, 3],
    9: [3, 3],
    16: [4, 4],
  };
  const [cols, rows] = gridMap[options.pagesPerSheet];
  const margin = Math.max(0, options.marginPt ?? 24);
  const gutter = Math.max(0, options.gutterPt ?? 12);
  const cellW = (sheetW - margin * 2 - gutter * (cols - 1)) / cols;
  const cellH = (sheetH - margin * 2 - gutter * (rows - 1)) / rows;

  const embedded = await out.embedPages(source.getPages());
  let sheetCount = 0;

  for (let start = 0; start < embedded.length; start += options.pagesPerSheet) {
    const sheet = out.addPage([sheetW, sheetH]);
    sheetCount += 1;
    for (let slot = 0; slot < options.pagesPerSheet && start + slot < embedded.length; slot++) {
      const ep = embedded[start + slot];
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const cellX = margin + col * (cellW + gutter);
      const cellY = sheetH - margin - (row + 1) * cellH - row * gutter;
      const scale = Math.min(cellW / ep.width, cellH / ep.height);
      const drawW = ep.width * scale;
      const drawH = ep.height * scale;
      const dx = cellX + (cellW - drawW) / 2;
      const dy = cellY + (cellH - drawH) / 2;
      sheet.drawPage(ep, { x: dx, y: dy, width: drawW, height: drawH });
      if (options.drawBorders) {
        sheet.drawRectangle({ x: dx, y: dy, width: drawW, height: drawH, borderColor: rgb(0.75, 0.78, 0.84), borderWidth: 0.6 });
      }
    }
  }

  return { bytes: new Uint8Array(await out.save()), sheetCount, sourcePages };
}

export async function createBookletPdf(
  bytes: Uint8Array,
  options: { paper?: PaperFormat; marginPt?: number } = {},
): Promise<{ bytes: Uint8Array; sheetCount: number; paddedPages: number; sourcePages: number }> {
  const source = await PDFDocument.load(bytes);
  const sourcePages = source.getPageCount();
  const paddedPages = Math.ceil(sourcePages / 4) * 4;
  const out = await PDFDocument.create();
  const [rawW, rawH] = PAPER_SIZES_PT[options.paper ?? "A4"];
  const sheetW = Math.max(rawW, rawH);
  const sheetH = Math.min(rawW, rawH);
  const margin = Math.max(0, options.marginPt ?? 16);
  const halfW = (sheetW - margin * 2) / 2;
  const innerH = sheetH - margin * 2;

  const embedded = await out.embedPages(source.getPages());

  const pairs: [number, number][] = [];
  for (let i = 0; i < paddedPages / 4; i++) {
    pairs.push([paddedPages - 1 - 2 * i, 2 * i], [2 * i + 1, paddedPages - 2 - 2 * i]);
  }

  for (const [leftIdx, rightIdx] of pairs) {
    const sheet = out.addPage([sheetW, sheetH]);
    const drawHalf = (pageIndex: number, side: "left" | "right") => {
      if (pageIndex >= embedded.length) return;
      const ep = embedded[pageIndex];
      const scale = Math.min(halfW / ep.width, innerH / ep.height);
      const drawW = ep.width * scale;
      const drawH = ep.height * scale;
      const baseX = side === "left" ? margin : margin + halfW;
      sheet.drawPage(ep, { x: baseX + (halfW - drawW) / 2, y: margin + (innerH - drawH) / 2, width: drawW, height: drawH });
    };
    drawHalf(leftIdx, "left");
    drawHalf(rightIdx, "right");
  }

  return {
    bytes: new Uint8Array(await out.save()),
    sheetCount: pairs.length,
    paddedPages,
    sourcePages,
  };
}

export async function cropPdfPages(
  bytes: Uint8Array,
  margins: { top: number; right: number; bottom: number; left: number },
  perPageBoxes?: { x: number; y: number; width: number; height: number }[],
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes);
  doc.getPages().forEach((page, idx) => {
    const { width, height } = page.getSize();
    if (perPageBoxes && perPageBoxes[idx]) {
      const box = perPageBoxes[idx];
      const cw = Math.max(36, Math.min(width, box.width));
      const ch = Math.max(36, Math.min(height, box.height));
      const cx = Math.max(0, Math.min(width - cw, box.x));
      const cy = Math.max(0, Math.min(height - ch, box.y));
      page.setCropBox(cx, cy, cw, ch);
      page.setMediaBox(cx, cy, cw, ch);
      return;
    }
    const left = Math.max(0, margins.left);
    const right = Math.max(0, margins.right);
    const top = Math.max(0, margins.top);
    const bottom = Math.max(0, margins.bottom);
    const newW = width - left - right;
    const newH = height - top - bottom;
    if (newW < 36 || newH < 36) {
      throw new Error(`Crop margins exceed page ${idx + 1} dimensions (${width.toFixed(0)} × ${height.toFixed(0)} pt).`);
    }
    page.setCropBox(left, bottom, newW, newH);
    page.setMediaBox(left, bottom, newW, newH);
  });
  return new Uint8Array(await doc.save());
}

export async function resizePdfPages(
  bytes: Uint8Array,
  options: { paper: PaperFormat; orientation: PageOrientation | "auto"; fitMode?: "contain" | "stretch" },
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const [baseW, baseH] = PAPER_SIZES_PT[options.paper];
  const embedded = await out.embedPages(source.getPages());

  embedded.forEach((ep) => {
    const isSourceLandscape = ep.width > ep.height;
    const targetOrient = options.orientation === "auto" ? (isSourceLandscape ? "landscape" : "portrait") : options.orientation;
    const targetW = targetOrient === "landscape" ? Math.max(baseW, baseH) : Math.min(baseW, baseH);
    const targetH = targetOrient === "landscape" ? Math.min(baseW, baseH) : Math.max(baseW, baseH);
    const page = out.addPage([targetW, targetH]);
    if (options.fitMode === "stretch") {
      page.drawPage(ep, { x: 0, y: 0, width: targetW, height: targetH });
    } else {
      const scale = Math.min(targetW / ep.width, targetH / ep.height);
      const drawW = ep.width * scale;
      const drawH = ep.height * scale;
      page.drawPage(ep, { x: (targetW - drawW) / 2, y: (targetH - drawH) / 2, width: drawW, height: drawH });
    }
  });

  return new Uint8Array(await out.save());
}

export async function addMarginsToPdf(
  bytes: Uint8Array,
  margins: { top: number; right: number; bottom: number; left: number },
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const embedded = await out.embedPages(source.getPages());
  const top = Math.max(0, margins.top);
  const right = Math.max(0, margins.right);
  const bottom = Math.max(0, margins.bottom);
  const left = Math.max(0, margins.left);

  embedded.forEach((ep) => {
    const page = out.addPage([ep.width + left + right, ep.height + top + bottom]);
    page.drawPage(ep, { x: left, y: bottom, width: ep.width, height: ep.height });
  });

  return new Uint8Array(await out.save());
}

export async function interleaveTwoPdfs(
  frontBytes: Uint8Array,
  backBytes: Uint8Array,
  reverseBack = false,
): Promise<{ bytes: Uint8Array; totalPages: number; frontCount: number; backCount: number }> {
  const frontDoc = await PDFDocument.load(frontBytes);
  const backDoc = await PDFDocument.load(backBytes);
  const out = await PDFDocument.create();

  const frontIndices = frontDoc.getPageIndices();
  const backIndices = reverseBack ? [...backDoc.getPageIndices()].reverse() : backDoc.getPageIndices();
  const maxLen = Math.max(frontIndices.length, backIndices.length);

  for (let i = 0; i < maxLen; i++) {
    if (i < frontIndices.length) {
      const [fp] = await out.copyPages(frontDoc, [frontIndices[i]]);
      out.addPage(fp);
    }
    if (i < backIndices.length) {
      const [bp] = await out.copyPages(backDoc, [backIndices[i]]);
      out.addPage(bp);
    }
  }

  return {
    bytes: new Uint8Array(await out.save()),
    totalPages: out.getPageCount(),
    frontCount: frontIndices.length,
    backCount: backIndices.length,
  };
}

export async function compressPdfStructural(
  bytes: Uint8Array,
  stripMetadata = true,
): Promise<{ bytes: Uint8Array; originalSize: number; compressedSize: number; savedPercent: number }> {
  const source = await PDFDocument.load(bytes);
  const rebuilt = await PDFDocument.create();
  const copied = await rebuilt.copyPages(source, source.getPageIndices());
  copied.forEach((p) => rebuilt.addPage(p));
  if (!stripMetadata) {
    if (source.getTitle()) rebuilt.setTitle(source.getTitle()!);
    if (source.getAuthor()) rebuilt.setAuthor(source.getAuthor()!);
  }
  const outBytes = new Uint8Array(await rebuilt.save({ useObjectStreams: true, addDefaultPage: false }));
  const savedPercent = bytes.length > 0 ? Math.round(((bytes.length - outBytes.length) / bytes.length) * 1000) / 10 : 0;
  return {
    bytes: outBytes,
    originalSize: bytes.length,
    compressedSize: outBytes.length,
    savedPercent,
  };
}

export type CanvasOverlayItem =
  | {
      id: string;
      kind: "redact" | "highlight" | "rect";
      page: number;
      xNorm: number;
      yNorm: number;
      wNorm: number;
      hNorm: number;
      colorHex: string;
      opacity: number;
    }
  | {
      id: string;
      kind: "text";
      page: number;
      xNorm: number;
      yNorm: number;
      text: string;
      fontSize: number;
      colorHex: string;
    }
  | {
      id: string;
      kind: "image";
      page: number;
      xNorm: number;
      yNorm: number;
      wNorm: number;
      hNorm: number;
      dataUrl: string;
    }
  | {
      id: string;
      kind: "stroke";
      page: number;
      points: { xNorm: number; yNorm: number }[];
      colorHex: string;
      lineWidth: number;
    };

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return [0.08, 0.08, 0.1];
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

function dataUrlToUint8Array(dataUrl: string): { bytes: Uint8Array; isPng: boolean } {
  const isPng = dataUrl.startsWith("data:image/png");
  const base64 = dataUrl.split(",")[1] || "";
  if (typeof atob === "function") {
    const bin = atob(base64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return { bytes: out, isPng };
  }
  return { bytes: new Uint8Array(Buffer.from(base64, "base64")), isPng };
}

export async function applyVectorOverlaysToPdf(
  bytes: Uint8Array,
  overlays: CanvasOverlayItem[],
  options?: {
    pageOrder?: { sourceIndex: number; rotation: number; isBlank?: boolean }[];
  },
): Promise<Uint8Array> {
  const source = await PDFDocument.load(bytes);
  const doc = await PDFDocument.create();

  if (options?.pageOrder && options.pageOrder.length > 0) {
    for (const item of options.pageOrder) {
      if (item.isBlank) {
        doc.addPage([612, 792]);
      } else {
        const [copied] = await doc.copyPages(source, [item.sourceIndex]);
        if (item.rotation) {
          copied.setRotation(degrees((copied.getRotation().angle + item.rotation) % 360));
        }
        doc.addPage(copied);
      }
    }
  } else {
    const copied = await doc.copyPages(source, source.getPageIndices());
    copied.forEach((p) => doc.addPage(p));
  }

  const font = await doc.embedFont(StandardFonts.HelveticaBold);

  for (const ov of overlays) {
    const pageIndex = ov.page - 1;
    if (pageIndex < 0 || pageIndex >= doc.getPageCount()) continue;
    const page = doc.getPage(pageIndex);
    const { width, height } = page.getSize();

    if (ov.kind === "redact" || ov.kind === "highlight" || ov.kind === "rect") {
      const [r, g, b] = hexToRgbTuple(ov.colorHex);
      const x = ov.xNorm * width;
      const w = ov.wNorm * width;
      const h = ov.hNorm * height;
      const y = height - (ov.yNorm + ov.hNorm) * height;
      if (ov.kind === "rect") {
        page.drawRectangle({ x, y, width: w, height: h, borderColor: rgb(r, g, b), borderWidth: 2, opacity: ov.opacity });
      } else {
        page.drawRectangle({ x, y, width: w, height: h, color: rgb(r, g, b), opacity: ov.opacity });
      }
    } else if (ov.kind === "text") {
      const [r, g, b] = hexToRgbTuple(ov.colorHex);
      const x = ov.xNorm * width;
      const y = height - ov.yNorm * height - ov.fontSize;
      page.drawText(ov.text, { x, y, size: ov.fontSize, font, color: rgb(r, g, b) });
    } else if (ov.kind === "image") {
      const { bytes: imgBytes, isPng } = dataUrlToUint8Array(ov.dataUrl);
      const embedded = isPng ? await doc.embedPng(imgBytes) : await doc.embedJpg(imgBytes);
      const x = ov.xNorm * width;
      const w = ov.wNorm * width;
      const h = ov.hNorm * height;
      const y = height - (ov.yNorm + ov.hNorm) * height;
      page.drawImage(embedded, { x, y, width: w, height: h });
    } else if (ov.kind === "stroke" && ov.points.length >= 2) {
      const [r, g, b] = hexToRgbTuple(ov.colorHex);
      for (let i = 1; i < ov.points.length; i++) {
        const prev = ov.points[i - 1];
        const curr = ov.points[i];
        page.drawLine({
          start: { x: prev.xNorm * width, y: height - prev.yNorm * height },
          end: { x: curr.xNorm * width, y: height - curr.yNorm * height },
          thickness: ov.lineWidth,
          color: rgb(r, g, b),
        });
      }
    }
  }

  return new Uint8Array(await doc.save({ useObjectStreams: true }));
}
