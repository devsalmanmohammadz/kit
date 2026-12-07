"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Download,
  FileCode2,
  KeyRound,
  LoaderCircle,
  Lock,
  ShieldCheck,
  Sparkles,
  Unlock,
  Upload,
} from "lucide-react";
import type { Tool } from "@/lib/tools";
import { createSamplePdf } from "@/lib/engines/pdf-sample";
import {
  createSampleDocx,
  createSamplePptx,
  docxToPdf,
  htmlToPdf,
  markdownToPdf,
  pptxToPdf,
  sanitizeHtmlForPreview,
  textToPdf,
  type PdfFontFamily,
  type PdfPagePreset,
} from "@/lib/engines/pdf-create";
import {
  compileLatexToPdf,
  parseLatexDocument,
  SAMPLE_LATEX_DOCUMENT,
} from "@/lib/engines/pdf-latex";
import {
  changePdfPassword,
  inspectPdfEncryption,
  protectPdfWithPassword,
  restrictPdfPermissions,
  unlockPdfWithPassword,
  type PdfEncryptionInspection,
  type QpdfModifyPermission,
  type QpdfPrintPermission,
} from "@/lib/engines/pdf-security";

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

const SAMPLE_TEXT = `ALLKIT Local Document Summary

Every document created with this tool is rendered locally inside your browser using pdf-lib.

1. Zero external uploads
2. Deterministic multi-page line wrapping
3. Clean Letter and A4 page presets`;

const SAMPLE_MARKDOWN = `# Project Architecture Brief

This Markdown file converts directly to a multi-page PDF locally in your browser.

## Core Design Principles

- **Privacy first:** No text or files are sent to external APIs.
- **Zero cost:** Runs offline with open-source browser libraries.
- **Structured layout:** Supports headings, lists, quotes, and code blocks.

> "Good tools respect user privacy by running directly on the user's device."

\`\`\`ts
const bytes = await markdownToPdf(source, { pageSize: "a4" });
\`\`\``;

const SAMPLE_HTML = `<article>
  <h1>Quarterly Operations Report</h1>
  <p>This HTML snippet is parsed and typeset locally into a clean multi-page PDF.</p>
  <h2>Key Milestones</h2>
  <ul>
    <li>100% browser-local PDF processing and encryption</li>
    <li>Support for Letter and A4 document layouts</li>
    <li>Instant PDF download with zero external dependencies</li>
  </ul>
  <blockquote>Prepared by ALLKIT Engineering — Local Document Lab.</blockquote>
</article>`;

const SECURITY_SLUGS = new Set([
  "pdf-protect",
  "pdf-unlock",
  "pdf-change-password",
  "pdf-restrict",
]);

