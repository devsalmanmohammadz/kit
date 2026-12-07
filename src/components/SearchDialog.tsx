"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock3, Search } from "lucide-react";
import Link from "next/link";
import { isToolReady, readyTools, tools } from "@/lib/tools";
import ToolIcon from "./ToolIcon";

export default function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        setRecent(JSON.parse(localStorage.getItem("allkit-recent-searches") || "[]"));
      } catch {
        setRecent([]);
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, [open]);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return tools.filter((tool) => tool.featured).slice(0, 8);
    const intent = normalized
      .replace("make image smaller", "image compress")
      .replace("reduce photo size", "image compress")
      .replace("change png to jpg", "png to jpg")
      .replace("calculate emi", "emi calculator");
    const words = intent.split(/\s+/).filter(Boolean);
    return tools
      .map((tool) => {
        const haystack = [tool.name, tool.slug, tool.description, tool.category, ...tool.keywords].join(" ").toLowerCase();
        const readyBoost = isToolReady(tool) ? 5 : 0;
        const score =
          words.reduce((total, word) => total + (haystack.includes(word) ? 2 : 0), 0) +
          (haystack.includes(intent) ? 10 : 0) +
          (tool.name.toLowerCase().startsWith(intent) ? 6 : 0);
        return { tool, score: score > 0 ? score + readyBoost : 0 };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || b.tool.popularity - a.tool.popularity)
      .slice(0, 10)
      .map((item) => item.tool);
  }, [query]);

  const remember = (value: string) => {
    if (!value.trim()) return;
    const next = [value.trim(), ...recent.filter((item) => item !== value.trim())].slice(0, 5);
    setRecent(next);
    try {
      localStorage.setItem("allkit-recent-searches", JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search tools"
      className="fixed inset-0 z-50 bg-zinc-950/50 p-4 backdrop-blur-sm"
      onMouseDown={onClose}
    >
      <div
        className="mx-auto mt-[10vh] max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-zinc-100 px-4 dark:border-zinc-800">
          <Search size={19} className="text-zinc-400" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && onClose()}
            placeholder={`Search ${readyTools.length} ready tools & ${tools.length} catalog entries...`}
            className="h-14 flex-1 bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-400 dark:text-zinc-100"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded border border-zinc-200 px-2 py-1 font-mono text-xs text-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-white"
          >
            ESC
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!query && recent.length > 0 && (
            <div className="px-2 pb-2">
              <p className="mb-1.5 flex items-center gap-2 px-2 text-xs font-medium text-zinc-400">
                <Clock3 size={12} /> Recent searches
              </p>
              <div className="flex flex-wrap gap-1.5 px-2">
                {recent.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setQuery(item)}
                    className="rounded-lg border border-zinc-200 px-2.5 py-1 text-xs text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}
          {results.length ? (
            results.map((tool) => {
              const isReady = isToolReady(tool);
              return (
                <Link
                  key={tool.slug}
                  href={`/tools/${tool.slug}`}
                  onClick={() => { remember(query || tool.name); onClose(); }}
                  className="group flex items-center rounded-xl px-3 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/70"
                >
                  <div className="mr-3 grid size-9 shrink-0 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                    <ToolIcon name={tool.icon} size={16} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">{tool.name}</p>
                    <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {tool.category} · {isReady ? "Ready" : tool.implementationStatus === "blocked" ? "Unavailable" : "Planned"} — {tool.description}
                    </p>
                  </div>
                  <ArrowRight size={15} className="ml-2 shrink-0 text-zinc-300 group-hover:text-zinc-700 dark:text-zinc-600 dark:group-hover:text-zinc-200" />
                </Link>
              );
            })
          ) : (
            <div className="px-4 py-10 text-center">
              <p className="font-semibold text-zinc-900 dark:text-zinc-100">No tools found</p>
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">Try “JSON”, “JWT”, “PDF”, “QR”, or “ZIP”.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
