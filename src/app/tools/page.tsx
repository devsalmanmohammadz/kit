import { Suspense } from "react";
import Header from "@/components/Header";
import ToolDirectoryClient from "@/components/ToolDirectoryClient";

async function ToolsDirectory({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  return (
    <>
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 sm:px-6">
        <ToolDirectoryClient initialCategory={category} />
      </main>
    </>
  );
}

export default function ToolsPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  return (
    <Suspense
      fallback={
        <>
          <Header />
          <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
            <p className="text-sm text-zinc-500">Loading tool directory...</p>
          </main>
        </>
      }
    >
      <ToolsDirectory searchParams={searchParams} />
    </Suspense>
  );
}
