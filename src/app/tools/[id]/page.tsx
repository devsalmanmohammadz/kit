import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import Header from "@/components/Header";
import ToolIcon from "@/components/ToolIcon";
import dynamic from "next/dynamic";
import ToolPageHeaderActions from "@/components/ToolPageHeaderActions";
import { categories, getTool, isToolReady, tools } from "@/lib/tools";

const ToolWorkbench = dynamic(() => import("@/components/ToolWorkbench"));
const ImageWorkbench = dynamic(() => import("@/components/ImageWorkbench"));
const PdfWorkbench = dynamic(() => import("@/components/PdfWorkbench"));
const FileWorkbench = dynamic(() => import("@/components/FileWorkbench"));
const DesignWorkbench = dynamic(() => import("@/components/DesignWorkbench"));
const UtilityWorkbench = dynamic(() => import("@/components/UtilityWorkbench"));
const MediaWorkbench = dynamic(() => import("@/components/MediaWorkbench"));
const BusinessWorkbench = dynamic(() => import("@/components/BusinessWorkbench"));
const TextAdvancedWorkbench = dynamic(() => import("@/components/TextAdvancedWorkbench"));
const DesignStudioWorkbench = dynamic(() => import("@/components/DesignStudioWorkbench"));
const SocialStudioWorkbench = dynamic(() => import("@/components/SocialStudioWorkbench"));

export function generateStaticParams() {
  return tools.map((tool) => ({ id: tool.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const tool = getTool(id);
  if (!tool) return {};
  return {
    title: tool.name,
    description: tool.description,
    alternates: { canonical: `/tools/${tool.slug}` },
  };
}

async function ToolContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tool = getTool(id);
  if (!tool) notFound();

  const categorySlug = categories.find((c) => c.name === tool.category)?.slug || "tools";
  const related = tools
    .filter(
      (item) =>
        item.category === tool.category &&
        item.slug !== tool.slug &&
        isToolReady(item),
    )
    .slice(0, 4);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <nav className="mb-6 flex items-center gap-2 text-sm text-zinc-500 dark:text-zinc-400">
        <Link href="/" className="hover:text-zinc-950 dark:hover:text-white">Home</Link>
        <span>/</span>
        <Link href="/tools" className="hover:text-zinc-950 dark:hover:text-white">Tools</Link>
        <span>/</span>
        <Link href={`/${categorySlug}`} className="hover:text-zinc-950 dark:hover:text-white">{tool.category}</Link>
      </nav>

      <div className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="grid size-12 shrink-0 place-items-center rounded-xl bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
            <ToolIcon name={tool.icon} slug={tool.slug} category={tool.category} size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white sm:text-3xl">{tool.name}</h1>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400 sm:text-base">
              {tool.description}
            </p>
          </div>
        </div>
        <ToolPageHeaderActions slug={tool.slug} name={tool.name} />
      </div>

      {tool.workbench === "image" ? (
        <ImageWorkbench tool={tool} />
      ) : tool.workbench === "pdf" ? (
        <PdfWorkbench tool={tool} />
      ) : tool.workbench === "file" ? (
        <FileWorkbench tool={tool} />
      ) : tool.workbench === "design" ? (
        <DesignWorkbench tool={tool} />
      ) : tool.workbench === "utility" ? (
        <UtilityWorkbench tool={tool} />
      ) : tool.workbench === "dev-text" ? (
        <ToolWorkbench tool={tool} />
      ) : tool.workbench === "media" ? (
        <MediaWorkbench tool={tool} />
      ) : tool.workbench === "business" ? (
        <BusinessWorkbench tool={tool} />
      ) : tool.workbench === "text-advanced" ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <TextAdvancedWorkbench tool={tool} />
        </div>
      ) : tool.workbench === "design-studio" ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <DesignStudioWorkbench tool={tool} />
        </div>
      ) : tool.workbench === "social-studio" ? (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
          <SocialStudioWorkbench tool={tool} />
        </div>
      ) : tool.implementationStatus === "blocked" ? (
        <section className="rounded-2xl border border-red-200 bg-red-50 p-6 dark:border-red-900/60 dark:bg-red-950/30">
          <p className="text-xs font-semibold text-red-700 dark:text-red-400">Blocked by browser capability</p>
          <h2 className="mt-1.5 text-xl font-bold text-red-950 dark:text-red-200">This operation cannot run reliably with client-side libraries alone.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-red-800 dark:text-red-300">
            {tool.blockedReason || "A native engine or WebAssembly build is required for this operation."}
          </p>
        </section>
      ) : (
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 dark:border-amber-900/60 dark:bg-amber-950/30">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-400">Implementation pending</p>
          <h2 className="mt-1.5 text-xl font-bold text-amber-950 dark:text-amber-200">A dedicated engine is planned for this tool.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-amber-900 dark:text-amber-300">
            ALLKIT never simulates output or wires unrelated fallback processors. Explore{" "}
            <Link href="/tools" className="font-semibold underline">all ready-to-use tools</Link> or track progress on the{" "}
            <Link href="/implementation" className="font-semibold underline">status dashboard</Link>.
          </p>
        </section>
      )}

      <section className="mt-10 grid gap-8 border-t border-zinc-200 pt-8 dark:border-zinc-800 md:grid-cols-2">
        <div>
          <h2 className="text-base font-bold text-zinc-950 dark:text-white">How it works</h2>
          <ol className="mt-3 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
            <li>1. Enter text, paste structured data, or drop local files into the workspace above.</li>
            <li>2. Adjust options or run the tool directly inside your browser.</li>
            <li>3. Copy the output or download the exported file immediately.</li>
          </ol>
        </div>
        <div>
          <h2 className="text-base font-bold text-zinc-950 dark:text-white">Privacy guarantee</h2>
          <p className="mt-3 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
            Processing happens locally in memory using standard browser APIs. Your files and inputs are never transmitted to an external server.
          </p>
        </div>
      </section>

      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="text-base font-bold text-zinc-950 dark:text-white">Related ready tools</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((item) => (
              <Link
                key={item.slug}
                href={`/tools/${item.slug}`}
                className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
              >
                <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  <ToolIcon name={item.icon} slug={item.slug} category={item.category} size={16} />
                </div>
                <span className="truncate text-sm font-semibold">{item.name}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

export default function ToolPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <>
      <Header />
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
            <p className="text-sm text-zinc-500">Loading workspace...</p>
          </main>
        }
      >
        <ToolContent params={params} />
      </Suspense>
    </>
  );
}
