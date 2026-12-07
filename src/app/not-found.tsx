import Link from "next/link";
import Header from "@/components/Header";

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="grid min-h-[70vh] flex-1 place-items-center px-4 text-center">
        <div>
          <p className="font-mono text-6xl font-bold text-zinc-300 dark:text-zinc-700">404</p>
          <h1 className="mt-3 text-2xl font-bold text-zinc-950 dark:text-white">Tool not found</h1>
          <Link
            href="/tools"
            className="mt-5 inline-block rounded-lg bg-zinc-950 px-5 py-3 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Browse all tools
          </Link>
        </div>
      </main>
    </>
  );
}
