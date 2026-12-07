import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
} from "pdf-lib";

export type PdfFontInfo = {
  name: string;
  subtype: string;
  encoding: string;
  embedded: boolean;
  pages: number[];
};

export type PdfColorSpaceInfo = {
  colorSpace: string;
  count: number;
  pages: number[];
};

export type PdfAnnotationInfo = {
  subtype: string;
  page: number;
  contents?: string;
};

export type PdfAttachmentInfo = {
  name: string;
  mimeType: string;
  size: number;
  description?: string;
  bytes: Uint8Array;
};

export type PdfExtractedImage = {
  id: string;
  name: string;
  page: number;
  width: number;
  height: number;
  colorSpace: string;
  filter: string;
  extension: "jpg" | "png";
  mimeType: "image/jpeg" | "image/png";
  bytes: Uint8Array;
};

export type PdfStructureReport = {
  pdfVersion: string;
  fileSizeBytes: number;
  pageCount: number;
  isEncrypted: boolean;
  isLinearized: boolean;
  isTagged: boolean;
  hasSignatures: boolean;
  metadata: {
    title: string;
    author: string;
    subject: string;
    creator: string;
    producer: string;
    keywords: string;
    creationDate: string;
    modificationDate: string;
  };
  pages: {
    pageNumber: number;
    widthPt: number;
    heightPt: number;
    rotation: number;
    paperLabel: string;
  }[];
  fonts: PdfFontInfo[];
  colorSpaces: PdfColorSpaceInfo[];
  annotations: PdfAnnotationInfo[];
  attachmentCount: number;
  attachmentNames: string[];
  imageCount: number;
  formFieldCount: number;
  formFieldNames: string[];
};

export function detectPdfHeaderFlags(bytes: Uint8Array): {
  pdfVersion: string;
  isLinearized: boolean;
  isEncryptedHeader: boolean;
} {
  const headLen = Math.min(bytes.length, 4096);
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, headLen));
  const versionMatch = head.match(/%PDF-(\d+\.\d+)/);
  const pdfVersion = versionMatch ? versionMatch[1] : "Unknown";
  const isLinearized = /\/Linearized\s+\d/.test(head);
  const tailStart = Math.max(0, bytes.length - 8192);
  const tail = new TextDecoder("latin1").decode(bytes.subarray(tailStart));
  const isEncryptedHeader = /\/Encrypt\b/.test(tail) || /\/Encrypt\b/.test(head);
  return { pdfVersion, isLinearized, isEncryptedHeader };
}

export function paperSizeLabel(widthPt: number, heightPt: number): string {
  const min = Math.min(widthPt, heightPt);
  const max = Math.max(widthPt, heightPt);
  const orient = widthPt >= heightPt ? "Landscape" : "Portrait";
  if (Math.abs(min - 595.28) < 10 && Math.abs(max - 841.89) < 10) return `A4 (${orient})`;
  if (Math.abs(min - 612) < 10 && Math.abs(max - 792) < 10) return `US Letter (${orient})`;
  if (Math.abs(min - 612) < 10 && Math.abs(max - 1008) < 10) return `US Legal (${orient})`;
  if (Math.abs(min - 841.89) < 10 && Math.abs(max - 1190.55) < 10) return `A3 (${orient})`;
  if (Math.abs(min - 419.53) < 10 && Math.abs(max - 595.28) < 10) return `A5 (${orient})`;
  if (Math.abs(widthPt - 960) < 15 && Math.abs(heightPt - 540) < 15) return "16:9 Slide";
  return `Custom (${orient})`;
}

