import Link from "next/link";
import Dashboard from "@/components/Dashboard";
import YearSelect from "@/components/YearSelect";
import { getIndicators, getProjects, getStateTable, getYears, parseYear } from "@/lib/queries";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const sp = await searchParams;
  const years = await getYears();
  const year = parseYear(sp.year, years);

  if (year === null) {
    return (
      <div className="rounded-xl border border-line bg-card p-10 text-center">
        <h1 className="text-2xl font-semibold">No dataset loaded yet</h1>
        <p className="mx-auto mt-2 max-w-md text-ink-2">
          The database is empty. Run the seed script, or sign in to the admin area and upload a dataset.
        </p>
        <Link href="/admin" className="mt-5 inline-block rounded-md bg-forest-800 px-4 py-2 text-sm font-medium text-white">Go to admin</Link>
      </div>
    );
  }

  const [states, indicators, projects] = await Promise.all([getStateTable(year), getIndicators(), getProjects()]);

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">Energy access overview</p>
          <h1 className="mt-1 text-3xl font-semibold leading-tight sm:text-4xl">
            Electricity access across Nigeria’s states
          </h1>
          <p className="mt-2 max-w-2xl text-ink-2">
            Compare electricity access, grid reliability, clean cooking and energy infrastructure across the 36 states and the FCT.
          </p>
        </div>
        <YearSelect years={years} year={year} />
      </div>
      <Dashboard states={states} indicators={indicators} projects={projects} year={year} />
    </>
  );
}
