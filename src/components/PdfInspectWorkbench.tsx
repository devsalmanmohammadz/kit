"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  FileSearch,
  Image as ImageIcon,
  LoaderCircle,
  Paperclip,
  RotateCcw,
  Sparkles,
  Upload,
} from "lucide-react";
import type { Tool } from "@/lib/tools";
import { createSamplePdf } from "@/lib/engines/pdf-sample";
import {
  extractPdfAttachments,
  extractPdfImages,
  inspectPdfStructure,
  type PdfAttachmentInfo,
  type PdfExtractedImage,
  type PdfStructureReport,
} from "@/lib/engines/pdf-inspect";

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function PdfInspectWorkbench({ tool }: { tool: Tool }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<PdfStructureReport | null>(null);
  const [attachments, setAttachments] = useState<PdfAttachmentInfo[]>([]);
  const [images, setImages] = useState<PdfExtractedImage[]>([]);
  const [copied, setCopied] = useState(false);

  const imageUrls = useMemo(() => {
    return images.map((img) => ({
      id: img.id,
      url: URL.createObjectURL(new Blob([new Uint8Array(img.bytes)], { type: img.mimeType })),
    }));
  }, [images]);

  useEffect(() => {
    return () => {
      imageUrls.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [imageUrls]);

  const analyzeBytes = async (bytes: Uint8Array, name: string) => {
    setLoading(true);
    setError("");
    setFileName(name);
    setReport(null);
    setAttachments([]);
    setImages([]);
    try {
      const struct = await inspectPdfStructure(bytes);
      setReport(struct);
      if (tool.slug === "pdf-attachments" || tool.slug === "pdf-structure") {
        setAttachments(await extractPdfAttachments(bytes));
      }
      if (tool.slug === "pdf-images" || tool.slug === "pdf-structure") {
        setImages(await extractPdfImages(bytes));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to inspect PDF file.");
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Please select a valid PDF file.");
      return;
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    await analyzeBytes(bytes, file.name);
  };

  const loadSample = async () => {
    setLoading(true);
    setError("");
    try {
      const bytes = await createSamplePdf("primary");
      await analyzeBytes(bytes, "sample-quarterly-report.pdf");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create sample PDF.");
      setLoading(false);
    }
  };

  const reset = () => {
    setFileName("");
    setReport(null);
    setAttachments([]);
    setImages([]);
    setError("");
  };

  const copyJsonReport = async () => {
    if (!report) return;
    await navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const downloadAllImagesZip = async () => {
    if (!images.length) return;
    const zip = new JSZip();
    images.forEach((img) => zip.file(img.name, img.bytes));
    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(blob, `${(fileName || "pdf").replace(/\.pdf$/i, "")}-images.zip`);
  };

  const downloadAllAttachmentsZip = async () => {
    if (!attachments.length) return;
    const zip = new JSZip();
    attachments.forEach((att) => zip.file(att.name, att.bytes));
    const blob = await zip.generateAsync({ type: "blob" });
    downloadBlob(blob, `${(fileName || "pdf").replace(/\.pdf$/i, "")}-attachments.zip`);
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSearch size={17} className="text-zinc-500" />
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {fileName || "Select a PDF to inspect"}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadSample}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Sparkles size={13} /> Load Sample PDF
            </button>
            {report && (
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
              >
                <RotateCcw size={13} /> Reset
              </button>
            )}
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={(e) => handleFileChange(e.target.files?.[0])}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFileChange(e.dataTransfer.files?.[0]);
          }}
          className="flex h-28 w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 text-zinc-600 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
        >
          {loading ? (
            <LoaderCircle size={22} className="animate-spin text-zinc-500" />
          ) : (
            <Upload size={20} />
          )}
          <span className="mt-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {loading ? "Inspecting PDF locally..." : "Drop a PDF file here or click to browse"}
          </span>
          <span className="mt-0.5 text-xs text-zinc-500">
            100% browser-local binary & dictionary inspection — zero server uploads
          </span>
        </button>

        {error && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
          </p>
        )}
      </div>

      {report && (
        <div className="space-y-6 p-5 sm:p-6">
          {/* Top Metric Summary */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">PDF Version</div>
              <div className="mt-1 font-mono text-lg font-bold text-zinc-900 dark:text-zinc-100">
                PDF {report.pdfVersion}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Pages & Size</div>
              <div className="mt-1 font-mono text-lg font-bold text-zinc-900 dark:text-zinc-100">
                {report.pageCount} pg · {formatBytes(report.fileSizeBytes)}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Fonts / Images</div>
              <div className="mt-1 font-mono text-lg font-bold text-zinc-900 dark:text-zinc-100">
                {report.fonts.length} / {report.imageCount}
              </div>
            </div>
            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">Attachments / Forms</div>
              <div className="mt-1 font-mono text-lg font-bold text-zinc-900 dark:text-zinc-100">
                {report.attachmentCount} / {report.formFieldCount}
              </div>
            </div>
          </div>

          {/* PDF Version & Compliance Flags */}
          {(tool.slug === "pdf-version" || tool.slug === "pdf-structure") && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Version, Header Flags & Document Metadata
                </h3>
                <button
                  type="button"
                  onClick={copyJsonReport}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? "Copied JSON" : "Copy JSON Report"}
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-4">
                {[
                  ["Encrypted", report.isEncrypted ? "Yes" : "No"],
                  ["Fast Web View (Linearized)", report.isLinearized ? "Yes" : "No"],
                  ["Tagged Accessibility", report.isTagged ? "Yes" : "No"],
                  ["Digital Signatures", report.hasSignatures ? "Detected" : "None"],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-800"
                  >
                    <span className="text-zinc-500">{label}</span>
                    <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">{value}</span>
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {Object.entries(report.metadata).map(([k, v]) => (
                      <tr key={k}>
                        <th className="w-40 bg-zinc-50 px-3 py-2 font-semibold capitalize text-zinc-600 dark:bg-zinc-950 dark:text-zinc-400">
                          {k.replace(/([A-Z])/g, " $1")}
                        </th>
                        <td className="px-3 py-2 font-mono text-zinc-800 dark:text-zinc-200">{v}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Fonts Table */}
          {(tool.slug === "pdf-fonts" || tool.slug === "pdf-structure") && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Font Resources ({report.fonts.length})
              </h3>
              {report.fonts.length === 0 ? (
                <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
                  No font resource dictionaries were found on any page.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Font Name</th>
                        <th className="px-3 py-2 font-semibold">Subtype</th>
                        <th className="px-3 py-2 font-semibold">Encoding</th>
                        <th className="px-3 py-2 font-semibold">Embedded</th>
                        <th className="px-3 py-2 font-semibold">Pages</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {report.fonts.map((f, idx) => (
                        <tr key={`${f.name}-${idx}`}>
                          <td className="px-3 py-2 font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                            {f.name}
                          </td>
                          <td className="px-3 py-2">{f.subtype}</td>
                          <td className="px-3 py-2 font-mono">{f.encoding}</td>
                          <td className="px-3 py-2">{f.embedded ? "Embedded" : "Standard / External"}</td>
                          <td className="px-3 py-2 font-mono">{f.pages.join(", ")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Color Spaces */}
          {(tool.slug === "pdf-color-space" || tool.slug === "pdf-structure") && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Detected Color Spaces ({report.colorSpaces.length})
              </h3>
              {report.colorSpaces.length === 0 ? (
                <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
                  Only default DeviceRGB/DeviceGray operators were detected (no explicit ColorSpace resource entries).
                </p>
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {report.colorSpaces.map((cs) => (
                    <div
                      key={cs.colorSpace}
                      className="flex items-center justify-between rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      <div>
                        <div className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100">
                          {cs.colorSpace}
                        </div>
                        <div className="mt-0.5 text-zinc-500">Pages: {cs.pages.join(", ")}</div>
                      </div>
                      <span className="rounded-md bg-zinc-200 px-2 py-0.5 font-mono font-semibold text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                        {cs.count} ref{cs.count === 1 ? "" : "s"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Embedded Attachments */}
          {(tool.slug === "pdf-attachments" || tool.slug === "pdf-structure") && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  <Paperclip size={15} /> Embedded Attachments ({attachments.length})
                </h3>
                {attachments.length > 1 && (
                  <button
                    type="button"
                    onClick={downloadAllAttachmentsZip}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
                  >
                    <Download size={13} /> Download All (ZIP)
                  </button>
                )}
              </div>
              {attachments.length === 0 ? (
                <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
                  No embedded file attachments found in this PDF. Try &ldquo;Load Sample PDF&rdquo; to test extraction with an embedded file.
                </p>
              ) : (
                <div className="space-y-2">
                  {attachments.map((att, idx) => (
                    <div
                      key={`${att.name}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 px-4 py-3 text-xs dark:border-zinc-800"
                    >
                      <div>
                        <div className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">{att.name}</div>
                        <div className="mt-0.5 text-zinc-500">
                          {att.mimeType} · {formatBytes(att.size)}
                          {att.description ? ` · ${att.description}` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlob(new Blob([new Uint8Array(att.bytes)], { type: att.mimeType }), att.name)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                      >
                        <Download size={13} /> Extract
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Extracted Embedded Images */}
          {(tool.slug === "pdf-images" || tool.slug === "pdf-structure") && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  <ImageIcon size={15} /> Embedded XObject Images ({images.length})
                </h3>
                {images.length > 0 && (
                  <button
                    type="button"
                    onClick={downloadAllImagesZip}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950"
                  >
                    <Download size={13} /> Download All ({images.length}) as ZIP
                  </button>
                )}
              </div>
              {images.length === 0 ? (
                <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
                  No extractable raster XObject images found in this PDF.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {images.map((img) => {
                    const previewUrl = imageUrls.find((u) => u.id === img.id)?.url;
                    return (
                      <div
                        key={img.id}
                        className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950"
                      >
                        <div className="flex h-32 items-center justify-center overflow-hidden rounded-lg border border-zinc-200 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
                          {previewUrl && (
                            <img
                              src={previewUrl}
                              alt={img.name}
                              className="max-h-full max-w-full object-contain"
                            />
                          )}
                        </div>
                        <div className="mt-2.5 text-xs">
                          <div className="truncate font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                            {img.name}
                          </div>
                          <div className="mt-0.5 text-zinc-500">
                            Page {img.page} · {img.width}×{img.height}px · {img.colorSpace} · {formatBytes(img.bytes.length)}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              downloadBlob(new Blob([new Uint8Array(img.bytes)], { type: img.mimeType }), img.name)
                            }
                            className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white py-1.5 font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                          >
                            <Download size={13} /> Download {img.extension.toUpperCase()}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Page Geometry Table */}
          {tool.slug === "pdf-structure" && (
            <div className="space-y-2.5">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Page Geometry ({report.pages.length} pages)
              </h3>
              <div className="overflow-x-auto rounded-xl border border-zinc-200 dark:border-zinc-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Page</th>
                      <th className="px-3 py-2 font-semibold">Dimensions (pt)</th>
                      <th className="px-3 py-2 font-semibold">Paper Format</th>
                      <th className="px-3 py-2 font-semibold">Rotation</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {report.pages.map((p) => (
                      <tr key={p.pageNumber}>
                        <td className="px-3 py-2 font-mono font-semibold">{p.pageNumber}</td>
                        <td className="px-3 py-2 font-mono">
                          {p.widthPt} × {p.heightPt}
                        </td>
                        <td className="px-3 py-2">{p.paperLabel}</td>
                        <td className="px-3 py-2 font-mono">{p.rotation}°</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
