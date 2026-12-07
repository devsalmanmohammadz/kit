import Header from "@/components/Header";
import { categories, tools, categoryEntries } from "@/lib/tools";

export default function ImplementationPage() {
  const statuses = (["not-started", "in-progress", "implemented", "tested", "verified", "blocked"] as const).map((status) => ({
    status,
    count: tools.filter((tool) => tool.implementationStatus === status).length,
  }));
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <p className="text-sm font-semibold text-blue-600">Honest implementation dashboard</p>
        <h1 className="mt-1 text-3xl font-bold">697 category entries · 548 unique tools</h1>
        <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {statuses.map((item) => <div key={item.status} className="rounded-xl border border-zinc-200 bg-white p-4"><p className="text-2xl font-bold">{item.count}</p><p className="mt-1 text-xs text-zinc-500">{item.status}</p></div>)}
        </div>
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => <div key={category.name} className="rounded-xl border border-zinc-200 bg-white p-4"><p className="font-semibold">{category.name}</p><p className="mt-1 text-sm text-zinc-500">{category.count} category entries · {categoryEntries.filter((tool) => tool.category === category.name).length} assigned</p></div>)}
        </div>
      </main>
    </>
  );
}
