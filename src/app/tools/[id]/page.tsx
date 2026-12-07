import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import Header from "@/components/Header";
import ToolIcon from "@/components/ToolIcon";
import ToolWorkbench from "@/components/ToolWorkbench";
import ImageWorkbench from "@/components/ImageWorkbench";
import PdfWorkbench from "@/components/PdfWorkbench";
import { getTool, tools } from "@/lib/tools";

export function generateStaticParams() {
  return tools.map((tool) => ({ id: tool.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const tool = getTool(id);
  if (!tool) return {};
  return {
    title: tool.name,
    description: tool.description,
    alternates: { canonical: `/tools/${tool.id}` },
  };
}

export default async function ToolPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tool = getTool(id);
  if (!tool) notFound();
  const related = tools.filter((item) => item.category === tool.category && item.id !== tool.id).slice(0, 4);
  const implementedImageTools = new Set([
    "photo-editor", "screenshot-studio", "image-compress", "image-convert",
    "image-resize", "remove-metadata", "images-to-pdf", "image-crop",
    "image-rotate", "image-metadata", "image-optimizer", "batch-resize",
    "batch-convert", "batch-compress", "batch-images",
  ]);
  const implementedPdfTools = new Set([
    "pdf-merge", "pdf-split", "pdf-extract", "pdf-delete-pages", "pdf-reorder",
    "pdf-rotate", "pdf-duplicate", "pdf-reverse", "pdf-organizer", "pdf-watermark",
    "pdf-page-numbers", "pdf-inspector", "pdf-page-counter", "pdf-page-dimensions",
    "pdf-size-analyzer",
  ]);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <nav className="mb-6 text-sm text-zinc-500"><Link href="/" className="hover:text-zinc-900">Home</Link><span className="mx-2">/</span><Link href="/tools" className="hover:text-zinc-900">Tools</Link><span className="mx-2">/</span><span>{tool.category}</span></nav>
        <div className="mb-7 flex items-start gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-zinc-950 text-white"><ToolIcon name={tool.icon} size={22} /></div>
          <div><h1 className="text-3xl font-bold">{tool.name}</h1><p className="mt-2 text-zinc-500">{tool.description} Everything runs in your browser.</p></div>
        </div>
        {tool.category === "Images" && implementedImageTools.has(tool.slug) ? (
          <ImageWorkbench tool={tool} />
        ) : tool.category === "PDF" && implementedPdfTools.has(tool.slug) ? (
          <PdfWorkbench tool={tool} />
        ) : tool.implementationStatus === "implemented" || tool.implementationStatus === "tested" || tool.implementationStatus === "verified" ? (
          <ToolWorkbench tool={tool} />
        ) : (
          <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6">
            <p className="text-sm font-semibold uppercase tracking-wide text-amber-700">Implementation in progress</p>
            <h2 className="mt-2 text-xl font-bold text-amber-950">A dedicated implementation is required for this tool.</h2>
            <p className="mt-2 max-w-2xl text-sm text-amber-800">ALLKIT intentionally does not reuse an unrelated generic processor for this tool. It remains available in the registry but is not yet functional; no simulated output is displayed.</p>
          </section>
        )}
        <section className="mt-10 grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-lg font-bold">How to use</h2>
            <ol className="mt-3 space-y-2 text-sm text-zinc-600"><li>1. Enter or paste the required value.</li><li>2. Choose the action or calculate the result.</li><li>3. Copy or download the output.</li></ol>
          </div>
          <div>
            <h2 className="text-lg font-bold">Frequently asked questions</h2>
            <div className="mt-3 text-sm text-zinc-600"><p className="font-semibold">Is my data uploaded?</p><p className="mt-1">No. This tool processes content locally in your browser.</p></div>
          </div>
        </section>
        {related.length > 0 && <section className="mt-10"><h2 className="text-lg font-bold">Related tools</h2><div className="mt-3 grid gap-3 sm:grid-cols-2">{related.map((item) => <Link key={item.id} href={`/tools/${item.id}`} className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-4"><ToolIcon name={item.icon} size={17} /><span className="font-semibold">{item.name}</span></Link>)}</div></section>}
      </main>
    </>
  );
}
