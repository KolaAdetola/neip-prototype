/** Small, pure summary helpers shared by the API and the UI. */
import { POPULATION_CODE } from "./indicators";

export interface StateRow {
  id: number;
  code: string;
  name: string;
  lat: number;
  lng: number;
  values: Record<string, number>;
  dataStatus: string | null;
}

export interface Summary {
  indicator: string;
  count: number;
  mean: number | null;
  weightedMean: number | null; // population-weighted, when population is available
  median: number | null;
  max: { name: string; code: string; value: number } | null;
  min: { name: string; code: string; value: number } | null;
}

export function summarize(rows: StateRow[], indicator: string): Summary {
  const withVal = rows.filter((r) => typeof r.values[indicator] === "number");
  if (withVal.length === 0) {
    return { indicator, count: 0, mean: null, weightedMean: null, median: null, max: null, min: null };
  }
  const vals = withVal.map((r) => r.values[indicator]);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const sorted = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;

  const popRows = withVal.filter((r) => typeof r.values[POPULATION_CODE] === "number");
  let weightedMean: number | null = null;
  if (popRows.length === withVal.length) {
    const totalPop = popRows.reduce((a, r) => a + r.values[POPULATION_CODE], 0);
    if (totalPop > 0) {
      weightedMean = popRows.reduce((a, r) => a + r.values[indicator] * r.values[POPULATION_CODE], 0) / totalPop;
    }
  }

  const byVal = [...withVal].sort((a, b) => a.values[indicator] - b.values[indicator]);
  const lo = byVal[0];
  const hi = byVal[byVal.length - 1];
  return {
    indicator,
    count: withVal.length,
    mean,
    weightedMean,
    median,
    max: { name: hi.name, code: hi.code, value: hi.values[indicator] },
    min: { name: lo.name, code: lo.code, value: lo.values[indicator] },
  };
}

/** 1 = highest value. Ties share a rank. */
export function rankOf(rows: StateRow[], indicator: string, code: string): { rank: number; of: number } | null {
  const withVal = rows.filter((r) => typeof r.values[indicator] === "number");
  const me = withVal.find((r) => r.code === code);
  if (!me) return null;
  const rank = 1 + withVal.filter((r) => r.values[indicator] > me.values[indicator]).length;
  return { rank, of: withVal.length };
}

/**
 * Equal-interval class breaks for a sequential map legend.
 * Returns `classes + 1` boundaries. Rounded outward so min/max are always inside.
 */
export function classBreaks(values: number[], classes = 5, kind: "percent" | "other" = "other"): number[] {
  if (values.length === 0) return [];
  const mn = Math.min(...values);
  const mx = Math.max(...values);
  let lo: number;
  let hi: number;
  if (kind === "percent") {
    // Equal intervals on whole multiples of 5 so legend numbers read cleanly (e.g. 25-40-55-70-85-100).
    lo = Math.floor(mn / 5) * 5;
    const step = Math.max(5, Math.ceil((mx - lo) / classes / 5) * 5);
    hi = lo + step * classes;
    if (hi > 100) {
      hi = 100;
      lo = Math.max(0, hi - step * classes);
    }
  } else {
    const step = niceStep((mx - mn || 1) / classes);
    lo = Math.floor(mn / step) * step;
    hi = Math.ceil(mx / step) * step;
  }
  if (hi === lo) hi = lo + 1;
  const out: number[] = [];
  for (let i = 0; i <= classes; i++) out.push(lo + ((hi - lo) * i) / classes);
  return out;
}

function niceStep(raw: number): number {
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  const f = raw / pow;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * pow;
}

export function classIndex(value: number, breaks: number[]): number {
  const n = breaks.length - 1;
  if (n <= 0) return 0;
  for (let i = 0; i < n; i++) if (value < breaks[i + 1]) return i;
  return n - 1;
}
