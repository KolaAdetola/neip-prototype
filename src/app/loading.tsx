export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <div className="h-9 w-72 animate-pulse rounded bg-wash" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-wash" />
        ))}
      </div>
      <div className="h-[420px] animate-pulse rounded-xl bg-wash" />
      <span className="sr-only">Loading…</span>
    </div>
  );
}
