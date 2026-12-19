import type { Metadata } from "next";
import { getActiveDatasets, getIndicators } from "@/lib/queries";
import { DEMO_NOTICE, DEMO_NOTICE_LONG } from "@/lib/constants";
import { PROJECT_STATUSES, PROJECT_TYPES } from "@/lib/validation";

export const metadata: Metadata = { title: "Data & methods" };
export const dynamic = "force-dynamic";

const confidenceLabel: Record<string, string> = { synthetic: "Synthetic (fictional)", low: "Low", medium: "Medium", high: "High" };

export default async function AboutPage() {
  const [datasets, indicators] = await Promise.all([getActiveDatasets(), getIndicators()]);
  const h2 = "mt-10 text-2xl font-semibold";
  return (
    <article className="mx-auto max-w-4xl pb-6">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">Data &amp; methods</p>
      <h1 className="mt-1 text-3xl font-semibold sm:text-4xl">What you are looking at</h1>

      <div role="note" className="mt-5 rounded-xl border border-amber-line bg-amber-wash p-4 text-amber-ink">
        <p className="font-semibold">{DEMO_NOTICE}</p>
        <p className="mt-1 text-sm">{DEMO_NOTICE_LONG}</p>
      </div>

      <h2 className={h2}>Datasets currently loaded</h2>
      <p className="mt-1 text-ink-2">Every upload records where the data came from and how much to trust it. The newest active dataset wins when two cover the same state, indicator and year.</p>
      <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-wash text-left text-xs uppercase tracking-wide text-ink-2">
            <tr>{["Dataset", "Source", "Level", "Confidence", "Rows", "Loaded"].map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {datasets.map((d) => (
              <tr key={d.id} className="align-top">
                <th scope="row" className="px-3 py-2 text-left font-medium">{d.name}{d.methodology && <span className="mt-0.5 block text-xs font-normal text-ink-3">{d.methodology}</span>}</th>
                <td className="px-3 py-2">{d.source}</td>
                <td className="px-3 py-2">{d.geographicLevel}</td>
                <td className="px-3 py-2">{confidenceLabel[d.confidence] ?? d.confidence}</td>
                <td className="num px-3 py-2">{d.stateRows} states · {d.projectRows} projects</td>
                <td className="num px-3 py-2 whitespace-nowrap">{new Date(d.uploadedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</td>
              </tr>
            ))}
            {datasets.length === 0 && <tr><td colSpan={6} className="px-3 py-6 text-center text-ink-3">No dataset loaded.</td></tr>}
          </tbody>
        </table>
      </div>

      <h2 className={h2}>Indicators</h2>
      <dl className="mt-3 divide-y divide-line rounded-xl border border-line bg-card">
        {indicators.map((i) => (
          <div key={i.code} className="grid gap-1 px-4 py-3 sm:grid-cols-[14rem_1fr]">
            <dt className="font-medium">{i.label} <span className="font-normal text-ink-3">({i.unit})</span><span className="block text-xs font-normal text-ink-3 num">{i.code}</span></dt>
            <dd className="text-sm text-ink-2">{i.description}</dd>
          </div>
        ))}
      </dl>

      <h2 className={h2}>How the numbers are calculated</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-2">
        <li><strong className="text-ink">National figure for percentages</strong> is population-weighted: each state’s value is weighted by its (illustrative) population. The simple mean of the states is shown beside it.</li>
        <li><strong className="text-ink">Counts</strong> (mini-grid sites, solar projects) are added up across states. <strong className="text-ink">Tariff</strong> uses a simple mean.</li>
        <li><strong className="text-ink">Rank</strong> 1 is the highest value. States with equal values share a rank.</li>
        <li><strong className="text-ink">Map colours</strong> use five equal-width classes from light to dark green. The legend shows the exact range of each class, and the same classes colour the ranking bars.</li>
        <li><strong className="text-ink">Distances</strong> (nearest states, “what’s near a point”) are measured by PostGIS on the WGS84 ellipsoid, between reference points.</li>
      </ul>

      <h2 className={h2}>Geography</h2>
      <p className="mt-2 text-ink-2">The supplied dataset gives one approximate reference point per state, not boundary polygons, so the map shows markers rather than shaded areas. A marker should not be read as the state’s extent or capital. Swapping in real boundaries later is a data change (a polygon column and a loader), not a redesign.</p>

      <h2 className={h2}>What the admin upload checks</h2>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-ink-2">
        <li>Required columns are present; unrecognised columns are ignored with a warning.</li>
        <li>Percentages are between 0 and 100; counts are whole numbers ≥ 0; other values are ≥ 0.</li>
        <li>Latitude is between −90 and 90 and longitude between −180 and 180 (a warning is raised if a point is outside Nigeria’s approximate bounds).</li>
        <li>State names must match the stored reference states; no duplicate state/year rows; project IDs are unique.</li>
        <li>Every row must keep its <code className="rounded bg-wash px-1">data_status</code> label so provenance is never lost.</li>
        <li>Known project statuses: {PROJECT_STATUSES.join(", ")}. Known types: {PROJECT_TYPES.join(", ")}.</li>
        <li>Nothing is published until the administrator reviews the checks and confirms. A dataset can be revoked later, which brings back the values it replaced.</li>
      </ul>

      <h2 className={h2}>Limitations</h2>
      <ul className="mt-3 list-disc space-y-1.5 pl-5 text-ink-2">
        <li>All current values are synthetic; patterns in charts are illustrative only.</li>
        <li>No uncertainty ranges, survey margins or time series: the sample covers a single reporting year.</li>
        <li>Admin access uses one shared password, which is suitable for a prototype but not for production.</li>
      </ul>

      <h2 className={h2}>Credits</h2>
      <p className="mt-2 text-ink-2">Map tiles © OpenStreetMap contributors and © CARTO. Built with Next.js, React, Leaflet, Recharts, PostgreSQL and PostGIS.</p>
    </article>
  );
}
