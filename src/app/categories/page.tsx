import Link from "next/link";
import Header from "@/components/Header";
import ToolIcon from "@/components/ToolIcon";
import { categories } from "@/lib/tools";

export default function CategoriesPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <p className="text-sm font-semibold text-blue-600">Browse</p>
        <h1 className="mt-1 text-3xl font-bold">All categories</h1>
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {categories.map((category) => (
            <Link key={category.name} href={`/tools?category=${category.name}`} className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-white p-5 hover:border-zinc-300">
              <div className="grid size-10 place-items-center rounded-lg bg-zinc-100"><ToolIcon name={category.icon} /></div>
              <div><p className="font-semibold">{category.name}</p><p className="text-sm text-zinc-500">{category.count} tools</p></div>
            </Link>
          ))}
        </div>
      </main>
    </>
  );
}
