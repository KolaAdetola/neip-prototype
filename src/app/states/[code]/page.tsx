import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import YearSelect from "@/components/YearSelect";
import StatusIcon from "@/components/StatusIcon";
import { getIndicators, getNearbyStates, getProjects, getStateName, getStateTable, getYears, parseYear } from "@/lib/queries";
import { formatValue, formatWithUnit, type IndicatorDef } from "@/lib/indicators";
import { rankOf, summarize, type StateRow } from "@/lib/stats";
import { ordinal, signed } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ code: string }> }): Promise<Metadata> {
  const { code } = await params;
  // Metadata resolves before the page streams, so an unknown code here still gets a real 404 status.
  const state = await getStateName(code);
  if (!state) notFound();
  return { title: `${state.name} (${state.code})` };
}

/** Bullet bar: the state's value against the range of all states, with a tick for the state mean. Plain HTML, no chart library. */
function Bullet({ rows, ind, value, mean }: { rows: StateRow[]; ind: IndicatorDef; value: number; mean: number | null }) {
  const vals = rows.map((r) => r.values[ind.code]).filter((v): v is number => typeof v === "number");
  const lo = ind.kind === "percent" ? 0 : 0;
  const hi = ind.kind === "percent" ? 100 : Math.max(...vals);
  const pos = (v: number) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo || 1)) * 100))}%`;
  return (
    <div className="relative mt-3 h-2.5 rounded-full bg-wash" role="img" aria-label={`${formatWithUnit(value, ind)}; state mean ${formatWithUnit(mean ?? undefined, ind)}`}>
      <div className="absolute inset-y-0 left-0 rounded-full bg-forest-600" style={{ width: pos(value) }} />
      {mean !== null && <div className="absolute -inset-y-1 w-0.5 bg-ink-2" style={{ left: pos(mean) }} title={`State mean ${formatWithUnit(mean, ind)}`} />}
    </div>
  );
}

export default async function StatePage({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ year?: string }> }) {
  const { code } = await params;
  const sp = await searchParams;
  const years = await getYears();
  const year = parseYear(sp.year, years);
  if (year === null) notFound();

  const [rows, indicators] = await Promise.all([getStateTable(year), getIndicators()]);
  const state = rows.find((r) => r.code.toLowerCase() === code.toLowerCase());
  if (!state) notFound();
  const [nearby, projects] = await Promise.all([getNearbyStates(state.code), getProjects({ state: state.code })]);

  const cards = indicators.filter((i) => i.code !== "population_millions");
  const pop = indicators.find((i) => i.code === "population_millions");

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-ink-3">
        <Link href="/" className="hover:underline">Overview</Link> <span aria-hidden>/</span> <span className="text-ink-2">{state.name}</span>
      </nav>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">{state.code} · {year}</p>
          <h1 className="mt-1 text-4xl font-semibold sm:text-5xl">{state.name}</h1>
          <p className="mt-2 text-sm text-ink-2">
            Reference point <span className="num">{state.lat.toFixed(4)}°N, {state.lng.toFixed(4)}°E</span>
            {pop && typeof state.values[pop.code] === "number" && <> · population <span className="num">{formatWithUnit(state.values[pop.code], pop)}</span> (illustrative)</>}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <YearSelect years={years} year={year} />
          <Link href={`/compare?states=${state.code}`} className="rounded-md bg-forest-800 px-3.5 py-2 text-sm font-medium text-white hover:bg-forest-900">Compare this state</Link>
        </div>
      </div>

      <section aria-label="Indicators" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((i) => {
          const v = state.values[i.code];
          const s = summarize(rows, i.code);
          const r = rankOf(rows, i.code, state.code);
          const diff = typeof v === "number" && s.mean !== null ? v - s.mean : null;
          return (
            <article key={i.code} className="rounded-xl border border-line bg-card p-4">
              <h2 className="font-sans text-sm font-semibold text-ink-2" style={{ fontFamily: "var(--font-sans)", letterSpacing: 0 }}>{i.label}</h2>
              <p className="num mt-1 font-display text-4xl font-semibold text-forest-800">{formatValue(v, i)}<span className="ml-1.5 text-base font-normal text-ink-3">{i.kind === "percent" ? "" : i.unit}</span></p>
              {typeof v === "number" && <Bullet rows={rows} ind={i} value={v} mean={s.mean} />}
              <p className="mt-3 text-sm text-ink-2">
                {r ? <>{ordinal(r.rank)} of {r.of} states</> : "No data"}
                {diff !== null && (
                  <>
                    {" · "}
                    <span className="num">
                      <span aria-hidden>{diff > 0 ? "▲" : diff < 0 ? "▼" : "•"}</span> {signed(diff, i.decimals)}{i.kind === "percent" ? " pts" : ""} {diff > 0 ? "above" : diff < 0 ? "below" : "at"} mean
                    </span>
                  </>
                )}
              </p>
            </article>
          );
        })}
      </section>
      <p className="mt-2 text-xs text-ink-3">Rank 1 = highest value. The tick on each bar marks the mean of all states. Data status: {state.dataStatus ?? "—"}.</p>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section aria-labelledby="near-h" className="rounded-xl border border-line bg-card p-4">
          <h2 id="near-h" className="text-xl font-semibold">Nearest states</h2>
          <p className="mb-3 text-sm text-ink-3">Distance between reference points, calculated by PostGIS on the WGS84 ellipsoid.</p>
          <ol className="divide-y divide-line">
            {nearby.map((n) => {
              const other = rows.find((r) => r.code === n.code);
              const a = state.values["electricity_access_pct"];
              const b = other?.values["electricity_access_pct"];
              return (
                <li key={n.code} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <Link href={`/states/${n.code}`} className="font-medium text-forest-800 hover:underline">{n.name}</Link>
                  <span className="num text-ink-3">
                    {typeof b === "number" ? `${b}% access` : ""}
                    {typeof a === "number" && typeof b === "number" ? ` (${signed(b - a)} pts)` : ""} · {n.km} km
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        <section aria-labelledby="proj-h" className="rounded-xl border border-line bg-card p-4">
          <h2 id="proj-h" className="text-xl font-semibold">Demo projects in {state.name}</h2>
          {projects.length === 0 ? (
            <p className="mt-2 text-sm text-ink-2">No demonstration projects are recorded for this state.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[480px] text-sm">
                <thead className="text-left text-xs uppercase tracking-wide text-ink-2">
                  <tr><th className="py-1.5 pr-3 font-semibold">ID</th><th className="px-3 py-1.5 font-semibold">Type</th><th className="px-3 py-1.5 font-semibold">Status</th><th className="px-3 py-1.5 text-right font-semibold">kW</th><th className="py-1.5 pl-3 text-right font-semibold">Beneficiaries</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {projects.map((p) => (
                    <tr key={p.projectId}>
                      <td className="num py-1.5 pr-3 font-medium">{p.projectId}</td>
                      <td className="px-3 py-1.5">{p.projectType}</td>
                      <td className="px-3 py-1.5"><StatusIcon status={p.status} /> {p.status}</td>
                      <td className="num px-3 py-1.5 text-right">{p.capacityKw.toLocaleString("en-GB")}</td>
                      <td className="num py-1.5 pl-3 text-right">{p.beneficiaries.toLocaleString("en-GB")}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-2 text-xs text-ink-3">{projects[0].dataStatus}</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
