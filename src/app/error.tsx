"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="py-24 text-center">
      <p className="font-display text-2xl font-semibold">We couldn’t load this page.</p>
      <p className="mx-auto mt-2 max-w-md text-ink-2">
        The data service may be starting up. Wait a few seconds and try again.
      </p>
      <button onClick={reset} className="mt-6 rounded-md bg-forest-800 px-4 py-2 text-sm font-medium text-white">
        Try again
      </button>
    </div>
  );
}