function pdfStringValue(obj: unknown): string {
  if (obj instanceof PDFString) return obj.decodeText();
  if (obj instanceof PDFHexString) return obj.decodeText();
  if (obj instanceof PDFName) return obj.decodeText().replace(/^\//, "");
  return "";
}

function resolveColorSpaceName(doc: PDFDocument, csObj: unknown): string {
  const resolved = csObj instanceof PDFRef ? doc.context.lookup(csObj) : csObj;
  if (resolved instanceof PDFName) return resolved.decodeText().replace(/^\//, "");
  if (resolved instanceof PDFArray && resolved.size() > 0) {
    const first = doc.context.lookup(resolved.get(0));
    if (first instanceof PDFName) {
      const name = first.decodeText().replace(/^\//, "");
      if (name === "ICCBased" && resolved.size() > 1) {
        const profile = doc.context.lookup(resolved.get(1));
        if (profile instanceof PDFStream) {
          const n = profile.dict.get(PDFName.of("N"));
          if (n instanceof PDFNumber) {
            const comps = n.asNumber();
            return comps === 4 ? "ICCBased (CMYK)" : comps === 3 ? "ICCBased (RGB)" : comps === 1 ? "ICCBased (Gray)" : `ICCBased (${comps}ch)`;
          }
        }
      }
      return name;
    }
  }
  return "Unknown";
}

function decodeStreamBytes(stream: PDFStream): Uint8Array {
  if (stream instanceof PDFRawStream) {
    try {
      return decodePDFRawStream(stream).decode();
    } catch {
      return stream.getContents();
    }
  }
  return stream.getContents();
}

export function extractPdfAttachmentsFromDoc(doc: PDFDocument): PdfAttachmentInfo[] {
  const attachments: PdfAttachmentInfo[] = [];
  const seen = new Set<string>();

  const readFileSpec = (fsObj: unknown, fallbackName: string) => {
    const fs = fsObj instanceof PDFRef ? doc.context.lookup(fsObj) : fsObj;
    if (!(fs instanceof PDFDict)) return;
    const name =
      pdfStringValue(fs.get(PDFName.of("UF"))) ||
      pdfStringValue(fs.get(PDFName.of("F"))) ||
      fallbackName ||
      "attachment.bin";
    const description = pdfStringValue(fs.get(PDFName.of("Desc"))) || undefined;
    const ef = fs.lookup(PDFName.of("EF"));
    if (!(ef instanceof PDFDict)) return;
    const streamObj = ef.lookup(PDFName.of("UF")) || ef.lookup(PDFName.of("F"));
    if (!(streamObj instanceof PDFStream)) return;
    const bytes = decodeStreamBytes(streamObj);
    const subtype = streamObj.dict.get(PDFName.of("Subtype"));
    const mimeType =
      subtype instanceof PDFName
        ? subtype.decodeText().replace(/^\//, "").replace(/#2F/gi, "/")
        : "application/octet-stream";
    const dedupeKey = `${name}:${bytes.length}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    attachments.push({ name, mimeType, size: bytes.length, description, bytes });
  };

  const namesDict = doc.catalog.lookup(PDFName.of("Names"));
  if (namesDict instanceof PDFDict) {
    const embeddedFiles = namesDict.lookup(PDFName.of("EmbeddedFiles"));
    const walkNameTree = (node: unknown) => {
      const dict = node instanceof PDFRef ? doc.context.lookup(node) : node;
      if (!(dict instanceof PDFDict)) return;
      const namesArr = dict.lookup(PDFName.of("Names"));
      if (namesArr instanceof PDFArray) {
        for (let i = 0; i + 1 < namesArr.size(); i += 2) {
          const keyName = pdfStringValue(doc.context.lookup(namesArr.get(i)));
          readFileSpec(namesArr.get(i + 1), keyName);
        }
      }
      const kids = dict.lookup(PDFName.of("Kids"));
      if (kids instanceof PDFArray) {
        for (let i = 0; i < kids.size(); i++) walkNameTree(kids.get(i));
      }
    };
    walkNameTree(embeddedFiles);
  }

  for (const page of doc.getPages()) {
    const annots = page.node.lookup(PDFName.of("Annots"));
    if (!(annots instanceof PDFArray)) continue;
    for (let i = 0; i < annots.size(); i++) {
      const annot = doc.context.lookup(annots.get(i));
      if (!(annot instanceof PDFDict)) continue;
      const subtype = annot.get(PDFName.of("Subtype"));
      if (subtype instanceof PDFName && subtype.decodeText().replace(/^\//, "") === "FileAttachment") {
        readFileSpec(annot.get(PDFName.of("FS")), `annotation-attachment-${i + 1}`);
      }
    }
  }

  return attachments;
}

export async function extractPdfAttachments(bytes: Uint8Array): Promise<PdfAttachmentInfo[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  return extractPdfAttachmentsFromDoc(doc);
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(buf: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (let i = 0; i < buf.length; i++) {
    a = (a + buf[i]) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.length));
  view.setUint32(8 + data.length, crc, false);
  return out;
}

export function encodeRgbaToPng(width: number, height: number, rgba: Uint8Array): Uint8Array {
  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(rgba.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }

  const maxBlock = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / maxBlock));
  const zlib = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  zlib[0] = 0x78;
  zlib[1] = 0x01;
  let offset = 2;
  for (let i = 0; i < blockCount; i++) {
    const start = i * maxBlock;
    const end = Math.min(raw.length, start + maxBlock);
    const len = end - start;
    const isFinal = i === blockCount - 1 ? 1 : 0;
    zlib[offset++] = isFinal;
    zlib[offset++] = len & 0xff;
    zlib[offset++] = (len >>> 8) & 0xff;
    const nlen = (~len) & 0xffff;
    zlib[offset++] = nlen & 0xff;
    zlib[offset++] = (nlen >>> 8) & 0xff;
    zlib.set(raw.subarray(start, end), offset);
    offset += len;
  }
  const adler = adler32(raw);
  new DataView(zlib.buffer).setUint32(offset, adler, false);

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = pngChunk("IHDR", ihdr);
  const c2 = pngChunk("IDAT", zlib);
  const c3 = pngChunk("IEND", new Uint8Array(0));
  const png = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  let pos = 0;
  for (const part of [sig, c1, c2, c3]) {
    png.set(part, pos);
    pos += part.length;
  }
  return png;
}

function filterNameFromDict(doc: PDFDocument, dict: PDFDict): string {
  const filter = dict.lookup(PDFName.of("Filter"));
  if (filter instanceof PDFName) return filter.decodeText().replace(/^\//, "");
  if (filter instanceof PDFArray && filter.size() > 0) {
    const names: string[] = [];
    for (let i = 0; i < filter.size(); i++) {
      const f = doc.context.lookup(filter.get(i));
      if (f instanceof PDFName) names.push(f.decodeText().replace(/^\//, ""));
    }
    return names.join(" + ");
  }
  return "Raw";
}

export async function extractPdfImages(bytes: Uint8Array): Promise<PdfExtractedImage[]> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const results: PdfExtractedImage[] = [];
  const seenRefs = new Set<string>();

  doc.getPages().forEach((page, pageIdx) => {
    const resources = page.node.lookup(PDFName.of("Resources"));
    if (!(resources instanceof PDFDict)) return;
    const xobjects = resources.lookup(PDFName.of("XObject"));
    if (!(xobjects instanceof PDFDict)) return;

    for (const [key, val] of xobjects.entries()) {
      const refTag = val instanceof PDFRef ? val.toString() : `${pageIdx}:${key.decodeText()}`;
      if (seenRefs.has(refTag)) continue;
      const obj = val instanceof PDFRef ? doc.context.lookup(val) : val;
      if (!(obj instanceof PDFStream)) continue;
      const subtype = obj.dict.get(PDFName.of("Subtype"));
      if (!(subtype instanceof PDFName) || subtype.decodeText().replace(/^\//, "") !== "Image") continue;

      seenRefs.add(refTag);
      const wObj = obj.dict.get(PDFName.of("Width"));
      const hObj = obj.dict.get(PDFName.of("Height"));
      const width = wObj instanceof PDFNumber ? wObj.asNumber() : 0;
      const height = hObj instanceof PDFNumber ? hObj.asNumber() : 0;
      if (!width || !height) continue;

      const colorSpace = resolveColorSpaceName(doc, obj.dict.get(PDFName.of("ColorSpace")));
      const filter = filterNameFromDict(doc, obj.dict);
      const imgName = key.decodeText().replace(/^\//, "") || `image-${results.length + 1}`;

      if (filter.includes("DCTDecode")) {
        const jpegBytes = obj.getContents();
        results.push({
          id: `p${pageIdx + 1}-${imgName}-${results.length + 1}`,
          name: `page-${pageIdx + 1}-${imgName}.jpg`,
          page: pageIdx + 1,
          width,
          height,
          colorSpace,
          filter,
          extension: "jpg",
          mimeType: "image/jpeg",
          bytes: new Uint8Array(jpegBytes),
        });
      } else {
        const decoded = decodeStreamBytes(obj);
        const pixelCount = width * height;
        const rgba = new Uint8Array(pixelCount * 4);
        const smaskRef = obj.dict.get(PDFName.of("SMask"));
        let alphaBytes: Uint8Array | null = null;
        if (smaskRef) {
          const smaskObj = smaskRef instanceof PDFRef ? doc.context.lookup(smaskRef) : smaskRef;
          if (smaskObj instanceof PDFStream) alphaBytes = decodeStreamBytes(smaskObj);
        }

        if (decoded.length >= pixelCount * 4 && colorSpace.includes("CMYK")) {
          for (let i = 0; i < pixelCount; i++) {
            const c = decoded[i * 4] / 255;
            const m = decoded[i * 4 + 1] / 255;
            const y = decoded[i * 4 + 2] / 255;
            const k = decoded[i * 4 + 3] / 255;
            rgba[i * 4] = Math.round(255 * (1 - c) * (1 - k));
            rgba[i * 4 + 1] = Math.round(255 * (1 - m) * (1 - k));
            rgba[i * 4 + 2] = Math.round(255 * (1 - y) * (1 - k));
            rgba[i * 4 + 3] = alphaBytes && i < alphaBytes.length ? alphaBytes[i] : 255;
          }
        } else if (decoded.length >= pixelCount * 3) {
          for (let i = 0; i < pixelCount; i++) {
            rgba[i * 4] = decoded[i * 3];
            rgba[i * 4 + 1] = decoded[i * 3 + 1];
            rgba[i * 4 + 2] = decoded[i * 3 + 2];
            rgba[i * 4 + 3] = alphaBytes && i < alphaBytes.length ? alphaBytes[i] : 255;
          }
        } else if (decoded.length >= pixelCount) {
          for (let i = 0; i < pixelCount; i++) {
            const g = decoded[i];
            rgba[i * 4] = g;
            rgba[i * 4 + 1] = g;
            rgba[i * 4 + 2] = g;
            rgba[i * 4 + 3] = alphaBytes && i < alphaBytes.length ? alphaBytes[i] : 255;
          }
        } else {
          continue;
        }

        const pngBytes = encodeRgbaToPng(width, height, rgba);
        results.push({
          id: `p${pageIdx + 1}-${imgName}-${results.length + 1}`,
          name: `page-${pageIdx + 1}-${imgName}.png`,
          page: pageIdx + 1,
          width,
          height,
          colorSpace,
          filter,
          extension: "png",
          mimeType: "image/png",
          bytes: pngBytes,
        });
      }
    }
  });

  return results;
}

export async function inspectPdfStructure(bytes: Uint8Array): Promise<PdfStructureReport> {
  if (!bytes || bytes.length < 8) {
    throw new Error("The uploaded file is empty or too small to be a valid PDF.");
  }
  const headerFlags = detectPdfHeaderFlags(bytes);
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });

  const markInfo = doc.catalog.lookup(PDFName.of("MarkInfo"));
  let isTagged = false;
  if (markInfo instanceof PDFDict) {
    const marked = markInfo.get(PDFName.of("Marked"));
    if (marked && marked.toString() === "true") isTagged = true;
  }

  const fontMap = new Map<string, PdfFontInfo>();
  const colorSpaceMap = new Map<string, PdfColorSpaceInfo>();
  const annotations: PdfAnnotationInfo[] = [];
  let imageCount = 0;
  let hasSignatures = false;

  const trackColorSpace = (cs: string, pageNum: number) => {
    const existing = colorSpaceMap.get(cs);
    if (existing) {
      existing.count += 1;
      if (!existing.pages.includes(pageNum)) existing.pages.push(pageNum);
    } else {
      colorSpaceMap.set(cs, { colorSpace: cs, count: 1, pages: [pageNum] });
    }
  };

  const pagesInfo = doc.getPages().map((page, idx) => {
    const pageNumber = idx + 1;
    const size = page.getSize();
    const resources = page.node.lookup(PDFName.of("Resources"));
    if (resources instanceof PDFDict) {
      const fontDict = resources.lookup(PDFName.of("Font"));
      if (fontDict instanceof PDFDict) {
        for (const [, val] of fontDict.entries()) {
          const fObj = val instanceof PDFRef ? doc.context.lookup(val) : val;
          if (!(fObj instanceof PDFDict)) continue;
          const baseFont = pdfStringValue(fObj.get(PDFName.of("BaseFont"))) || "Unnamed Font";
          const subtype = pdfStringValue(fObj.get(PDFName.of("Subtype"))) || "Unknown";
          const encObj = fObj.get(PDFName.of("Encoding"));
          const encoding = encObj instanceof PDFName ? encObj.decodeText().replace(/^\//, "") : encObj ? "Custom" : "Standard";
          const descObj = fObj.lookup(PDFName.of("FontDescriptor"));
          let embedded = false;
          if (descObj instanceof PDFDict) {
            embedded = Boolean(
              descObj.get(PDFName.of("FontFile")) ||
                descObj.get(PDFName.of("FontFile2")) ||
                descObj.get(PDFName.of("FontFile3")),
            );
          }
          const descendants = fObj.lookup(PDFName.of("DescendantFonts"));
          if (!embedded && descendants instanceof PDFArray && descendants.size() > 0) {
            const firstDesc = doc.context.lookup(descendants.get(0));
            if (firstDesc instanceof PDFDict) {
              const cidDesc = firstDesc.lookup(PDFName.of("FontDescriptor"));
              if (cidDesc instanceof PDFDict) {
                embedded = Boolean(
                  cidDesc.get(PDFName.of("FontFile")) ||
                    cidDesc.get(PDFName.of("FontFile2")) ||
                    cidDesc.get(PDFName.of("FontFile3")),
                );
              }
            }
          }
          const key = `${baseFont}|${subtype}`;
          const existing = fontMap.get(key);
          if (existing) {
            if (!existing.pages.includes(pageNumber)) existing.pages.push(pageNumber);
          } else {
            fontMap.set(key, { name: baseFont, subtype, encoding, embedded, pages: [pageNumber] });
          }
        }
      }

      const csDict = resources.lookup(PDFName.of("ColorSpace"));
      if (csDict instanceof PDFDict) {
        for (const [, csVal] of csDict.entries()) {
          trackColorSpace(resolveColorSpaceName(doc, csVal), pageNumber);
        }
      }

      const xobjects = resources.lookup(PDFName.of("XObject"));
      if (xobjects instanceof PDFDict) {
        for (const [, val] of xobjects.entries()) {
          const obj = val instanceof PDFRef ? doc.context.lookup(val) : val;
          if (!(obj instanceof PDFStream)) continue;
          const subtype = obj.dict.get(PDFName.of("Subtype"));
          if (subtype instanceof PDFName && subtype.decodeText().replace(/^\//, "") === "Image") {
            imageCount += 1;
            trackColorSpace(resolveColorSpaceName(doc, obj.dict.get(PDFName.of("ColorSpace"))), pageNumber);
          }
        }
      }
    }

    const annots = page.node.lookup(PDFName.of("Annots"));
    if (annots instanceof PDFArray) {
      for (let i = 0; i < annots.size(); i++) {
        const annot = doc.context.lookup(annots.get(i));
        if (!(annot instanceof PDFDict)) continue;
        const subtype = pdfStringValue(annot.get(PDFName.of("Subtype"))) || "Annotation";
        const ft = pdfStringValue(annot.get(PDFName.of("FT")));
        if (ft === "Sig" || subtype === "Sig") hasSignatures = true;
        const contents = pdfStringValue(annot.get(PDFName.of("Contents"))) || undefined;
        annotations.push({ subtype, page: pageNumber, contents });
      }
    }

    return {
      pageNumber,
      widthPt: Number(size.width.toFixed(1)),
      heightPt: Number(size.height.toFixed(1)),
      rotation: page.getRotation().angle,
      paperLabel: paperSizeLabel(size.width, size.height),
    };
  });

  const attachments = extractPdfAttachmentsFromDoc(doc);
  let formFieldNames: string[] = [];
  try {
    const fields = doc.getForm().getFields();
    formFieldNames = fields.map((f) => f.getName());
    for (const f of fields) {
      const ft = f.acroField.dict.get(PDFName.of("FT"));
      if (ft instanceof PDFName && ft.decodeText().replace(/^\//, "") === "Sig") hasSignatures = true;
    }
  } catch {
    formFieldNames = [];
  }

  const fmtDate = (d: Date | undefined) => (d && !Number.isNaN(d.getTime()) ? d.toISOString() : "(none)");

  return {
    pdfVersion: headerFlags.pdfVersion,
    fileSizeBytes: bytes.length,
    pageCount: doc.getPageCount(),
    isEncrypted: doc.isEncrypted || headerFlags.isEncryptedHeader,
    isLinearized: headerFlags.isLinearized,
    isTagged,
    hasSignatures,
    metadata: {
      title: doc.getTitle() || "(none)",
      author: doc.getAuthor() || "(none)",
      subject: doc.getSubject() || "(none)",
      creator: doc.getCreator() || "(none)",
      producer: doc.getProducer() || "(none)",
      keywords: doc.getKeywords() || "(none)",
      creationDate: fmtDate(doc.getCreationDate()),
      modificationDate: fmtDate(doc.getModificationDate()),
    },
    pages: pagesInfo,
    fonts: [...fontMap.values()],
    colorSpaces: [...colorSpaceMap.values()],
    annotations,
    attachmentCount: attachments.length,
    attachmentNames: attachments.map((a) => a.name),
    imageCount,
    formFieldCount: formFieldNames.length,
    formFieldNames,
  };
}
