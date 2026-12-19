"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import MapLoader from "./MapLoader";
import MapLegend from "./MapLegend";
import RankChart from "./RankChart";
import ScatterPanel from "./ScatterPanel";
import StateTable from "./StateTable";
import StatusIcon from "./StatusIcon";
import type { IndicatorDef } from "@/lib/indicators";
import { HEADLINE_INDICATORS, PRIMARY_INDICATOR, formatValue, formatWithUnit } from "@/lib/indicators";
import { classBreaks, rankOf, summarize, type StateRow } from "@/lib/stats";
import type { ProjectRow } from "@/lib/queries";
import { ordinal, signed } from "@/lib/format";
import { STATUS_STYLE } from "@/lib/status";

interface Props {
  states: StateRow[];
  indicators: IndicatorDef[];
  projects: ProjectRow[];
  year: number;
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "plain" | "accent" }) {
  return (
    <div className={`rounded-xl border p-4 ${tone === "accent" ? "border-forest-800 bg-forest-800 text-white" : "border-line bg-card"}`}>
      <p className={`text-xs font-medium uppercase tracking-wide ${tone === "accent" ? "text-forest-200" : "text-ink-3"}`}>{label}</p>
      <p className="num mt-1.5 font-display text-3xl font-semibold leading-none">{value}</p>
      {sub && <p className={`mt-2 text-xs leading-snug ${tone === "accent" ? "text-forest-100" : "text-ink-3"}`}>{sub}</p>}
    </div>
  );
}

