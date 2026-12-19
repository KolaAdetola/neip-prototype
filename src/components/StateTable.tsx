"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { StateRow } from "@/lib/stats";
import type { IndicatorDef } from "@/lib/indicators";
import { formatValue } from "@/lib/indicators";

type SortKey = "name" | string;

export default function StateTable({ states, indicators, year }: { states: StateRow[]; indicators: IndicatorDef[]; year: number }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "name", dir: 1 });
  const [q, setQ] = useState("");

  const rows = useMemo(() => {
    const f = states.filter((s) => s.name.toLowerCase().includes(q.trim().toLowerCase()));
    return [...f].sort((a, b) => {
      if (sort.key === "name") return a.name.localeCompare(b.name) * sort.dir;
      const av = a.values[sort.key] ?? -Infinity;
      const bv = b.values[sort.key] ?? -Infinity;
      return (av - bv) * sort.dir;
    });
  }, [states, sort, q]);

  const th = (key: SortKey, label: string, align = "text-right") => {
    const active = sort.key === key;
    return (
      <th key={key} scope="col" aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={`whitespace-nowrap px-3 py-2 font-semibold ${align}`}>
        <button
          type="button"
          onClick={() => setSort({ key, dir: active ? (sort.dir === 1 ? -1 : 1) : key === "name" ? 1 : -1 })}
          className="inline-flex items-center gap-1 hover:text-forest-800"
        >
          {label}
          <span aria-hidden className={active ? "text-forest-700" : "text-line-strong"}>{active ? (sort.dir === 1 ? "▲" : "▼") : "↕"}</span>
        </button>
      </th>
    );
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-ink-3">Filter</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="State name" className="w-44 rounded-md border border-line-strong bg-card px-2.5 py-1.5 text-sm" />
        </label>
        <a href={`/api/export?type=states&year=${year}`} className="rounded-md border border-line-strong bg-card px-3 py-1.5 text-sm font-medium hover:bg-wash">
          Download CSV
        </a>
      </div>
      <div className="max-h-[560px] overflow-auto rounded-lg border border-line bg-card">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-wash text-xs uppercase tracking-wide text-ink-2">
            <tr>
              {th("name", "State", "text-left")}
              {indicators.map((i) => th(i.code, `${i.shortLabel} (${i.unit === "NGN/kWh" ? "NGN" : i.unit})`))}
              <th scope="col" className="px-3 py-2 text-left font-semibold">Data status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((s) => (
              <tr key={s.code} className="hover:bg-forest-50">
                <th scope="row" className="whitespace-nowrap px-3 py-1.5 text-left font-medium">
                  <Link href={`/states/${s.code}`} className="text-forest-800 hover:underline">{s.name}</Link>
                  <span className="ml-2 text-xs font-normal text-ink-3">{s.code}</span>
                </th>
                {indicators.map((i) => (
                  <td key={i.code} className="num px-3 py-1.5 text-right">{formatValue(s.values[i.code], i)}</td>
                ))}
                <td className="min-w-[14rem] px-3 py-1.5 text-xs text-ink-3">{s.dataStatus ?? "—"}</td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={indicators.length + 2} className="px-3 py-6 text-center text-ink-3">No state matches “{q}”.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
