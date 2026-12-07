import Link from "next/link";
import Header from "@/components/Header";
import UniversalDrop from "@/components/UniversalDrop";
import ToolIcon from "@/components/ToolIcon";
import { categories, tools } from "@/lib/tools";
import { ArrowRight, Search, ShieldCheck, Zap, LaptopMinimal, LockKeyhole } from "lucide-react";

export default function Home() {
  const popular = tools.filter((tool) => tool.featured);
  return (
    <>
      <Header />
      <main>
        <section className="relative overflow-hidden border-b border-zinc-200/70 bg-white">
          <div className="absolute left-1/2 top-[-280px] size-[560px] -translate-x-1/2 rounded-full bg-blue-50 blur-3xl" />
          <div className="relative mx-auto max-w-7xl px-4 py-20 text-center sm:px-6 sm:py-28">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-zinc-200 bg-white px-3 py-1 text-xs font-medium text-zinc-600 shadow-sm">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              697 category entries · 548 unique tools
            </div>
            <h1 className="mx-auto max-w-4xl text-4xl font-bold tracking-tight text-zinc-950 sm:text-6xl">
              Every tool you need.<br /><span className="text-zinc-400">Nothing you don&apos;t.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-zinc-500">Free, fast, and private online tools for everyday tasks.</p>
            <Link href="/tools/json-formatter" className="mx-auto mt-9 flex h-14 max-w-xl items-center rounded-xl border border-zinc-200 bg-white px-4 text-left text-zinc-400 shadow-[0_12px_40px_rgba(24,24,27,.08)] transition hover:border-zinc-300">
              <Search size={20} className="mr-3" />
              Search tools
              <span className="ml-auto hidden rounded-md border border-zinc-200 px-2 py-1 text-xs sm:block">Ctrl K</span>
            </Link>
            <UniversalDrop />
            <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs">
              <span className="text-zinc-400">Popular:</span>
              {["JSON formatter", "Password generator", "Image compressor", "QR code"].map((item) => (
                <Link key={item} href="/tools" className="rounded-full bg-zinc-100 px-3 py-1.5 text-zinc-600 hover:bg-zinc-200">{item}</Link>
              ))}
            </div>
          </div>
        </section>

        <section id="popular" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="mb-6 flex items-end justify-between">
            <div><p className="text-sm font-semibold text-blue-600">Most used</p><h2 className="mt-1 text-2xl font-bold">Popular tools</h2></div>
            <Link href="/tools" className="flex items-center gap-1 text-sm font-semibold text-zinc-600 hover:text-zinc-950">View all <ArrowRight size={15} /></Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {popular.slice(0, 8).map((tool) => (
              <Link key={tool.id} href={`/tools/${tool.id}`} className="group rounded-xl border border-zinc-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-lg">
                <div className="mb-4 grid size-10 place-items-center rounded-lg bg-zinc-100 text-zinc-700 group-hover:bg-zinc-950 group-hover:text-white"><ToolIcon name={tool.icon} /></div>
                <h3 className="font-semibold">{tool.name}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-zinc-500">{tool.description}</p>
              </Link>
            ))}
          </div>
        </section>

        <section id="categories" className="border-y border-zinc-200 bg-white">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
            <p className="text-sm font-semibold text-blue-600">Browse by category</p>
            <h2 className="mt-1 text-2xl font-bold">All tools, organized</h2>
            <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {categories.map((category) => {
                const count = tools.filter((tool) => tool.category === category.name).length;
                return (
                  <Link key={category.name} href={`/tools?category=${category.name}`} className="group flex items-center gap-3 rounded-xl border border-zinc-200 p-4 transition hover:border-zinc-300 hover:shadow-md">
                    <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-600"><ToolIcon name={category.icon} /></div>
                    <div><p className="font-semibold">{category.name}</p><p className="text-xs text-zinc-500">{count} tools</p></div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>

        <section id="tools" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="mb-6"><p className="text-sm font-semibold text-blue-600">Recently ready</p><h2 className="mt-1 text-2xl font-bold">Recently added</h2></div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tools.slice(-6).reverse().map((tool) => (
              <Link key={tool.id} href={`/tools/${tool.id}`} className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-4 hover:border-zinc-300">
                <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-zinc-100"><ToolIcon name={tool.icon} size={17} /></div>
                <div><p className="font-semibold">{tool.name}</p><p className="text-xs text-zinc-500">{tool.category}</p></div>
                <ArrowRight size={15} className="ml-auto text-zinc-300" />
              </Link>
            ))}
          </div>
        </section>

        <section className="border-t border-zinc-200 bg-zinc-950 text-white">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-2">
            <div><p className="text-sm font-semibold text-blue-400">Why ALLKIT?</p><h2 className="mt-2 max-w-md text-3xl font-bold">Simple tools that respect your time and privacy.</h2></div>
            <div className="grid grid-cols-2 gap-4">
              {[{ icon: ShieldCheck, title: "Privacy-first", text: "Processing stays in your browser." }, { icon: Zap, title: "Instant", text: "No sign-up or installation." }, { icon: LaptopMinimal, title: "Free", text: "Useful tools at no cost." }, { icon: LockKeyhole, title: "Secure", text: "Private data is never uploaded." }].map((item) => (
                <div key={item.title} className="rounded-xl border border-white/10 p-4"><item.icon size={20} className="text-blue-400" /><p className="mt-3 font-semibold">{item.title}</p><p className="mt-1 text-sm text-zinc-400">{item.text}</p></div>
              ))}
            </div>
          </div>
        </section>
      </main>
      <footer className="border-t border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-zinc-500 sm:flex-row sm:items-center sm:px-6">
          <p>© 2026 ALLKIT</p>
          <nav className="flex gap-5 sm:ml-auto"><Link href="/about">About</Link><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link><Link href="/feedback">Feedback</Link></nav>
        </div>
      </footer>
    </>
  );
}
