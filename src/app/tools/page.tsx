import Link from "next/link";
import { Suspense } from "react";
import Header from "@/components/Header";
import ToolIcon from "@/components/ToolIcon";
import { categories, categoryEntries } from "@/lib/tools";

async function FilteredTools({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const filtered = category ? categoryEntries.filter((tool) => tool.category === category) : categoryEntries;
  return (
    <>
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <p className="text-sm font-semibold text-blue-600">Tool directory</p>
        <h1 className="mt-1 text-3xl font-bold">{category ? `${category} tools` : "All tools"}</h1>
        <div className="mt-6 flex gap-2 overflow-x-auto pb-2">
          <Link href="/tools" className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${!category ? "bg-zinc-950 text-white" : "border border-zinc-200 bg-white"}`}>All</Link>
          {categories.map((item) => <Link key={item.name} href={`/tools?category=${item.name}`} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${category === item.name ? "bg-zinc-950 text-white" : "border border-zinc-200 bg-white"}`}>{item.name}</Link>)}
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tool) => (
            <Link key={tool.id} href={`/tools/${tool.id}`} className="group rounded-xl border border-zinc-200 bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
              <div className="mb-4 grid size-10 place-items-center rounded-lg bg-zinc-100 text-zinc-700 group-hover:bg-zinc-950 group-hover:text-white"><ToolIcon name={tool.icon} /></div>
              <h2 className="font-semibold">{tool.name}</h2>
              <p className="mt-1 text-sm text-zinc-500">{tool.description}</p>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}

export default function ToolsPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  return (
    <Suspense fallback={<><Header /><main className="mx-auto max-w-7xl px-4 py-12"><p>Loading tools...</p></main></>}>
      <FilteredTools searchParams={searchParams} />
    </Suspense>
  );
}
