import Header from "@/components/Header";

export default function FeedbackPage() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-xl flex-1 px-4 py-16 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-950 dark:text-white">Send feedback</h1>
        <form className="mt-6 space-y-4" action="mailto:feedback@allkit.example">
          <label className="block text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            Message
            <textarea
              name="message"
              required
              className="mt-2 h-36 w-full rounded-lg border border-zinc-200 bg-white p-3 text-sm dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
            />
          </label>
          <button
            type="submit"
            className="h-11 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            Open email app
          </button>
        </form>
      </main>
    </>
  );
}
