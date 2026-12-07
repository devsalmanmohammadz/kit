"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Highlighter,
  ImagePlus,
  LoaderCircle,
  PenTool,
  Plus,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  Sparkles,
  Square,
  Trash2,
  Type,
  Undo2,
  Upload,
} from "lucide-react";
import type { Tool } from "@/lib/tools";
import { createSamplePdf } from "@/lib/engines/pdf-sample";
import {
  applyVectorOverlaysToPdf,
  type CanvasOverlayItem,
} from "@/lib/engines/pdf-transform";
import {
  buildDestructivelyRedactedPdf,
  destroyPdfJsDocument,
  loadPdfJsDocument,
  renderPdfPageToCanvas,
  type RedactionBox,
} from "@/lib/engines/pdf-render";

type ActiveMode = "redact" | "highlight" | "rect" | "text" | "draw" | "sign";

interface PageSlot {
  id: string;
  sourceIndex: number;
  rotation: number;
  isBlank?: boolean;
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Pure helper to generate a transparent PNG signature data URL from typed text
 * without calling setState inside an effect.
 */
function renderTypedSignaturePng(name: string, colorHex: string): string {
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 140;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = colorHex;
  ctx.font = 'italic 54px "Brush Script MT", "Segoe Script", Georgia, serif';
  ctx.textBaseline = "middle";
  ctx.fillText(name.trim() || "Authorized Signature", 20, 74);
  return canvas.toDataURL("image/png");
}

function exportButtonLabel(slug: string): string {
  if (slug === "pdf-redact") return "Export Redacted PDF";
  if (slug === "pdf-sign") return "Export Signed PDF";
  if (slug === "pdf-annotate") return "Export Annotated PDF";
  if (slug === "pdf-studio") return "Export Studio PDF";
  return "Export Edited PDF";
}

export default function PdfCanvasEditorWorkbench({ tool }: { tool: Tool }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const imageStampRef = useRef<HTMLInputElement>(null);
  const baseCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const sigPadRef = useRef<HTMLCanvasElement>(null);

  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [fileName, setFileName] = useState("");
  const [pageSlots, setPageSlots] = useState<PageSlot[]>([]);
  const [currentSlotIdx, setCurrentSlotIdx] = useState(0);

  const defaultMode: ActiveMode =
    tool.slug === "pdf-redact"
      ? "redact"
      : tool.slug === "pdf-sign"
        ? "sign"
        : tool.slug === "pdf-annotate"
          ? "highlight"
          : "text";

  const [mode, setMode] = useState<ActiveMode>(defaultMode);
  const [colorHex, setColorHex] = useState(
    tool.slug === "pdf-redact"
      ? "#000000"
      : tool.slug === "pdf-annotate"
        ? "#fde047"
        : "#111827",
  );
  const [textValue, setTextValue] = useState("Approved — Local Review");
  const [fontSize, setFontSize] = useState(14);
  const [sigTab, setSigTab] = useState<"type" | "draw">("type");
  const [typedSig, setTypedSig] = useState("Alex Morgan");
  const [drawnSigUrl, setDrawnSigUrl] = useState("");
  const [uploadedStampUrl, setUploadedStampUrl] = useState("");

  const [overlays, setOverlays] = useState<CanvasOverlayItem[]>([]);
  const [draftBox, setDraftBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [draftStroke, setDraftStroke] = useState<{ xNorm: number; yNorm: number }[]>([]);
  const draggingRef = useRef<{ startX: number; startY: number } | null>(null);
  const sigDrawingRef = useRef(false);

  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [outputBlob, setOutputBlob] = useState<Blob | null>(null);
  const [outputName, setOutputName] = useState("edited.pdf");

  const isRedact = tool.slug === "pdf-redact";
  const isSign = tool.slug === "pdf-sign";
  const isStudio = tool.slug === "pdf-studio";

  useEffect(() => {
    return () => {
      destroyPdfJsDocument(pdfDoc);
    };
  }, [pdfDoc]);

  const loadPdfBytes = async (bytes: Uint8Array, name: string) => {
    setLoading(true);
    setError("");
    setNotice("");
    setOutputBlob(null);
    setOverlays([]);
    try {
      const doc = await loadPdfJsDocument(bytes);
      setPdfBytes(bytes);
      setPdfDoc(doc);
      setFileName(name);
      setPageSlots(
        Array.from({ length: doc.numPages }, (_, idx) => ({
          id: `slot-${idx}-${Date.now()}`,
          sourceIndex: idx,
          rotation: 0,
        })),
      );
      setCurrentSlotIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to open PDF.");
    } finally {
      setLoading(false);
    }
  };

  const loadSample = async () => {
    setLoading(true);
    setError("");
    try {
      const sample = await createSamplePdf("primary");
      await loadPdfBytes(sample, "sample-document.pdf");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sample PDF.");
      setLoading(false);
    }
  };

  const activeSlot = pageSlots[currentSlotIdx];
  const activePageNumber = currentSlotIdx + 1;

  // Render underlying PDF page onto baseCanvasRef
  useEffect(() => {
    if (!pdfDoc || !activeSlot || !baseCanvasRef.current || !overlayCanvasRef.current) return;
    let cancelled = false;

    const render = async () => {
      const base = baseCanvasRef.current!;
      const ov = overlayCanvasRef.current!;
      if (activeSlot.isBlank) {
        base.width = 612 * 1.4;
        base.height = 792 * 1.4;
        const ctx = base.getContext("2d")!;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, base.width, base.height);
      } else {
        await renderPdfPageToCanvas(pdfDoc, activeSlot.sourceIndex + 1, base, 1.4);
      }
      if (cancelled) return;
      ov.width = base.width;
      ov.height = base.height;
    };

    render().catch((err) => {
      if (!cancelled) setError(err instanceof Error ? err.message : "Page render failed.");
    });
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, activeSlot]);

  // Repaint interactive overlay canvas whenever overlays or in-progress drags change
  useEffect(() => {
    const canvas = overlayCanvasRef.current;
    if (!canvas || canvas.width === 0 || canvas.height === 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const pageOverlays = overlays.filter((o) => o.page === activePageNumber);

    for (const item of pageOverlays) {
      if (item.kind === "redact" || item.kind === "highlight" || item.kind === "rect") {
        const x = item.xNorm * canvas.width;
        const y = item.yNorm * canvas.height;
        const w = item.wNorm * canvas.width;
        const h = item.hNorm * canvas.height;
        ctx.save();
        ctx.globalAlpha = item.opacity;
        if (item.kind === "rect") {
          ctx.strokeStyle = item.colorHex;
          ctx.lineWidth = 3;
          ctx.strokeRect(x, y, w, h);
        } else {
          ctx.fillStyle = item.colorHex;
          ctx.fillRect(x, y, w, h);
        }
        ctx.restore();
      } else if (item.kind === "text") {
        ctx.save();
        ctx.fillStyle = item.colorHex;
        ctx.font = `bold ${Math.round(item.fontSize * 1.4)}px Helvetica, Arial, sans-serif`;
        ctx.textBaseline = "top";
        ctx.fillText(item.text, item.xNorm * canvas.width, item.yNorm * canvas.height);
        ctx.restore();
      } else if (item.kind === "stroke" && item.points.length >= 2) {
        ctx.save();
        ctx.strokeStyle = item.colorHex;
        ctx.lineWidth = item.lineWidth * 1.4;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(item.points[0].xNorm * canvas.width, item.points[0].yNorm * canvas.height);
        for (let i = 1; i < item.points.length; i++) {
          ctx.lineTo(item.points[i].xNorm * canvas.width, item.points[i].yNorm * canvas.height);
        }
        ctx.stroke();
        ctx.restore();
      } else if (item.kind === "image") {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(
            img,
            item.xNorm * canvas.width,
            item.yNorm * canvas.height,
            item.wNorm * canvas.width,
            item.hNorm * canvas.height,
          );
        };
        img.src = item.dataUrl;
      }
    }

    if (draftBox) {
      ctx.save();
      ctx.fillStyle = mode === "redact" ? "rgba(0,0,0,0.85)" : mode === "highlight" ? "rgba(253,224,71,0.45)" : "transparent";
      ctx.strokeStyle = mode === "redact" ? "#ef4444" : colorHex;
      ctx.lineWidth = 2;
      ctx.fillRect(draftBox.x * canvas.width, draftBox.y * canvas.height, draftBox.w * canvas.width, draftBox.h * canvas.height);
      ctx.strokeRect(draftBox.x * canvas.width, draftBox.y * canvas.height, draftBox.w * canvas.width, draftBox.h * canvas.height);
      ctx.restore();
    }

    if (draftStroke.length >= 2) {
      ctx.save();
      ctx.strokeStyle = colorHex;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(draftStroke[0].xNorm * canvas.width, draftStroke[0].yNorm * canvas.height);
      for (let i = 1; i < draftStroke.length; i++) {
        ctx.lineTo(draftStroke[i].xNorm * canvas.width, draftStroke[i].yNorm * canvas.height);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [overlays, activePageNumber, draftBox, draftStroke, mode, colorHex]);

  const getNormCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      xNorm: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      yNorm: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pdfDoc) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { xNorm, yNorm } = getNormCoords(e);

    if (mode === "text") {
      if (!textValue.trim()) return;
      setOverlays((prev) => [
        ...prev,
        {
          id: `txt-${Date.now()}`,
          kind: "text",
          page: activePageNumber,
          xNorm,
          yNorm,
          text: textValue.trim(),
          fontSize,
          colorHex,
        },
      ]);
      setNotice(`Placed text on Page ${activePageNumber}.`);
      return;
    }

    if (mode === "sign") {
      const dataUrl =
        uploadedStampUrl ||
        (sigTab === "draw" && drawnSigUrl ? drawnSigUrl : renderTypedSignaturePng(typedSig, colorHex));
      if (!dataUrl) return;
      setOverlays((prev) => [
        ...prev,
        {
          id: `sig-${Date.now()}`,
          kind: "image",
          page: activePageNumber,
          xNorm: Math.max(0, Math.min(0.72, xNorm - 0.14)),
          yNorm: Math.max(0, Math.min(0.9, yNorm - 0.04)),
          wNorm: 0.28,
          hNorm: 0.08,
          dataUrl,
        },
      ]);
      setNotice(`Placed signature on Page ${activePageNumber}.`);
      return;
    }

    if (mode === "draw") {
      draggingRef.current = { startX: xNorm, startY: yNorm };
      setDraftStroke([{ xNorm, yNorm }]);
      return;
    }

    draggingRef.current = { startX: xNorm, startY: yNorm };
    setDraftBox({ x: xNorm, y: yNorm, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    const { xNorm, yNorm } = getNormCoords(e);
    if (mode === "draw") {
      setDraftStroke((prev) => [...prev, { xNorm, yNorm }]);
      return;
    }
    const { startX, startY } = draggingRef.current;
    setDraftBox({
      x: Math.min(startX, xNorm),
      y: Math.min(startY, yNorm),
      w: Math.abs(xNorm - startX),
      h: Math.abs(yNorm - startY),
    });
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = null;

    if (mode === "draw") {
      if (draftStroke.length >= 2) {
        setOverlays((prev) => [
          ...prev,
          {
            id: `stk-${Date.now()}`,
            kind: "stroke",
            page: activePageNumber,
            points: draftStroke,
            colorHex,
            lineWidth: 2.2,
          },
        ]);
      }
      setDraftStroke([]);
      return;
    }

    if (draftBox && draftBox.w > 0.01 && draftBox.h > 0.008) {
      const kind = mode === "redact" ? "redact" : mode === "highlight" ? "highlight" : "rect";
      setOverlays((prev) => [
        ...prev,
        {
          id: `box-${Date.now()}`,
          kind,
          page: activePageNumber,
          xNorm: draftBox.x,
          yNorm: draftBox.y,
          wNorm: draftBox.w,
          hNorm: draftBox.h,
          colorHex: kind === "redact" ? "#000000" : colorHex,
          opacity: kind === "highlight" ? 0.38 : 1,
        },
      ]);
      setNotice(
        kind === "redact"
          ? `Marked redaction region on Page ${activePageNumber}. Export to permanently scrub underlying text.`
          : `Added ${kind} overlay on Page ${activePageNumber}.`,
      );
    }
    setDraftBox(null);
  };

  // Signature hand-draw pad handlers
  const handleSigDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = sigPadRef.current;
    if (!canvas) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext("2d")!;
    ctx.strokeStyle = colorHex;
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(((e.clientX - rect.left) / rect.width) * canvas.width, ((e.clientY - rect.top) / rect.height) * canvas.height);
    sigDrawingRef.current = true;
  };

  const handleSigMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!sigDrawingRef.current || !sigPadRef.current) return;
    const canvas = sigPadRef.current;
    const rect = canvas.getBoundingClientRect();
    const ctx = canvas.getContext("2d")!;
    ctx.lineTo(((e.clientX - rect.left) / rect.width) * canvas.width, ((e.clientY - rect.top) / rect.height) * canvas.height);
    ctx.stroke();
  };

  const handleSigUp = () => {
    if (!sigDrawingRef.current || !sigPadRef.current) return;
    sigDrawingRef.current = false;
    setDrawnSigUrl(sigPadRef.current.toDataURL("image/png"));
    setUploadedStampUrl("");
  };

  const clearSigPad = () => {
    const canvas = sigPadRef.current;
    if (!canvas) return;
    canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    setDrawnSigUrl("");
  };

  const exportPdf = async () => {
    if (!pdfBytes) {
      setError("Load a PDF first.");
      return;
    }
    setExporting(true);
    setError("");
    setNotice("");
    const base = (fileName || "document").replace(/\.pdf$/i, "");

    try {
      const redactOverlays = overlays.filter(
        (o): o is Extract<CanvasOverlayItem, { kind: "redact" | "highlight" | "rect" }> => o.kind === "redact",
      );
      if (isRedact || redactOverlays.length > 0) {
        if (isRedact && redactOverlays.length === 0) {
          throw new Error("Drag on the page canvas to mark at least one redaction box before exporting.");
        }
        const boxes: RedactionBox[] = redactOverlays.map((o) => ({
          pageNumber: o.page,
          xRatio: o.xNorm,
          yRatio: o.yNorm,
          widthRatio: o.wNorm,
          heightRatio: o.hNorm,
          color: o.colorHex,
        }));
        const outBytes = await buildDestructivelyRedactedPdf(pdfBytes, boxes);
        setOutputBlob(new Blob([new Uint8Array(outBytes)], { type: "application/pdf" }));
        setOutputName(`${base}-redacted.pdf`);
        setNotice(
          `Permanently redacted ${boxes.length} area(s). Redacted pages were destructively rasterized so zero hidden text remains underneath.`,
        );
      } else {
        const outBytes = await applyVectorOverlaysToPdf(pdfBytes, overlays, {
          pageOrder: isStudio ? pageSlots : undefined,
        });
        const suffix = isSign ? "signed" : tool.slug === "pdf-annotate" ? "annotated" : "edited";
        setOutputBlob(new Blob([new Uint8Array(outBytes)], { type: "application/pdf" }));
        setOutputName(`${base}-${suffix}.pdf`);
        setNotice(`Exported ${base}-${suffix}.pdf with ${overlays.length} overlay element(s).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export PDF.");
    } finally {
      setExporting(false);
    }
  };

  const undoLast = () => setOverlays((prev) => prev.slice(0, -1));

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
      <div className="border-b border-zinc-200 p-5 dark:border-zinc-800 sm:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            {fileName || `Load a PDF for ${tool.name}`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadSample}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              <Sparkles size={13} /> Load Sample PDF
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              <Upload size={13} /> Choose PDF
            </button>
          </div>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept="application/pdf,.pdf"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) await loadPdfBytes(new Uint8Array(await f.arrayBuffer()), f.name);
          }}
          className="hidden"
        />

        {!pdfDoc && (
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) await loadPdfBytes(new Uint8Array(await f.arrayBuffer()), f.name);
            }}
            className="flex h-32 w-full flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-zinc-50 text-zinc-600 transition hover:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400"
          >
            {loading ? <LoaderCircle size={22} className="animate-spin" /> : <Upload size={20} />}
            <span className="mt-2 text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {loading ? "Rendering PDF locally..." : "Drop PDF here or click to browse"}
            </span>
            <span className="mt-0.5 text-xs text-zinc-500">
              {isRedact
                ? "Destructive canvas rasterization permanently removes hidden text under redactions"
                : "Interactive browser canvas editor — files never leave your device"}
            </span>
          </button>
        )}

        {error && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            <AlertCircle size={16} className="mt-0.5 shrink-0" /> {error}
          </p>
        )}
      </div>

      {pdfDoc && (
        <div className="grid lg:grid-cols-[280px_1fr]">
          {/* Left Tools Panel */}
          <div className="space-y-4 border-b border-zinc-200 p-4 dark:border-zinc-800 lg:border-b-0 lg:border-r">
            {isRedact && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldAlert size={14} /> True Destructive Redaction
                </div>
                <p className="mt-1 leading-relaxed">
                  Drag rectangles over sensitive text on the canvas. Export rasterizes redacted pages so underlying text cannot be copied or recovered.
                </p>
              </div>
            )}

            {!isRedact && !isSign && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-zinc-500">Active Tool</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ["text", "Text", Type],
                      ["highlight", "Highlight", Highlighter],
                      ["rect", "Box", Square],
                      ["draw", "Draw", PenTool],
                      ["sign", "Signature", ImagePlus],
                      ["redact", "Redact", Eraser],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setMode(id);
                        if (id === "highlight") setColorHex("#fde047");
                        if (id === "redact") setColorHex("#000000");
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold ${
                        mode === id
                          ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                          : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                      }`}
                    >
                      <Icon size={13} /> {label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {mode === "text" && (
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-zinc-500">
                  Text to Stamp (click page to place)
                  <input
                    value={textValue}
                    onChange={(e) => setTextValue(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </label>
                <label className="block text-xs font-semibold text-zinc-500">
                  Font Size ({fontSize} pt)
                  <input
                    type="range"
                    min={9}
                    max={36}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="mt-1 w-full"
                  />
                </label>
              </div>
            )}

            {mode === "sign" && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSigTab("type");
                      setUploadedStampUrl("");
                    }}
                    className={`rounded-lg border py-1.5 text-xs font-semibold ${
                      sigTab === "type"
                        ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                        : "border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950"
                    }`}
                  >
                    Type Signature
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSigTab("draw");
                      setUploadedStampUrl("");
                    }}
                    className={`rounded-lg border py-1.5 text-xs font-semibold ${
                      sigTab === "draw"
                        ? "border-zinc-950 bg-zinc-950 text-white dark:border-white dark:bg-white dark:text-zinc-950"
                        : "border-zinc-200 bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-950"
                    }`}
                  >
                    Draw Pad
                  </button>
                </div>

                {sigTab === "type" ? (
                  <label className="block text-xs font-semibold text-zinc-500">
                    Full Name (click PDF page to place)
                    <input
                      value={typedSig}
                      onChange={(e) => setTypedSig(e.target.value)}
                      className="mt-1 h-9 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 text-sm italic dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </label>
                ) : (
                  <div className="space-y-1.5">
                    <canvas
                      ref={sigPadRef}
                      width={240}
                      height={90}
                      onPointerDown={handleSigDown}
                      onPointerMove={handleSigMove}
                      onPointerUp={handleSigUp}
                      className="w-full touch-none rounded-lg border border-zinc-300 bg-white dark:border-zinc-700"
                    />
                    <button
                      type="button"
                      onClick={clearSigPad}
                      className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200"
                    >
                      Clear signature pad
                    </button>
                  </div>
                )}

                <div>
                  <input
                    ref={imageStampRef}
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const reader = new FileReader();
                      reader.onload = () => setUploadedStampUrl(String(reader.result || ""));
                      reader.readAsDataURL(f);
                    }}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => imageStampRef.current?.click()}
                    className="w-full rounded-lg border border-zinc-200 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    {uploadedStampUrl ? "Custom Image Stamp Loaded ✓" : "Or Upload PNG/JPG Stamp"}
                  </button>
                </div>
              </div>
            )}

            {!isRedact && (
              <label className="flex items-center justify-between text-xs font-semibold text-zinc-500">
                Ink / Accent Color
                <input
                  type="color"
                  value={colorHex}
                  onChange={(e) => setColorHex(e.target.value)}
                  className="h-8 w-12 cursor-pointer rounded border border-zinc-200 bg-transparent"
                />
              </label>
            )}

            {isStudio && (
              <div className="space-y-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                <div className="text-xs font-semibold text-zinc-500">Page Management</div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setPageSlots((prev) =>
                        prev.map((s, idx) =>
                          idx === currentSlotIdx ? { ...s, rotation: (s.rotation + 90) % 360 } : s,
                        ),
                      )
                    }
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-200 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700"
                  >
                    <RotateCw size={12} /> Rotate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPageSlots((prev) => [
                        ...prev.slice(0, currentSlotIdx + 1),
                        { id: `blank-${Date.now()}`, sourceIndex: -1, rotation: 0, isBlank: true },
                        ...prev.slice(currentSlotIdx + 1),
                      ]);
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-200 py-1.5 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700"
                  >
                    <Plus size={12} /> Blank
                  </button>
                  <button
                    type="button"
                    disabled={pageSlots.length <= 1}
                    onClick={() => {
                      if (pageSlots.length <= 1) return;
                      setPageSlots((prev) => prev.filter((_, idx) => idx !== currentSlotIdx));
                      setCurrentSlotIdx((i) => Math.max(0, i - 1));
                    }}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-red-200 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 dark:border-red-900/50"
                  >
                    <Trash2 size={12} /> Delete
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <button
                type="button"
                onClick={undoLast}
                disabled={overlays.length === 0}
                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-zinc-200 py-2 text-xs font-semibold hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700"
              >
                <Undo2 size={13} /> Undo ({overlays.length})
              </button>
              <button
                type="button"
                onClick={() => setOverlays([])}
                disabled={overlays.length === 0}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold hover:bg-zinc-100 disabled:opacity-40 dark:border-zinc-700"
              >
                <RotateCcw size={13} /> Clear
              </button>
            </div>

            {notice && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                {notice}
              </p>
            )}

            <button
              type="button"
              onClick={exportPdf}
              disabled={exporting}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-zinc-950 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              {exporting ? <LoaderCircle size={14} className="animate-spin" /> : <Download size={14} />}
              {exporting ? "Exporting..." : exportButtonLabel(tool.slug)}
            </button>

            {outputBlob && (
              <button
                type="button"
                onClick={() => downloadBlob(outputBlob, outputName)}
                className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-2 text-xs font-semibold hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
              >
                <Download size={14} className="shrink-0" />
                <span className="truncate">Download {outputName}</span>
              </button>
            )}
          </div>

          {/* Right Interactive Canvas Stage */}
          <div className="flex flex-col bg-zinc-100 p-4 dark:bg-zinc-950">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setCurrentSlotIdx((i) => Math.max(0, i - 1))}
                  disabled={currentSlotIdx <= 0}
                  aria-label="Previous page"
                  className="rounded-lg border border-zinc-200 bg-white p-1.5 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <ChevronLeft size={15} />
                </button>
                <span className="px-2 font-mono text-xs font-semibold">
                  Page {activePageNumber} / {pageSlots.length}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentSlotIdx((i) => Math.min(pageSlots.length - 1, i + 1))}
                  disabled={currentSlotIdx >= pageSlots.length - 1}
                  aria-label="Next page"
                  className="rounded-lg border border-zinc-200 bg-white p-1.5 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
              <span className="text-xs text-zinc-500">
                {mode === "text"
                  ? "Click anywhere on page to place text"
                  : mode === "sign"
                    ? "Click anywhere on page to stamp signature"
                    : "Drag on page to draw"}
              </span>
            </div>

            <div className="flex flex-1 items-center justify-center overflow-auto">
              <div className="relative inline-block shadow-lg">
                <canvas
                  ref={baseCanvasRef}
                  className="block max-h-[68vh] w-auto max-w-full rounded bg-white"
                />
                <canvas
                  ref={overlayCanvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  className="absolute inset-0 h-full w-full cursor-crosshair touch-none rounded"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
