import Link from "next/link";

export default function NotFound() {
  return (
    <div className="py-24 text-center">
      <p className="font-display text-5xl font-semibold text-forest-800" aria-hidden>404</p>
      <h1 className="mt-3 text-2xl font-semibold">Page not found</h1>
      <p className="mt-2 text-ink-2">That page or state does not exist.</p>
      <Link href="/" className="mt-6 inline-block rounded-md bg-forest-800 px-4 py-2 text-sm font-medium text-white">
        Back to the overview
      </Link>
    </div>
  );
}
