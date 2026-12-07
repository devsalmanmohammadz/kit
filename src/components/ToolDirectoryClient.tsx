"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Search, Star } from "lucide-react";
import { categories, categoryEntries, isToolReady, tools, type Tool } from "@/lib/tools";
import { useToolPreferences } from "@/lib/preferences";
import ToolIcon from "./ToolIcon";

export default function ToolDirectoryClient({ initialCategory }: { initialCategory?: string }) {
  const [selectedCategory, setSelectedCategory] = useState(initialCategory || "All");
  const [statusFilter, setStatusFilter] = useState<"ready" | "all" | "favorites">("ready");
  const [query, setQuery] = useState("");
  const { favorites, isFavorite, toggleFavorite } = useToolPreferences();

  const sourceList: Tool[] = useMemo(() => {
    if (selectedCategory === "All") return tools;
    return categoryEntries.filter((entry) => entry.category === selectedCategory);
  }, [selectedCategory]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sourceList.filter((tool) => {
      if (statusFilter === "ready" && !isToolReady(tool)) {
        return false;
      }
      if (statusFilter === "favorites" && !favorites.includes(tool.slug)) {
        return false;
      }
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.slug.includes(q) ||
        tool.keywords.some((kw) => kw.toLowerCase().includes(q))
      );
    });
  }, [sourceList, statusFilter, favorites, query]);

  const readyCount = sourceList.filter(isToolReady).length;

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">Tool directory</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">
            {selectedCategory === "All" ? "All tools" : `${selectedCategory} tools`}
          </h1>
          <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
            <span className="font-mono tabular-nums">{readyCount}</span> ready to use ·{" "}
            <span className="font-mono tabular-nums">{sourceList.length}</span> total in view
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900">
            {([
              { id: "ready", label: "Ready to use" },
              { id: "favorites", label: `Favorites (${favorites.length})` },
              { id: "all", label: "All catalog" },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === tab.id
                    ? "bg-white text-zinc-950 shadow-sm dark:bg-zinc-800 dark:text-white"
                    : "text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tools by name, keyword, or format..."
            aria-label="Filter tools"
            className="h-10 w-full rounded-lg border border-zinc-200 bg-white pl-10 pr-3 text-sm outline-none focus:border-blue-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          />
        </div>
      </div>

      <div className="mt-4 flex gap-2 overflow-x-auto pb-2">
        <button
          type="button"
          onClick={() => setSelectedCategory("All")}
          className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
            selectedCategory === "All"
              ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
              : "border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
          }`}
        >
          All
        </button>
        {categories.map((cat) => (
          <button
            key={cat.name}
            type="button"
            onClick={() => setSelectedCategory(cat.name)}
            className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              selectedCategory === cat.name
                ? "bg-zinc-950 text-white dark:bg-white dark:text-zinc-950"
                : "border border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-zinc-200 bg-white p-10 text-center dark:border-zinc-800 dark:bg-zinc-900">
          <p className="font-semibold text-zinc-900 dark:text-zinc-100">No matching tools found</p>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            {statusFilter === "favorites"
              ? "Save any tool with the star button to build your personal shortcut shelf."
              : "Try switching to All catalog or clearing your filter query."}
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((tool) => {
            const ready = isToolReady(tool);
            const fav = isFavorite(tool.slug);
            return (
              <div
                key={`${tool.slug}-${tool.category}`}
                className="group relative flex flex-col rounded-xl border border-zinc-200 bg-white p-5 transition hover:-translate-y-0.5 hover:border-zinc-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
              >
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="grid size-10 place-items-center rounded-lg bg-zinc-100 text-zinc-700 transition group-hover:bg-zinc-950 group-hover:text-white dark:bg-zinc-800 dark:text-zinc-300 dark:group-hover:bg-white dark:group-hover:text-zinc-950">
                    <ToolIcon name={tool.icon} slug={tool.slug} category={tool.category} />
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(tool.slug)}
                    aria-label={fav ? `Remove ${tool.name} from favorites` : `Add ${tool.name} to favorites`}
                    className="rounded-md p-1.5 text-zinc-400 transition hover:bg-zinc-100 hover:text-amber-500 dark:hover:bg-zinc-800"
                  >
                    <Star size={15} className={fav ? "fill-amber-500 text-amber-500" : ""} />
                  </button>
                </div>
                <Link href={`/tools/${tool.slug}`} className="flex-1">
                  <h2 className="font-semibold text-zinc-950 dark:text-white">{tool.name}</h2>
                  <p className="mt-1 line-clamp-2 text-sm text-zinc-500 dark:text-zinc-400">{tool.description}</p>
                </Link>
                <p className="mt-3 text-xs text-zinc-400 dark:text-zinc-500">
                  {tool.category} ·{" "}
                  <span className={ready ? "font-medium text-emerald-700 dark:text-emerald-400" : tool.implementationStatus === "blocked" ? "text-red-600 dark:text-red-400" : ""}>
                    {ready ? "Ready" : tool.implementationStatus === "blocked" ? "Blocked (browser limit)" : "In progress"}
                  </span>
                </p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
