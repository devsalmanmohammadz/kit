"use client";

import Link from "next/link";
import { ArrowRight, Clock3, Search, Star } from "lucide-react";
import { getTool } from "@/lib/tools";
import { useToolPreferences } from "@/lib/preferences";
import ToolIcon from "./ToolIcon";

export function HeroSearchButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("allkit-open-search"))}
      className="mx-auto mt-8 flex h-14 w-full max-w-xl items-center rounded-xl border border-zinc-200 bg-white px-4 text-left text-zinc-500 shadow-[0_12px_36px_rgba(15,23,42,.06)] transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:shadow-none dark:hover:border-zinc-700"
    >
      <Search size={19} className="mr-3 shrink-0" />
      <span className="truncate text-sm">Search tools by name, format, or task...</span>
      <kbd className="ml-auto hidden rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-xs text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400 sm:block">
        Ctrl K
      </kbd>
    </button>
  );
}

export function PersonalShelf() {
  const { favorites, recent, clearRecent } = useToolPreferences();
  const favTools = favorites.map((slug) => getTool(slug)).filter((t): t is NonNullable<typeof t> => Boolean(t));
  const recentTools = recent.map((slug) => getTool(slug)).filter((t): t is NonNullable<typeof t> => Boolean(t));

  if (!favTools.length && !recentTools.length) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {favTools.length > 0 && (
          <div>
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              <Star size={15} className="text-amber-500" /> Saved favorites
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {favTools.slice(0, 6).map((tool) => (
                <Link
                  key={tool.slug}
                  href={`/tools/${tool.slug}`}
                  className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                >
                  <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    <ToolIcon name={tool.icon} size={16} />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{tool.name}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{tool.category}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {recentTools.length > 0 && (
          <div>
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-2 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                <Clock3 size={15} className="text-blue-600 dark:text-blue-400" /> Recently used
              </span>
              <button
                type="button"
                onClick={clearRecent}
                className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
              >
                Clear
              </button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {recentTools.slice(0, 6).map((tool) => (
                <Link
                  key={tool.slug}
                  href={`/tools/${tool.slug}`}
                  className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-3.5 transition hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700"
                >
                  <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    <ToolIcon name={tool.icon} size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{tool.name}</p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">{tool.category}</p>
                  </div>
                  <ArrowRight size={14} className="shrink-0 text-zinc-400" />
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
