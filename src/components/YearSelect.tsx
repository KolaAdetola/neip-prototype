"use client";

import { useRouter, usePathname } from "next/navigation";

export default function YearSelect({ years, year }: { years: number[]; year: number }) {
  const router = useRouter();
  const path = usePathname();
  if (years.length < 2) return <span className="rounded-md bg-wash px-2.5 py-1 text-sm num text-ink-2">{year}</span>;
  return (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-ink-3">Year</span>
      <select
        value={year}
        onChange={(e) => router.push(`${path}?year=${e.target.value}`)}
        className="rounded-md border border-line-strong bg-card px-2 py-1.5 text-sm"
      >
        {years.map((y) => (
          <option key={y} value={y}>{y}</option>
        ))}
      </select>
    </label>
  );
}
