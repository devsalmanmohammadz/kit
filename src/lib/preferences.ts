"use client";

import { useCallback, useEffect, useState } from "react";

const FAVORITES_KEY = "allkit-favorites";
const RECENT_KEY = "allkit-recent-tools";
const THEME_KEY = "allkit-theme";
const PREFS_EVENT = "allkit-prefs-change";

function readList(key: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function writeList(key: string, values: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(values));
    window.dispatchEvent(new Event(PREFS_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordRecentTool(slug: string) {
  if (typeof window === "undefined" || !slug) return;
  const current = readList(RECENT_KEY);
  const next = [slug, ...current.filter((item) => item !== slug)].slice(0, 8);
  writeList(RECENT_KEY, next);
}

export function useToolPreferences() {
  const [favorites, setFavorites] = useState<string[]>([]);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    const sync = () => {
      setFavorites(readList(FAVORITES_KEY));
      setRecent(readList(RECENT_KEY));
    };
    sync();
    window.addEventListener(PREFS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PREFS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const toggleFavorite = useCallback((slug: string) => {
    const current = readList(FAVORITES_KEY);
    const next = current.includes(slug)
      ? current.filter((item) => item !== slug)
      : [slug, ...current];
    writeList(FAVORITES_KEY, next);
  }, []);

  const clearRecent = useCallback(() => {
    writeList(RECENT_KEY, []);
  }, []);

  return {
    favorites,
    recent,
    isFavorite: (slug: string) => favorites.includes(slug),
    toggleFavorite,
    clearRecent,
  };
}

export function useThemePreference() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => {
      const stored = window.localStorage.getItem(THEME_KEY);
      const initial = stored ? stored === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
      setDark(initial);
      document.documentElement.classList.toggle("dark", initial);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const toggleTheme = useCallback(() => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      try {
        window.localStorage.setItem(THEME_KEY, next ? "dark" : "light");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  return { dark, toggleTheme };
}
