"use client";

import { useEffect } from "react";
import { Star } from "lucide-react";
import { recordRecentTool, useToolPreferences } from "@/lib/preferences";

export default function ToolPageHeaderActions({ slug, name }: { slug: string; name: string }) {
  const { isFavorite, toggleFavorite } = useToolPreferences();
  const fav = isFavorite(slug);

  useEffect(() => {
    recordRecentTool(slug);
  }, [slug]);

  return (
    <button
      type="button"
      onClick={() => toggleFavorite(slug)}
      aria-label={fav ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      aria-pressed={fav}
      className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition ${
        fav
          ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
          : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700"
      }`}
    >
      <Star size={14} className={fav ? "fill-amber-500 text-amber-500" : ""} />
      {fav ? "Saved" : "Save"}
    </button>
  );
}
