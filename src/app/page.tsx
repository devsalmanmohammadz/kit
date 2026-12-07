import Link from "next/link";
import Header from "@/components/Header";
import UniversalDrop from "@/components/UniversalDrop";
import ToolIcon from "@/components/ToolIcon";
import { HeroSearchButton, PersonalShelf } from "@/components/HomeInteractive";
import { categories, categoryEntries, isToolReady, readyTools, tools } from "@/lib/tools";
import { ArrowRight, LaptopMinimal, LockKeyhole, ShieldCheck, Zap } from "lucide-react";

const QUICK_LINKS = [
  { label: "JSON Formatter", href: "/tools/json-formatter" },
  { label: "Password Generator", href: "/tools/password-generator" },
  { label: "Image Compress", href: "/tools/image-compress" },
  { label: "QR Generator", href: "/tools/qr-generator" },
  { label: "PDF Merge", href: "/tools/pdf-merge" },
  { label: "JWT Decoder", href: "/tools/jwt-decoder" },
];

export default function Home() {
  const popular = tools.filter((tool) => tool.featured);

  return (
    <>
      <Header />
      <main className="flex-1">
        <section className="relative overflow-hidden border-b border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-950">
          <div className="pointer-events-none absolute left-1/2 top-[-280px] size-[560px] -translate-x-1/2 rounded-full bg-blue-100/60 blur-3xl dark:bg-blue-950/30" />
          <div className="relative mx-auto max-w-7xl px-4 py-12 text-center sm:px-6 sm:py-16">
            <p className="mb-4 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span className="font-mono font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">{readyTools.length}</span> ready browser tools ·{" "}
              <span className="font-mono tabular-nums">{tools.length}</span> catalogued · 100% local execution
            </p>
            <h1 className="mx-auto max-w-3xl text-balance text-4xl font-bold tracking-tight text-zinc-950 dark:text-white sm:text-6xl">
              Every tool you need.{" "}
              <span className="text-zinc-400 dark:text-zinc-500">Nothing you don&apos;t.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-base leading-relaxed text-zinc-600 dark:text-zinc-400 sm:text-lg">
              Fast, private utilities for developers, PDFs, images, data, design, and files — processed directly inside your browser.
            </p>
            <HeroSearchButton />
            <UniversalDrop />
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs text-zinc-500 dark:text-zinc-400">
              <span>Quick launch:</span>
              {QUICK_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="font-medium text-zinc-700 underline-offset-4 transition hover:text-blue-600 hover:underline dark:text-zinc-300 dark:hover:text-blue-400"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </section>

        <PersonalShelf />

        <section id="popular" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">Most used</p>
              <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">Popular tools</h2>
            </div>
            <Link
              href="/tools"
              className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-zinc-600 transition hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              Browse all <ArrowRight size={15} />
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {popular.slice(0, 12).map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="group rounded-xl border border-zinc-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
              >
                <div className="mb-4 grid size-10 place-items-center rounded-lg bg-zinc-100 text-zinc-700 transition group-hover:bg-zinc-950 group-hover:text-white dark:bg-zinc-800 dark:text-zinc-300 dark:group-hover:bg-white dark:group-hover:text-zinc-950">
                  <ToolIcon name={tool.icon} slug={tool.slug} category={tool.category} />
                </div>
                <h3 className="font-semibold text-zinc-950 dark:text-white">{tool.name}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-zinc-500 dark:text-zinc-400">{tool.description}</p>
                <p className="mt-3 text-xs text-zinc-400 dark:text-zinc-500">{tool.category}</p>
              </Link>
            ))}
          </div>
        </section>

        <section id="categories" className="border-y border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">Browse by category</p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">All tools, organized</h2>
              </div>
              <Link
                href="/implementation"
                className="flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
              >
                Readiness report <ArrowRight size={15} />
              </Link>
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {categories.map((category) => {
                const entries = categoryEntries.filter((t) => t.category === category.name);
                const readyCount = entries.filter(isToolReady).length;
                return (
                  <Link
                    key={category.name}
                    href={`/${category.slug}`}
                    className="group flex items-center gap-3.5 rounded-xl border border-zinc-200 bg-zinc-50/50 p-4 transition hover:border-zinc-300 hover:bg-white dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-700 dark:hover:bg-zinc-900"
                  >
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      <ToolIcon name={category.icon} category={category.name} />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-zinc-950 dark:text-white">{category.name}</p>
                      <p className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                        {readyCount} ready · {category.count} listed
                      </p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        <section className="bg-zinc-950 text-white dark:border-t dark:border-zinc-800">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-2">
            <div>
              <p className="text-sm font-semibold text-blue-400">Privacy-first architecture</p>
              <h2 className="mt-2 max-w-md text-balance text-3xl font-bold tracking-tight">
                Simple tools that respect your time and keep data on your device.
              </h2>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-zinc-400">
                Powered by Canvas, Web Crypto, pdf-lib, JSZip, and native browser APIs. No account walls, no hidden uploads.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {[
                { icon: ShieldCheck, title: "Local-first", text: "Files and snippets stay inside your browser." },
                { icon: Zap, title: "Instant", text: "No sign-up, waiting queues, or installs." },
                { icon: LaptopMinimal, title: "Open catalog", text: "Clear status labels on every tool." },
                { icon: LockKeyhole, title: "Zero tracking", text: "Preferences live only in localStorage." },
              ].map((item) => (
                <div key={item.title} className="rounded-xl border border-white/10 p-4">
                  <item.icon size={20} className="text-blue-400" />
                  <p className="mt-3 font-semibold">{item.title}</p>
                  <p className="mt-1 text-sm text-zinc-400">{item.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-zinc-500 dark:text-zinc-400 sm:flex-row sm:items-center sm:px-6">
          <p>© 2026 ALLKIT · Browser-local utility suite</p>
          <nav className="flex flex-wrap gap-5 sm:ml-auto">
            <Link className="hover:text-zinc-950 dark:hover:text-white" href="/implementation">Status</Link>
            <Link className="hover:text-zinc-950 dark:hover:text-white" href="/about">About</Link>
            <Link className="hover:text-zinc-950 dark:hover:text-white" href="/privacy">Privacy</Link>
            <Link className="hover:text-zinc-950 dark:hover:text-white" href="/terms">Terms</Link>
            <Link className="hover:text-zinc-950 dark:hover:text-white" href="/feedback">Feedback</Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
