import Link from "next/link";
import Header from "@/components/Header";
import { categories, categoryEntries, isToolReady, readyTools, tools } from "@/lib/tools";

export default function ImplementationPage() {
  const statuses = (["implemented", "tested", "verified", "not-started", "blocked"] as const).map((status) => ({
    status,
    label:
      status === "implemented"
        ? "Implemented"
        : status === "tested"
          ? "Tested (automated)"
          : status === "verified"
            ? "Verified (browser)"
            : status === "blocked"
              ? "Blocked (browser limit)"
              : "Not started",
    count: tools.filter((tool) => tool.implementationStatus === status).length,
  }));

  const blockedList = tools.filter((tool) => tool.implementationStatus === "blocked");

  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
        <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">Honest implementation dashboard</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
          <span className="font-mono tabular-nums">{readyTools.length}</span> ready unique tools ·{" "}
          <span className="font-mono tabular-nums">{tools.length}</span> unique ·{" "}
          <span className="font-mono tabular-nums">{categoryEntries.length}</span> category entries
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          Implemented, unit-tested, and interactively browser-verified counts are tracked separately. Every ready tool runs real browser-local processing with input validation and export support.
        </p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {statuses.map((item) => (
            <div key={item.status} className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="font-mono text-2xl font-bold tabular-nums text-zinc-950 dark:text-white">{item.count}</p>
              <p className="mt-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">{item.label}</p>
            </div>
          ))}
        </div>

        <h2 className="mt-10 text-lg font-bold text-zinc-950 dark:text-white">Progress by category</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => {
            const entries = categoryEntries.filter((tool) => tool.category === category.name);
            const ready = entries.filter(isToolReady).length;
            const pct = entries.length ? Math.round((ready / entries.length) * 100) : 0;
            return (
              <Link
                key={category.name}
                href={`/${category.slug}`}
                className="rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
              >
                <div className="flex items-baseline justify-between">
                  <p className="font-semibold text-zinc-950 dark:text-white">{category.name}</p>
                  <p className="font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">{pct}%</p>
                </div>
                <p className="mt-1 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {ready} ready / {entries.length} category entries
                </p>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div className="h-full rounded-full bg-blue-600" style={{ width: `${pct}%` }} />
                </div>
              </Link>
            );
          })}
        </div>

        {blockedList.length > 0 && (
          <section className="mt-10">
            <h2 className="text-lg font-bold text-zinc-950 dark:text-white">Documented browser limitations</h2>
            <div className="mt-3 divide-y divide-zinc-200 rounded-xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
              {blockedList.map((tool) => (
                <div key={tool.slug} className="p-4">
                  <p className="text-sm font-semibold text-zinc-950 dark:text-white">{tool.name}</p>
                  <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">{tool.blockedReason}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
