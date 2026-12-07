"use client";

import Link from "next/link";
import { Search, Menu, Moon, X } from "lucide-react";
import { useEffect, useState } from "react";
import SearchDialog from "./SearchDialog";

export default function Header() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center px-4 sm:px-6">
          <Link href="/" className="mr-8 flex items-center gap-2 text-xl font-bold tracking-tight">
            <span className="grid size-8 place-items-center rounded-lg bg-zinc-950 text-white">A</span>
            ALLKIT
          </Link>
          <nav className="hidden items-center gap-6 text-sm font-medium text-zinc-600 md:flex">
            <Link className="hover:text-zinc-950" href="/#tools">Tools</Link>
            <Link className="hover:text-zinc-950" href="/categories">Categories</Link>
            <Link className="hover:text-zinc-950" href="/#popular">Popular</Link>
            <Link className="hover:text-zinc-950" href="/about">About</Link>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setSearchOpen(true)}
              className="hidden h-9 items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-500 hover:border-zinc-300 sm:flex"
              aria-label="Search tools"
            >
              <Search size={15} />
              <span>Search tools</span>
              <kbd className="ml-4 rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[10px]">Ctrl K</kbd>
            </button>
            <button onClick={() => setSearchOpen(true)} className="grid size-9 place-items-center rounded-lg border border-zinc-200 sm:hidden" aria-label="Search">
              <Search size={17} />
            </button>
            <button onClick={() => setDark((value) => !value)} className="grid size-9 place-items-center rounded-lg border border-zinc-200" aria-label="Toggle theme">
              <Moon size={16} />
            </button>
            <button onClick={() => setMenuOpen((value) => !value)} className="grid size-9 place-items-center rounded-lg border border-zinc-200 md:hidden" aria-label="Menu">
              {menuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-zinc-100 px-4 py-3 text-sm font-medium md:hidden">
            <div className="flex flex-col gap-3">
              <Link href="/#tools">Tools</Link>
              <Link href="/#categories">Categories</Link>
              <Link href="/#popular">Popular</Link>
              <Link href="/about">About</Link>
            </div>
          </nav>
        )}
      </header>
      <SearchDialog open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
