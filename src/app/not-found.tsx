import Link from "next/link";

export default function NotFound() {
  return <main className="grid min-h-[70vh] place-items-center text-center"><div><p className="text-6xl font-bold text-zinc-200">404</p><h1 className="mt-3 text-2xl font-bold">Tool not found</h1><Link href="/" className="mt-5 inline-block rounded-lg bg-zinc-950 px-5 py-3 text-sm font-semibold text-white">Back to ALLKIT</Link></div></main>;
}
