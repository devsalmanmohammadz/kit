import Header from "@/components/Header";

export default function AboutPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl flex-1 px-4 py-16 sm:px-6">
        <p className="text-sm font-semibold text-blue-600 dark:text-blue-400">About ALLKIT</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-zinc-950 dark:text-white">Useful tools, one place.</h1>
        <p className="mt-5 text-base leading-8 text-zinc-600 dark:text-zinc-400">
          ALLKIT is a free collection of everyday browser utilities built on a local-first architecture. Common developer, data, PDF, image, design, and file tasks run directly in your browser without forcing sign-ups, uploads, or installations.
        </p>
      </main>
    </>
  );
}
