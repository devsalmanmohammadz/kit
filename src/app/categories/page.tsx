import Link from "next/link";
import Header from "@/components/Header";
import ToolIcon from "@/components/ToolIcon";
import { categories, categoryEntries, isToolReady } from "@/lib/tools";

export default function CategoriesPage() {
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 sm:px-6">
        <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">Browse</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">All categories</h1>
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          Select a category to filter ready browser utilities and inspect upcoming catalog entries.
        </p>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => {
            const entries = categoryEntries.filter((t) => t.category === category.name);
            const ready = entries.filter(isToolReady).length;
            return (
              <Link
                key={category.name}
                href={`/${category.slug}`}
                className="flex items-start gap-3.5 rounded-xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
              >
                <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                  <ToolIcon name={category.icon} />
                </div>
                <div className="min-w-0">
                  <p className="font-semibold text-zinc-950 dark:text-white">{category.name}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">{category.description}</p>
                  <p className="mt-2 font-mono text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">{ready} ready</span> · {category.count} listed
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </main>
    </>
  );
}
