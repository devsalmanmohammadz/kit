import Header from "@/components/Header";

export default function PrivacyPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl flex-1 px-4 py-16 sm:px-6">
        <h1 className="text-4xl font-bold tracking-tight text-zinc-950 dark:text-white">Privacy Policy</h1>
        <p className="mt-5 text-base leading-8 text-zinc-600 dark:text-zinc-400">
          Tool inputs and files are processed locally inside your browser using native Web APIs. ALLKIT does not require account registration and never uploads your text or files to external servers. Saved favorites, recent history, and theme preferences stay strictly in your browser&apos;s localStorage.
        </p>
      </main>
    </>
  );
}