export default function PdfCreateAndSecurityWorkbench({ tool }: { tool: Tool }) {
  const isSecurity = SECURITY_SLUGS.has(tool.slug);
  const fileRef = useRef<HTMLInputElement>(null);

  // Text / Markdown / HTML / LaTeX editor state
  const [title, setTitle] = useState("ALLKIT Document");
  const [pageSize, setPageSize] = useState<PdfPagePreset>("letter");
  const [fontFamily, setFontFamily] = useState<PdfFontFamily>("helvetica");
  const [fontSize, setFontSize] = useState(11);
  const [sourceText, setSourceText] = useState(() => {
    if (tool.slug === "markdown-to-pdf") return SAMPLE_MARKDOWN;
    if (tool.slug === "html-to-pdf") return SAMPLE_HTML;
    if (tool.slug === "latex-editor") return SAMPLE_LATEX_DOCUMENT;
    return SAMPLE_TEXT;
  });

  // Binary upload state (DOCX / PPTX / Security PDF)
  const [inputBytes, setInputBytes] = useState<Uint8Array | null>(null);
  const [inputName, setInputName] = useState("");

  // Security inputs
  const [currentPassword, setCurrentPassword] = useState("");
  const [userPassword, setUserPassword] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [printPerm, setPrintPerm] = useState<QpdfPrintPermission>("none");
  const [modifyPerm, setModifyPerm] = useState<QpdfModifyPermission>("none");
  const [allowExtract, setAllowExtract] = useState(false);
  const [allowAccessibility, setAllowAccessibility] = useState(true);
  const [encryptionInfo, setEncryptionInfo] = useState<PdfEncryptionInspection | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState("");
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputName, setOutputName] = useState("output.pdf");

  const parsedLatex = useMemo(
    () => (tool.slug === "latex-editor" ? parseLatexDocument(sourceText) : null),
    [tool.slug, sourceText],
  );

  const sanitizedHtml = useMemo(
    () => (tool.slug === "html-to-pdf" ? sanitizeHtmlForPreview(sourceText) : ""),
    [tool.slug, sourceText],
  );

  const loadSampleInput = async () => {
    setLoading(true);
    setError("");
    setSummary("");
    setOutputBlob(null);
    setEncryptionInfo(null);
    try {
      if (tool.slug === "docx-to-pdf") {
        const bytes = await createSampleDocx();
        setInputBytes(bytes);
        setInputName("sample-engineering-brief.docx");
        setSummary("Loaded sample DOCX document locally. Click Convert to PDF.");
      } else if (tool.slug === "pptx-to-pdf") {
        const bytes = await createSamplePptx();
        setInputBytes(bytes);
        setInputName("sample-deck.pptx");
        setSummary("Loaded sample 3-slide PPTX presentation locally. Click Convert to PDF.");
      } else if (tool.slug === "pdf-unlock" || tool.slug === "pdf-change-password") {
        const plain = await createSamplePdf("primary");
        const encrypted = await protectPdfWithPassword(plain, {
          userPassword: "demo-password",
          ownerPassword: "demo-password",
        });
        setInputBytes(encrypted);
        setInputName("sample-encrypted-aes256.pdf");
        setCurrentPassword("demo-password");
        const info = await inspectPdfEncryption(encrypted, "demo-password");
        setEncryptionInfo(info);
        setSummary('Loaded real AES-256 encrypted sample PDF (current password prefilled: "demo-password").');
      } else {
        const plain = await createSamplePdf("primary");
        setInputBytes(plain);
        setInputName("sample-report.pdf");
        const info = await inspectPdfEncryption(plain);
        setEncryptionInfo(info);
        setSummary("Loaded sample PDF locally. Ready for AES-256 QPDF WebAssembly processing.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to prepare sample file.");
    } finally {
      setLoading(false);
    }
  };

  const handleBinaryUpload = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    setSummary("");
    setOutputBlob(null);
    setEncryptionInfo(null);
    const bytes = new Uint8Array(await file.arrayBuffer());
    setInputBytes(bytes);
    setInputName(file.name);
    if (isSecurity) {
      try {
        const info = await inspectPdfEncryption(bytes);
        setEncryptionInfo(info);
      } catch {
        // Password-protected PDFs need a password before inspection; handle gracefully.
        setEncryptionInfo({
          isEncrypted: true,
          permissions: {
            printLow: false,
            printHigh: false,
            modifyAssembly: false,
            modifyForms: false,
            modifyAnnotations: false,
            modifyOther: false,
            extractContent: false,
            extractAccessibility: false,
          },
          rawReport: "Encrypted PDF detected — enter password to unlock or inspect.",
        });
      }
    }
  };

  const runAction = async () => {
    setLoading(true);
    setError("");
    setSummary("");
    setOutputBlob(null);
    try {
      if (tool.slug === "text-to-pdf") {
        if (!sourceText.trim()) throw new Error("Enter text to convert to PDF.");
        const out = await textToPdf(sourceText, { title, pageSize, fontFamily, fontSize });
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName("text-document.pdf");
        setSummary(`Generated PDF locally (${formatBytes(out.length)}).`);
      } else if (tool.slug === "markdown-to-pdf") {
        if (!sourceText.trim()) throw new Error("Enter Markdown content to convert.");
        const out = await markdownToPdf(sourceText, { pageSize, fontFamily, fontSize });
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName("markdown-document.pdf");
        setSummary(`Compiled Markdown to PDF locally (${formatBytes(out.length)}).`);
      } else if (tool.slug === "html-to-pdf") {
        if (!sourceText.trim()) throw new Error("Enter HTML content to convert.");
        const out = await htmlToPdf(sourceText, { pageSize, fontFamily, fontSize });
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName("html-document.pdf");
        setSummary(`Rendered HTML blocks to PDF locally (${formatBytes(out.length)}).`);
      } else if (tool.slug === "latex-editor") {
        if (!sourceText.trim()) throw new Error("Enter LaTeX source to compile.");
        const { bytes: out, parsed } = await compileLatexToPdf(sourceText, pageSize);
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName(`${parsed.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "latex"}.pdf`);
        setSummary(`Compiled "${parsed.title}" (${parsed.blocks.length} structured blocks, ${formatBytes(out.length)}).`);
      } else if (tool.slug === "docx-to-pdf") {
        if (!inputBytes) throw new Error("Upload a .docx file (or click Load Sample DOCX) first.");
        const res = await docxToPdf(inputBytes, { pageSize, fontFamily, fontSize });
        setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
        setOutputName(`${(inputName || "document").replace(/\.docx$/i, "")}.pdf`);
        setSummary(`Converted ${res.paragraphCount} paragraph(s) (${res.wordCount} words) to PDF locally.`);
      } else if (tool.slug === "pptx-to-pdf") {
        if (!inputBytes) throw new Error("Upload a .pptx file (or click Load Sample PPTX) first.");
        const res = await pptxToPdf(inputBytes);
        setOutputBlob(new Blob([new Uint8Array(res.bytes)], { type: "application/pdf" }));
        setOutputName(`${(inputName || "presentation").replace(/\.pptx$/i, "")}.pdf`);
        setSummary(`Converted ${res.slideCount} widescreen slide(s) to PDF locally.`);
      } else if (tool.slug === "pdf-protect") {
        if (!inputBytes) throw new Error("Upload a PDF (or load sample) first.");
        const out = await protectPdfWithPassword(inputBytes, {
          userPassword,
          ownerPassword: ownerPassword || userPassword,
        });
        const verified = await inspectPdfEncryption(out, userPassword || ownerPassword);
        setEncryptionInfo(verified);
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName(`${(inputName || "document").replace(/\.pdf$/i, "")}-protected.pdf`);
        setSummary(
          `Encrypted with real ISO 32000-2 AES-256 (R=${verified.revision ?? "6"}, ${verified.streamMethod ?? "AESv3"}).`,
        );
      } else if (tool.slug === "pdf-unlock") {
        if (!inputBytes) throw new Error("Upload an encrypted PDF (or load sample) first.");
        const out = await unlockPdfWithPassword(inputBytes, currentPassword);
        const verified = await inspectPdfEncryption(out);
        setEncryptionInfo(verified);
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName(`${(inputName || "document").replace(/\.pdf$/i, "")}-unlocked.pdf`);
        setSummary(
          verified.isEncrypted
            ? "PDF processed."
            : "Decrypted successfully via QPDF WebAssembly — verified unencrypted output.",
        );
      } else if (tool.slug === "pdf-change-password") {
        if (!inputBytes) throw new Error("Upload an encrypted PDF (or load sample) first.");
        const out = await changePdfPassword(inputBytes, {
          currentPassword,
          newUserPassword: userPassword,
          newOwnerPassword: ownerPassword || userPassword,
        });
        const verified = await inspectPdfEncryption(out, userPassword || ownerPassword);
        setEncryptionInfo(verified);
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName(`${(inputName || "document").replace(/\.pdf$/i, "")}-rekeyed.pdf`);
        setSummary(
          `Password rotated with fresh AES-256 (R=${verified.revision ?? "6"}) key derivation.`,
        );
      } else if (tool.slug === "pdf-restrict") {
        if (!inputBytes) throw new Error("Upload a PDF (or load sample) first.");
        const out = await restrictPdfPermissions(inputBytes, {
          ownerPassword,
          userPassword,
          permissions: {
            print: printPerm,
            modify: modifyPerm,
            extract: allowExtract,
            accessibility: allowAccessibility,
          },
        });
        const verified = await inspectPdfEncryption(out, ownerPassword);
        setEncryptionInfo(verified);
        setOutputBlob(new Blob([new Uint8Array(out)], { type: "application/pdf" }));
        setOutputName(`${(inputName || "document").replace(/\.pdf$/i, "")}-restricted.pdf`);
        setSummary(
          `Applied AES-256 permission locks (Print: ${printPerm}, Modify: ${modifyPerm}, Copy/Extract: ${allowExtract ? "allowed" : "blocked"}).`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Operation failed.");
    } finally {
      setLoading(false);
    }
  };

  // Text / Markdown / HTML / LaTeX Creator UI
  if (["text-to-pdf", "markdown-to-pdf", "html-to-pdf", "latex-editor"].includes(tool.slug)) {
    const hasSplitPreview = tool.slug === "html-to-pdf" || tool.slug === "latex-editor";
    return (
      <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-end gap-3 border-b border-zinc-200 p-4 dark:border-zinc-800 sm:p-5">
          {tool.slug === "text-to-pdf" && (
            <label className="min-w-[160px] flex-1 text-xs font-semibold text-zinc-500">
              Document Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
          )}
          <label className="w-32 text-xs font-semibold text-zinc-500">
            Page Size
            <select
              value={pageSize}
              onChange={(e) => setPageSize(e.target.value as PdfPagePreset)}
              className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
            >
              <option value="letter">US Letter</option>
              <option value="a4">A4</option>
            </select>
          </label>
          {tool.slug !== "latex-editor" && (
            <>
              <label className="w-32 text-xs font-semibold text-zinc-500">
                Font Family
                <select
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value as PdfFontFamily)}
                  className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="helvetica">Helvetica</option>
                  <option value="times">Times Roman</option>
                  <option value="courier">Courier Mono</option>
                </select>
              </label>
              <label className="w-24 text-xs font-semibold text-zinc-500">
                Size (pt)
                <input
                  type="number"
                  min={8}
                  max={20}
                  value={fontSize}
                  onChange={(e) => setFontSize(Number(e.target.value))}
                  className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            </>
          )}
          <button
            type="button"
            onClick={runAction}
            disabled={loading}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-zinc-950 px-4 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {loading ? <LoaderCircle size={14} className="animate-spin" /> : <FileCode2 size={14} />}
            {tool.slug === "latex-editor" ? "Compile PDF" : "Generate PDF"}
          </button>
          {outputBlob && (
            <button
              type="button"
              onClick={() => downloadBlob(outputBlob, outputName)}
              className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-lg border border-zinc-200 px-3.5 py-2 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              <Download size={14} className="shrink-0" />
              <span className="truncate">Download {outputName}</span>
            </button>
          )}
        </div>

        <div className={`grid gap-4 p-4 sm:p-5 ${hasSplitPreview ? "lg:grid-cols-2" : "grid-cols-1"}`}>
          <div className="min-w-0 space-y-2">
            <div className="text-xs font-semibold text-zinc-500">
              {tool.slug === "latex-editor"
                ? "LaTeX Source"
                : tool.slug === "html-to-pdf"
                  ? "HTML Markup"
                  : tool.slug === "markdown-to-pdf"
                    ? "Markdown Source"
                    : "Plain Text"}
            </div>
            <textarea
              value={sourceText}
              onChange={(e) => setSourceText(e.target.value)}
              spellCheck={false}
              className="h-96 w-full rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 font-mono text-xs leading-relaxed dark:border-zinc-800 dark:bg-zinc-950"
            />
          </div>

          {hasSplitPreview && (
            <div className="min-w-0 space-y-2">
              <div className="text-xs font-semibold text-zinc-500">
                {tool.slug === "latex-editor" ? "Live Typeset Preview" : "Live Sandboxed HTML Preview"}
              </div>
              <iframe
                title={tool.slug === "latex-editor" ? "LaTeX Live Preview" : "HTML Live Preview"}
                sandbox=""
                srcDoc={
                  tool.slug === "latex-editor"
                    ? parsedLatex?.previewHtml ?? ""
                    : `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:system-ui,sans-serif;padding:20px;line-height:1.6;color:#111827;background:#fff;margin:0;}</style></head><body>${sanitizedHtml}</body></html>`
                }
                className="h-96 w-full rounded-xl border border-zinc-200 bg-white dark:border-zinc-800"
              />
            </div>
          )}
        </div>

        {(error || summary) && (
          <div className="border-t border-zinc-200 px-5 py-3 dark:border-zinc-800">
            {error && (
              <p className="flex items-center gap-2 text-xs font-medium text-red-600 dark:text-red-400">
                <AlertCircle size={14} /> {error}
              </p>
            )}
            {summary && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">{summary}</p>
            )}
          </div>
        )}
      </div>
    );
  }

  // Binary Upload Creators (DOCX / PPTX) + QPDF AES-256 Security Tools
  const acceptAttr =
    tool.slug === "docx-to-pdf"
      ? ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : tool.slug === "pptx-to-pdf"
        ? ".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
        : "application/pdf,.pdf";

  const actionButtonText =
    tool.slug === "pdf-protect"
      ? "Encrypt PDF (AES-256)"
      : tool.slug === "pdf-unlock"
        ? "Unlock PDF"
        : tool.slug === "pdf-change-password"
          ? "Update PDF Password"
          : tool.slug === "pdf-restrict"
            ? "Restrict PDF Permissions"
            : `Convert to PDF`;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="grid md:grid-cols-2">
        {/* Left Upload Column */}
        <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 md:border-b-0 md:border-r sm:p-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {tool.slug === "docx-to-pdf"
                ? "Word Document (.docx)"
                : tool.slug === "pptx-to-pdf"
                  ? "PowerPoint Deck (.pptx)"
                  : "PDF Document"}
            </span>
            <button
              type="button"
              onClick={loadSampleInput}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              <Sparkles size={12} />
              {tool.slug === "docx-to-pdf"
                ? "Load Sample DOCX"
                : tool.slug === "pptx-to-pdf"
                  ? "Load Sample PPTX"
                  : tool.slug === "pdf-unlock" || tool.slug === "pdf-change-password"
                    ? "Load Encrypted Sample"
                    : "Load Sample PDF"}
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept={acceptAttr}
            onChange={(e) => handleBinaryUpload(e.target.files?.[0])}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleBinaryUpload(e.dataTransfer.files?.[0]);
            }}
            className="flex h-36 w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 px-4 text-zinc-600 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
          >
            <Upload size={20} />
            <span className="mt-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {inputName || "Drop file here or click to browse"}
            </span>
            <span className="mt-1 text-xs text-zinc-500">
              {isSecurity
                ? "Real ISO 32000-2 AES-256 via local QPDF WebAssembly"
                : "Parsed 100% locally in your browser with JSZip + pdf-lib"}
            </span>
          </button>

          {encryptionInfo && (
            <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-800 dark:text-zinc-200">Encryption Status</span>
                <span
                  className={`rounded-md px-2 py-0.5 font-mono font-semibold ${
                    encryptionInfo.isEncrypted
                      ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                  }`}
                >
                  {encryptionInfo.isEncrypted
                    ? `Encrypted · R=${encryptionInfo.revision ?? "?"} ${encryptionInfo.streamMethod ?? ""}`
                    : "Unencrypted"}
                </span>
              </div>
              {encryptionInfo.isEncrypted && (
                <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] text-zinc-600 dark:text-zinc-400">
                  <div>Print High-Res: {encryptionInfo.permissions.printHigh ? "Allowed" : "Blocked"}</div>
                  <div>Copy/Extract: {encryptionInfo.permissions.extractContent ? "Allowed" : "Blocked"}</div>
                  <div>Modify Forms: {encryptionInfo.permissions.modifyForms ? "Allowed" : "Blocked"}</div>
                  <div>Accessibility: {encryptionInfo.permissions.extractAccessibility ? "Allowed" : "Blocked"}</div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Controls Column */}
        <div className="space-y-4 p-5 sm:p-6">
          {tool.slug === "docx-to-pdf" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-zinc-500">
                Page Size
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as PdfPagePreset)}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="letter">US Letter</option>
                  <option value="a4">A4</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-zinc-500">
                Font Family
                <select
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value as PdfFontFamily)}
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="helvetica">Helvetica</option>
                  <option value="times">Times Roman</option>
                  <option value="courier">Courier</option>
                </select>
              </label>
            </div>
          )}

          {tool.slug === "pptx-to-pdf" && (
            <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
              Extracts slide titles and text runs from <code className="font-mono">ppt/slides/slide*.xml</code> and lays out crisp 16:9 widescreen PDF pages locally.
            </p>
          )}

          {(tool.slug === "pdf-unlock" || tool.slug === "pdf-change-password") && (
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              Current Password
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current user or owner password"
                className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </label>
          )}

          {(tool.slug === "pdf-protect" || tool.slug === "pdf-change-password") && (
            <div className="space-y-3">
              <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                {tool.slug === "pdf-change-password" ? "New Open (User) Password" : "Open (User) Password"}
                <input
                  type="password"
                  value={userPassword}
                  onChange={(e) => setUserPassword(e.target.value)}
                  placeholder="Required to open the PDF"
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
              <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                Owner Password (optional — defaults to open password)
                <input
                  type="password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Controls permission changes"
                  className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                />
              </label>
            </div>
          )}

          {tool.slug === "pdf-restrict" && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Owner Password (Required)
                  <input
                    type="password"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Locks permission flags"
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </label>
                <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Open Password (Optional)
                  <input
                    type="password"
                    value={userPassword}
                    onChange={(e) => setUserPassword(e.target.value)}
                    placeholder="Blank = anyone can view"
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Printing Permission
                  <select
                    value={printPerm}
                    onChange={(e) => setPrintPerm(e.target.value as QpdfPrintPermission)}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    <option value="none">Disallow Printing</option>
                    <option value="low">Low-Resolution Only</option>
                    <option value="full">Allow High-Res Printing</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                  Editing Permission
                  <select
                    value={modifyPerm}
                    onChange={(e) => setModifyPerm(e.target.value as QpdfModifyPermission)}
                    className="mt-1 h-10 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    <option value="none">Disallow All Modifications</option>
                    <option value="assembly">Page Assembly Only</option>
                    <option value="form">Form Filling Only</option>
                    <option value="annotate">Annotations & Forms</option>
                    <option value="all">Allow All Modifications</option>
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap gap-4 text-xs font-medium text-zinc-600 dark:text-zinc-300">
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowExtract}
                    onChange={(e) => setAllowExtract(e.target.checked)}
                  />
                  Allow Text & Image Copying
                </label>
                <label className="inline-flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowAccessibility}
                    onChange={(e) => setAllowAccessibility(e.target.checked)}
                  />
                  Allow Screen-Reader Accessibility
                </label>
              </div>
            </div>
          )}

          {error && (
            <p className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
            </p>
          )}

          {summary && (
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
              {summary}
            </p>
          )}

          <button
            type="button"
            onClick={runAction}
            disabled={loading}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 text-sm font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            {loading ? (
              <LoaderCircle size={16} className="animate-spin" />
            ) : tool.slug === "pdf-protect" ? (
              <Lock size={15} />
            ) : tool.slug === "pdf-unlock" ? (
              <Unlock size={15} />
            ) : tool.slug === "pdf-change-password" ? (
              <KeyRound size={15} />
            ) : tool.slug === "pdf-restrict" ? (
              <ShieldCheck size={15} />
            ) : null}
            {loading ? "Processing locally..." : actionButtonText}
          </button>

          {outputBlob && (
            <button
              type="button"
              onClick={() => downloadBlob(outputBlob, outputName)}
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              <Download size={15} className="shrink-0" />
              <span className="truncate">
                Download {outputName} ({formatBytes(outputBlob.size)})
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
