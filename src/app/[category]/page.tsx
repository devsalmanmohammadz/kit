import { Suspense } from "react";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import ToolDirectoryClient from "@/components/ToolDirectoryClient";
import { categories } from "@/lib/tools";

export function generateStaticParams() {
  return categories.map((category) => ({ category: category.slug }));
}

async function CategoryContent({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const category = categories.find((item) => item.slug === slug);
  if (!category) notFound();

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 sm:px-6">
      <ToolDirectoryClient initialCategory={category.name} />
    </main>
  );
}

export default function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  return (
    <>
      <Header />
      <Suspense
        fallback={
          <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 sm:px-6">
            <p className="text-sm text-zinc-500">Loading category...</p>
          </main>
        }
      >
        <CategoryContent params={params} />
      </Suspense>
    </>
  );
}
