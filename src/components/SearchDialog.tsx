"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, ArrowRight, Clock3 } from "lucide-react";
import Link from "next/link";
import { tools } from "@/lib/tools";

export default function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      setRecent(JSON.parse(localStorage.getItem("allkit-recent-searches") || "[]"));
    }, 0);
    return () => window.clearTimeout(timeout);
  }, []);

  const results = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return tools.filter((tool) => tool.featured).slice(0, 7);
    const intent = normalized
      .replace("make image smaller", "image compress")
      .replace("reduce photo size", "image compress")
      .replace("change png to jpg", "png to jpg")
      .replace("calculate emi", "emi calculator");
    const words = intent.split(/\s+/).filter(Boolean);
    return tools
      .map((tool) => {
        const haystack = [tool.name, tool.description, tool.category, ...tool.keywords].join(" ").toLowerCase();
        const score = words.reduce((total, word) => total + (haystack.includes(word) ? 2 : 0), 0)
          + (haystack.includes(intent) ? 10 : 0);
        return { tool, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || b.tool.popularity - a.tool.popularity)
      .slice(0, 8)
      .map((item) => item.tool);
  }, [query]);

  const remember = (value: string) => {
    if (!value.trim()) return;
    const next = [value.trim(), ...recent.filter((item) => item !== value.trim())].slice(0, 5);
    setRecent(next);
    localStorage.setItem("allkit-recent-searches", JSON.stringify(next));
  };

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/30 p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <div className="mx-auto mt-[10vh] max-w-xl overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-zinc-100 px-4">
          <Search size={19} className="text-zinc-400" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && onClose()}
            placeholder="Search 100+ tools..."
            className="h-14 flex-1 outline-none"
          />
          <button onClick={onClose} className="rounded border border-zinc-200 px-2 py-1 text-xs text-zinc-500">ESC</button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!query && recent.length > 0 && (
            <div className="px-2 pb-2">
              <p className="mb-2 flex items-center gap-2 px-2 text-xs font-semibold uppercase tracking-wide text-zinc-400"><Clock3 size={12} /> Recent searches</p>
              {recent.map((item) => (
                <button key={item} onClick={() => setQuery(item)} className="block w-full rounded-lg px-3 py-2 text-left text-sm text-zinc-600 hover:bg-zinc-50">{item}</button>
              ))}
            </div>
          )}
          {results.length ? results.map((tool) => (
            <Link
              key={tool.id}
              href={`/tools/${tool.id}`}
              onClick={() => remember(query || tool.name)}
              className="group flex items-center rounded-xl px-3 py-3 hover:bg-zinc-50"
            >
              <div className="mr-3 grid size-9 place-items-center rounded-lg border border-zinc-200 bg-white text-zinc-600"><Search size={16} /></div>
              <div className="min-w-0">
                <p className="font-semibold">{tool.name}</p>
                <p className="truncate text-sm text-zinc-500">{tool.description}</p>
              </div>
              <ArrowRight size={16} className="ml-auto text-zinc-300 group-hover:text-zinc-700" />
            </Link>
          )) : (
            <div className="px-4 py-10 text-center">
              <p className="font-semibold">No tools found</p>
              <p className="mt-1 text-sm text-zinc-500">Try “JSON”, “color”, or “calculator”.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