export default function Dashboard({ states, indicators, projects, year }: Props) {
  const [code, setCode] = useState(PRIMARY_INDICATOR);
  const [selected, setSelected] = useState<string | null>(null);
  const [showProjects, setShowProjects] = useState(false);

  const headline = HEADLINE_INDICATORS.filter((h) => indicators.some((i) => i.code === h.code));
  const ind = headline.find((i) => i.code === code) ?? headline[0];
  const sum = useMemo(() => summarize(states, ind.code), [states, ind.code]);
  const breaks = useMemo(
    () => classBreaks(states.map((s) => s.values[ind.code]).filter((v): v is number => typeof v === "number"), 5, ind.kind === "percent" ? "percent" : "other"),
    [states, ind.code, ind.kind],
  );
  const sel = states.find((s) => s.code === selected) ?? null;
  const selRank = sel ? rankOf(states, ind.code, sel.code) : null;
  const total = states.reduce((a, s) => a + (s.values[ind.code] ?? 0), 0);

  const headlineKpi =
    ind.kind === "percent"
      ? {
          label: `National ${ind.label.toLowerCase()}`,
          value: formatValue(sum.weightedMean ?? sum.mean, { ...ind, decimals: 1 }),
          sub: sum.weightedMean !== null ? `Population-weighted · simple state mean ${formatValue(sum.mean, { ...ind, decimals: 1 })}` : "Simple mean across states",
        }
      : ind.kind === "count"
        ? { label: `Total ${ind.label.toLowerCase()}`, value: total.toLocaleString("en-GB"), sub: `${formatValue(sum.mean, { ...ind, decimals: 1 })} per state on average` }
        : { label: `Average ${ind.label.toLowerCase()}`, value: formatValue(sum.mean, { ...ind, decimals: 1 }), sub: `${ind.unit} · simple mean across states` };

  const projTotals = useMemo(
    () => ({ n: projects.length, kw: projects.reduce((a, p) => a + p.capacityKw, 0) }),
    [projects],
  );

  return (
    <div className="space-y-6">
      {/* Indicator picker */}
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div role="group" aria-label="Choose an indicator" className="flex min-w-max gap-1.5">
          {headline.map((i) => (
            <button
              key={i.code}
              type="button"
              aria-pressed={i.code === ind.code}
              onClick={() => setCode(i.code)}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors ${
                i.code === ind.code ? "border-forest-800 bg-forest-800 text-white" : "border-line-strong bg-card text-ink-2 hover:border-forest-700 hover:text-ink"
              }`}
            >
              {i.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi tone="accent" label={headlineKpi.label} value={headlineKpi.value} sub={headlineKpi.sub} />
        <Kpi label={`Highest · ${ind.shortLabel}`} value={sum.max ? formatValue(sum.max.value, ind) : "—"} sub={sum.max?.name} />
        <Kpi label={`Lowest · ${ind.shortLabel}`} value={sum.min ? formatValue(sum.min.value, ind) : "—"} sub={sum.min?.name} />
        <Kpi label="Demo projects" value={projTotals.n.toLocaleString("en-GB")} sub={`${projTotals.kw.toLocaleString("en-GB")} kW combined capacity`} />
      </div>

      {/* Map + ranking */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <section aria-labelledby="map-h" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="map-h" className="text-xl font-semibold">Where {ind.label.toLowerCase()} is highest and lowest</h2>
              <p className="text-sm text-ink-3">Select a marker for details. Markers are approximate state reference points, not boundaries.</p>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={showProjects} onChange={(e) => setShowProjects(e.target.checked)} className="h-4 w-4 accent-forest-700" />
              Show demo projects
            </label>
          </div>
          <div className="h-[420px] overflow-hidden rounded-xl border border-line sm:h-[560px]">
            <MapLoader
              states={states}
              indicator={ind}
              breaks={breaks}
              selected={selected}
              onSelect={setSelected}
              projects={showProjects ? projects : []}
              label={`Map of Nigeria showing ${ind.label} by state`}
            />
          </div>
          <MapLegend indicator={ind} breaks={breaks} />
          {showProjects && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-label="Project status key">
              {Object.keys(STATUS_STYLE).map((s) => (
                <li key={s} className="flex items-center gap-1.5">
                  <StatusIcon status={s} /> {s}
                </li>
              ))}
            </ul>
          )}

          {/* Selected state */}
          <div className="rounded-xl border border-line bg-card p-4" aria-live="polite">
            {sel ? (
              <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
                <div>
                  <p className="text-xs uppercase tracking-wide text-ink-3">{sel.code} · {year}</p>
                  <h3 className="font-display text-2xl font-semibold">{sel.name}</h3>
                  <p className="num mt-1 text-3xl font-semibold text-forest-800">
                    {formatWithUnit(sel.values[ind.code], ind)}
                    <span className="ml-2 text-sm font-normal text-ink-3">{ind.label}</span>
                  </p>
                  <p className="mt-1 text-sm text-ink-2">
                    {selRank ? `${ordinal(selRank.rank)} of ${selRank.of} states` : "No data for this indicator"}
                    {sum.mean !== null && typeof sel.values[ind.code] === "number" && (
                      <>
                        {" · "}
                        <span className="num">
                          {signed(sel.values[ind.code] - sum.mean, ind.decimals)}
                          {ind.kind === "percent" ? " pts" : ""} vs state mean
                        </span>
                      </>
                    )}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2 text-sm">
                    <Link href={`/states/${sel.code}`} className="rounded-md bg-forest-800 px-3 py-1.5 font-medium text-white hover:bg-forest-900">Open state profile</Link>
                    <Link href={`/compare?states=${sel.code}`} className="rounded-md border border-line-strong px-3 py-1.5 font-medium hover:bg-wash">Compare</Link>
                    <button type="button" onClick={() => setSelected(null)} className="rounded-md px-3 py-1.5 text-ink-3 hover:text-ink">Clear</button>
                  </div>
                </div>
                <dl className="grid min-w-52 grid-cols-[1fr_auto] gap-x-4 gap-y-1 self-start text-sm">
                  {indicators.filter((i) => i.code !== ind.code).map((i) => (
                    <div key={i.code} className="contents">
                      <dt className="text-ink-3">{i.shortLabel}</dt>
                      <dd className="num text-right font-medium">{formatWithUnit(sel.values[i.code], i)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-ink-2">Select a state on the map or in the chart to see its profile here.</p>
                <label className="flex items-center gap-2 text-sm">
                  <span className="text-ink-3">Or choose</span>
                  <select value="" onChange={(e) => setSelected(e.target.value || null)} className="rounded-md border border-line-strong bg-card px-2 py-1.5 text-sm">
                    <option value="">State…</option>
                    {states.map((s) => (
                      <option key={s.code} value={s.code}>{s.name}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </div>
        </section>

        <section aria-labelledby="rank-h" className="space-y-3">
          <div>
            <h2 id="rank-h" className="text-xl font-semibold">Ranking by state</h2>
            <p className="text-sm text-ink-3">{ind.label}, highest first. Dashed line marks the state mean.</p>
          </div>
          <div className="rounded-xl border border-line bg-card p-3">
            <RankChart states={states} indicator={ind} breaks={breaks} selected={selected} onSelect={setSelected} mean={sum.mean} />
          </div>
        </section>
      </div>

      {/* Relationships */}
      <section aria-labelledby="rel-h" className="rounded-xl border border-line bg-card p-4 sm:p-5">
        <h2 id="rel-h" className="mb-1 text-xl font-semibold">Compare two indicators</h2>
        <p className="mb-4 text-sm text-ink-3">Pick any two indicators to see how states line up.</p>
        <ScatterPanel states={states} indicators={indicators} selected={selected} onSelect={setSelected} />
      </section>

      {/* Table view */}
      <section aria-labelledby="tbl-h">
        <details className="group rounded-xl border border-line bg-card p-4 sm:p-5">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3">
            <span>
              <h2 id="tbl-h" className="text-xl font-semibold">Data table</h2>
              <span className="text-sm text-ink-3">All {states.length} states and every indicator, with each row’s data status.</span>
            </span>
            <span aria-hidden className="text-ink-3 transition-transform group-open:rotate-180">▾</span>
          </summary>
          <div className="mt-4">
            <StateTable states={states} indicators={indicators} year={year} />
          </div>
        </details>
      </section>
    </div>
  );
}
