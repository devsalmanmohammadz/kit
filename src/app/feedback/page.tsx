import Header from "@/components/Header";

export default function FeedbackPage() {
  return <><Header /><main className="mx-auto max-w-xl px-4 py-16 sm:px-6"><h1 className="text-3xl font-bold">Send feedback</h1><form className="mt-6 space-y-4" action="mailto:feedback@allkit.example"><label className="block text-sm font-semibold">Message<textarea name="message" required className="mt-2 h-36 w-full rounded-lg border border-zinc-200 p-3" /></label><button className="h-11 rounded-lg bg-zinc-950 px-5 text-sm font-semibold text-white">Open email app</button></form></main></>;
}
