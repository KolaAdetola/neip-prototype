import Link from "next/link";
import { getActiveDatasets } from "@/lib/queries";

export default async function Footer() {
  let latest: Awaited<ReturnType<typeof getActiveDatasets>>[number] | undefined;
  try {
    latest = (await getActiveDatasets())[0];
  } catch {
    /* footer must never break a page */
  }
  return (
    <footer className="mt-16 border-t border-line bg-wash">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-8 text-sm text-ink-2 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <p className="font-display text-lg font-semibold text-ink">NEIP prototype</p>
          <p className="mt-1 max-w-md">
            A seven-day working prototype of a national energy-access dashboard. Built with Next.js, PostgreSQL and
            PostGIS.
          </p>
        </div>
        <div>
          <p className="font-semibold text-ink">Current dataset</p>
          {latest ? (
            <p className="mt-1">
              {latest.name}
              <br />
              <span className="text-ink-3">
                Loaded {new Date(latest.uploadedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })} · confidence: {latest.confidence}
              </span>
            </p>
          ) : (
            <p className="mt-1 text-ink-3">No dataset loaded.</p>
          )}
        </div>
        <div>
          <p className="font-semibold text-ink">Explore</p>
          <ul className="mt-1 space-y-1">
            <li><Link className="hover:underline" href="/about">Data &amp; methods</Link></li>
            <li><Link className="hover:underline" href="/api-docs">Public API</Link></li>
            <li><Link className="hover:underline" href="/admin">Admin sign-in</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-line px-4 py-3 text-center text-xs text-ink-3">
        Map tiles © OpenStreetMap contributors © CARTO · Map markers show approximate reference points, not boundaries
      </div>
    </footer>
  );
}
