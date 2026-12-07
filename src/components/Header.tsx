"use client";

import Link from "next/link";
import { Menu, Moon, Search, Sun, X } from "lucide-react";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useThemePreference } from "@/lib/preferences";

const SearchDialog = dynamic(() => import("./SearchDialog"));

export default function Header() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { dark, toggleTheme } = useThemePreference();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    const onOpenSearch = () => setSearchOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("allkit-open-search", onOpenSearch);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("allkit-open-search", onOpenSearch);
    };
  }, []);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/90 backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-950/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2.5 whitespace-nowrap text-lg font-bold tracking-tight text-zinc-950 dark:text-white"
          >
            <span className="grid size-8 place-items-center rounded-lg bg-zinc-950 text-sm font-bold text-white dark:bg-white dark:text-zinc-950">
              A
            </span>
            ALLKIT
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-zinc-600 dark:text-zinc-400 md:flex">
            <Link className="whitespace-nowrap shrink-0 transition hover:text-zinc-950 dark:hover:text-white" href="/tools">
              Tools
            </Link>
            <Link className="whitespace-nowrap shrink-0 transition hover:text-zinc-950 dark:hover:text-white" href="/categories">
              Categories
            </Link>
            <Link className="whitespace-nowrap shrink-0 transition hover:text-zinc-950 dark:hover:text-white" href="/implementation">
              Status
            </Link>
            <Link className="whitespace-nowrap shrink-0 transition hover:text-zinc-950 dark:hover:text-white" href="/about">
              About
            </Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-500 transition hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-100 sm:flex"
              aria-label="Search tools"
            >
              <Search size={15} />
              <span>Search tools</span>
              <kbd className="ml-3 rounded border border-zinc-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-zinc-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400">
                Ctrl K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="grid size-9 place-items-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 sm:hidden"
              aria-label="Search tools"
            >
              <Search size={17} />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="grid size-9 place-items-center rounded-lg border border-zinc-200 text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900"
              aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
            >
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              className="grid size-9 place-items-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-900 md:hidden"
              aria-label="Toggle navigation menu"
            >
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-zinc-100 bg-white px-4 py-3 text-sm font-medium dark:border-zinc-800 dark:bg-zinc-950 md:hidden">
            <div className="flex flex-col gap-3">
              <Link href="/tools" onClick={() => setMenuOpen(false)}>Tools</Link>
              <Link href="/categories" onClick={() => setMenuOpen(false)}>Categories</Link>
              <Link href="/implementation" onClick={() => setMenuOpen(false)}>Status</Link>
              <Link href="/about" onClick={() => setMenuOpen(false)}>About</Link>
            </div>
          </nav>
        )}
      </header>
      {searchOpen && <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />}
    </>
  );
}
