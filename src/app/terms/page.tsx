import Header from "@/components/Header";

export default function TermsPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-3xl flex-1 px-4 py-16 sm:px-6">
        <h1 className="text-4xl font-bold tracking-tight text-zinc-950 dark:text-white">Terms</h1>
        <p className="mt-5 text-base leading-8 text-zinc-600 dark:text-zinc-400">
          ALLKIT tools are provided for general utility use without warranties. Always verify critical financial, cryptographic, or compliance outputs independently.
        </p>
      </main>
    </>
  );
}
