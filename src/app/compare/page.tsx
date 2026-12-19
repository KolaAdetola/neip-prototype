import type { Metadata } from "next";
import CompareClient from "@/components/CompareClient";
import YearSelect from "@/components/YearSelect";
import { getIndicators, getStateTable, getYears, parseYear } from "@/lib/queries";
import { PRIMARY_INDICATOR } from "@/lib/indicators";

export const metadata: Metadata = { title: "Compare states" };
export const dynamic = "force-dynamic";

export default async function ComparePage({ searchParams }: { searchParams: Promise<{ states?: string; year?: string }> }) {
  const sp = await searchParams;
  const years = await getYears();
  const year = parseYear(sp.year, years);
  if (year === null) return <p className="py-16 text-center text-ink-2">No dataset loaded yet.</p>;
  const [states, indicators] = await Promise.all([getStateTable(year), getIndicators()]);

  const valid = new Set(states.map((s) => s.code));
  let initial = (sp.states ?? "").split(",").map((c) => c.trim().toUpperCase()).filter((c) => valid.has(c));
  initial = [...new Set(initial)].slice(0, 5);
  if (initial.length === 0) {
    // Sensible default: the states with the highest and lowest electricity access.
    const ranked = states.filter((s) => typeof s.values[PRIMARY_INDICATOR] === "number").sort((a, b) => b.values[PRIMARY_INDICATOR] - a.values[PRIMARY_INDICATOR]);
    initial = ranked.length >= 2 ? [ranked[0].code, ranked[ranked.length - 1].code] : [];
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">Compare</p>
          <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">Put states side by side</h1>
          <p className="mt-2 max-w-2xl text-ink-2">Choose up to five states. The address updates as you go, so you can share the exact comparison.</p>
        </div>
        <YearSelect years={years} year={year} />
      </div>
      <CompareClient states={states} indicators={indicators} initial={initial} year={year} />
    </>
  );
}
