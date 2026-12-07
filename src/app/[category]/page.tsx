import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "@/components/Header";
import ToolIcon from "@/components/ToolIcon";
import { categories, categoryEntries } from "@/lib/tools";

export function generateStaticParams() {
  return categories.map((category) => ({ category: category.slug }));
}

export default async function CategoryPage({ params }: { params: Promise<{ category: string }> }) {
  const { category: slug } = await params;
  const category = categories.find((item) => item.slug === slug);
  if (!category) notFound();
  const entries = categoryEntries.filter((tool) => tool.category === category.name);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <p className="text-sm font-semibold text-blue-600">{category.name}</p>
        <h1 className="mt-1 text-3xl font-bold">{category.name} tools</h1>
        <p className="mt-2 text-zinc-500">{category.description}</p>
        <div className="mt-3 text-sm font-semibold text-zinc-400">{entries.length} tools</div>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {entries.map((tool) => (
            <Link key={`${tool.slug}-${tool.category}`} href={`/tools/${tool.slug}`} className="group rounded-xl border border-zinc-200 bg-white p-5 transition hover:-translate-y-0.5 hover:shadow-lg">
              <div className="mb-4 grid size-10 place-items-center rounded-lg bg-zinc-100 text-zinc-700 group-hover:bg-zinc-950 group-hover:text-white"><ToolIcon name={tool.icon} /></div>
              <h2 className="font-semibold">{tool.name}</h2>
              <p className="mt-1 line-clamp-2 text-sm text-zinc-500">{tool.description}</p>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
