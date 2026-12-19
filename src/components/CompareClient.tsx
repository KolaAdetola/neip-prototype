"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { StateRow } from "@/lib/stats";
import { summarize } from "@/lib/stats";
import type { IndicatorDef } from "@/lib/indicators";
import { formatValue, formatWithUnit } from "@/lib/indicators";

/** Categorical slots 1-5 (validated adjacent pairs). A state keeps its colour for as long as it stays selected. */
const SLOT_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];
const MAX = 5;

const GROUPS: { title: string; unit: string; codes: string[]; percent?: boolean }[] = [
  { title: "Access, reliability and clean cooking", unit: "%", codes: ["electricity_access_pct", "grid_supply_reliability_pct", "clean_cooking_access_pct"], percent: true },
  { title: "Infrastructure counts", unit: "count", codes: ["mini_grid_sites", "solar_public_facility_projects"] },
  { title: "Average tariff", unit: "NGN/kWh", codes: ["illustrative_average_tariff_ngn_kwh"] },
  { title: "Population", unit: "million", codes: ["population_millions"] },
];

export default function CompareClient({ states, indicators, initial, year }: { states: StateRow[]; indicators: IndicatorDef[]; initial: string[]; year: number }) {
  const [slots, setSlots] = useState<Record<string, number>>(() => Object.fromEntries(initial.map((c, i) => [c, i])));
  const [copied, setCopied] = useState(false);
  const codes = Object.keys(slots).sort((a, b) => slots[a] - slots[b]);
  const picked = codes.map((c) => states.find((s) => s.code === c)!).filter(Boolean);
  const byCode = (c: string) => indicators.find((i) => i.code === c);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (codes.length) url.searchParams.set("states", codes.join(","));
    else url.searchParams.delete("states");
    window.history.replaceState(null, "", url);
  }, [codes.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (code: string) => {
    if (!code || slots[code] !== undefined || codes.length >= MAX) return;
    const used = new Set(Object.values(slots));
    let slot = 0;
    while (used.has(slot)) slot++;
    setSlots({ ...slots, [code]: slot });
  };
  const remove = (code: string) => {
    const next = { ...slots };
    delete next[code];
    setSlots(next);
  };

  const means = useMemo(() => Object.fromEntries(indicators.map((i) => [i.code, summarize(states, i.code).mean])), [states, indicators]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable: the address bar already holds the link */
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-line bg-card p-4">
        <div className="flex flex-wrap items-center gap-2">
          {picked.map((s) => (
            <span key={s.code} className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-paper py-1 pl-2.5 pr-1 text-sm font-medium">
              <span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: SLOT_COLORS[slots[s.code]] }} />
              {s.name}
              <button type="button" onClick={() => remove(s.code)} aria-label={`Remove ${s.name}`} className="grid h-6 w-6 place-items-center rounded-full text-ink-3 hover:bg-wash hover:text-ink">×</button>
            </span>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <span className="sr-only">Add a state</span>
            <select
              value=""
              disabled={codes.length >= MAX}
              onChange={(e) => add(e.target.value)}
              className="rounded-md border border-line-strong bg-card px-2.5 py-1.5 text-sm disabled:opacity-50"
            >
              <option value="">{codes.length >= MAX ? `Maximum ${MAX} states` : "Add a state…"}</option>
              {states.filter((s) => slots[s.code] === undefined).map((s) => (
                <option key={s.code} value={s.code}>{s.name}</option>
              ))}
            </select>
          </label>
          {codes.length > 0 && (
            <button type="button" onClick={copy} className="ml-auto rounded-md border border-line-strong px-3 py-1.5 text-sm font-medium hover:bg-wash">
              {copied ? "Link copied" : "Copy link"}
            </button>
          )}
        </div>
      </div>

      {picked.length < 2 ? (
        <div className="rounded-xl border border-dashed border-line-strong bg-card p-10 text-center text-ink-2">
          Pick at least two states to compare them.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {GROUPS.map((g) => {
              const inds = g.codes.map(byCode).filter((i): i is IndicatorDef => !!i);
              if (!inds.length) return null;
              const data = inds.map((i) => ({
                name: i.shortLabel,
                ...Object.fromEntries(picked.map((s) => [s.code, s.values[i.code] ?? null])),
              }));
              return (
                <section key={g.title} className="rounded-xl border border-line bg-card p-4" aria-label={g.title}>
                  <h2 className="text-lg font-semibold">{g.title}</h2>
                  <p className="mb-2 text-xs text-ink-3">{g.unit}</p>
                  <div role="img" aria-label={`Grouped bar chart: ${g.title} for ${picked.map((p) => p.name).join(", ")}. Exact values are in the table below.`} className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={2} barCategoryGap="22%">
                        <CartesianGrid vertical={false} stroke="#e2dfd2" />
                        <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#445349" }} axisLine={{ stroke: "#c9c5b3" }} tickLine={false} />
                        <YAxis domain={g.percent ? [0, 100] : [0, "auto"]} tick={{ fontSize: 11, fill: "#5c6b61" }} axisLine={false} tickLine={false} width={40} />
                        <Tooltip
                          cursor={{ fill: "rgba(22,35,27,0.05)" }}
                          content={({ active, payload, label }) => {
                            if (!active || !payload?.length) return null;
                            const ind = inds.find((i) => i.shortLabel === label)!;
                            return (
                              <div className="rounded-lg border border-line-strong bg-card px-3 py-2 text-xs shadow-lg">
                                <p className="mb-1 font-semibold">{ind.label}</p>
                                {payload.map((p) => (
                                  <p key={String(p.dataKey)} className="num flex items-center gap-2 text-ink-2">
                                    <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
                                    {picked.find((s) => s.code === p.dataKey)?.name}: <strong className="text-ink">{formatWithUnit(Number(p.value), ind)}</strong>
                                  </p>
                                ))}
                                <p className="mt-1 text-ink-3">demo data</p>
                              </div>
                            );
                          }}
                        />
                        {picked.map((s) => (
                          <Bar key={s.code} dataKey={s.code} name={s.name} fill={SLOT_COLORS[slots[s.code]]} barSize={20} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                        ))}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              );
            })}
          </div>

          <section className="rounded-xl border border-line bg-card p-4" aria-labelledby="cmp-tbl">
            <h2 id="cmp-tbl" className="mb-3 text-lg font-semibold">Exact values · {year}</h2>
            <p className="mb-2 text-xs text-ink-3 sm:hidden">Swipe the table sideways to see every column.</p>
            <div className="overflow-x-auto">
              {/* Width follows the number of columns; the indicator column stays pinned while scrolling. */}
              <table className="w-full border-collapse text-sm" style={{ minWidth: 140 + 84 * (picked.length + 1) }}>
                <thead>
                  <tr className="border-b border-line-strong text-left text-xs uppercase tracking-wide text-ink-2">
                    <th scope="col" className="sticky left-0 z-10 bg-card py-2 pr-3 font-semibold">Indicator</th>
                    {picked.map((s) => (
                      <th key={s.code} scope="col" className="px-3 py-2 text-right font-semibold">
                        <Link href={`/states/${s.code}`} className="inline-flex items-center gap-1.5 hover:underline">
                          <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: SLOT_COLORS[slots[s.code]] }} />
                          {s.name}
                        </Link>
                      </th>
                    ))}
                    <th scope="col" className="px-3 py-2 text-right font-semibold">State mean</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {indicators.map((i) => {
                    const vals = picked.map((s) => s.values[i.code]);
                    const best = Math.max(...vals.filter((v): v is number => typeof v === "number"));
                    return (
                      <tr key={i.code}>
                        <th scope="row" className="sticky left-0 z-10 w-36 bg-card py-2 pr-3 text-left font-medium sm:w-auto">{i.label} <span className="font-normal text-ink-3">({i.unit})</span></th>
                        {picked.map((s) => {
                          const v = s.values[i.code];
                          const top = typeof v === "number" && v === best;
                          return (
                            <td key={s.code} className={`num px-3 py-2 text-right ${top ? "font-semibold text-forest-800" : ""}`}>
                              {formatValue(v, i)}
                              {top && <span className="sr-only"> (highest of selected)</span>}
                              {top && <span aria-hidden title="Highest of the selected states" className="ml-1 text-[10px]">▲</span>}
                            </td>
                          );
                        })}
                        <td className="num px-3 py-2 text-right text-ink-3">{formatValue(means[i.code] ?? undefined, { ...i, decimals: Math.max(i.decimals, 1) })}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-ink-3">▲ marks the highest value among the selected states. All values are synthetic demo data.</p>
          </section>
        </>
      )}
    </div>
  );
}
