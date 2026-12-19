/**
 * Indicator registry: the single source of truth for what the platform measures.
 * It is seeded into the `indicators` table and is also used by the upload validator
 * to map spreadsheet columns to indicators.
 *
 * Columns in uploads may carry the sponsor's `_synthetic` suffix or not;
 * both map to the same indicator (see normalizeHeader).
 */
export type IndicatorKind = "percent" | "count" | "number" | "currency";

export interface IndicatorDef {
  code: string;
  label: string;
  shortLabel: string;
  unit: string;
  kind: IndicatorKind;
  description: string;
  decimals: number;
  sortOrder: number;
}

export const INDICATORS: IndicatorDef[] = [
  {
    code: "electricity_access_pct",
    label: "Electricity access",
    shortLabel: "Access",
    unit: "%",
    kind: "percent",
    description: "Share of the population with access to electricity (0–100).",
    decimals: 0,
    sortOrder: 1,
  },
  {
    code: "grid_supply_reliability_pct",
    label: "Grid supply reliability",
    shortLabel: "Reliability",
    unit: "%",
    kind: "percent",
    description: "Illustrative reliability of grid supply (0–100). Not measured outage data.",
    decimals: 0,
    sortOrder: 2,
  },
  {
    code: "clean_cooking_access_pct",
    label: "Clean cooking access",
    shortLabel: "Clean cooking",
    unit: "%",
    kind: "percent",
    description: "Share of households with access to clean cooking (0–100).",
    decimals: 0,
    sortOrder: 3,
  },
  {
    code: "mini_grid_sites",
    label: "Mini-grid sites",
    shortLabel: "Mini-grids",
    unit: "sites",
    kind: "count",
    description: "Illustrative count of mini-grid sites. Not an inventory of real projects.",
    decimals: 0,
    sortOrder: 4,
  },
  {
    code: "solar_public_facility_projects",
    label: "Solar public-facility projects",
    shortLabel: "Solar projects",
    unit: "projects",
    kind: "count",
    description: "Illustrative count of solar public-facility projects. Not verified installations.",
    decimals: 0,
    sortOrder: 5,
  },
  {
    code: "illustrative_average_tariff_ngn_kwh",
    label: "Average tariff",
    shortLabel: "Tariff",
    unit: "NGN/kWh",
    kind: "currency",
    description: "Illustrative average tariff in Naira per kWh. Not a current tariff.",
    decimals: 0,
    sortOrder: 6,
  },
  {
    code: "population_millions",
    label: "Population",
    shortLabel: "Population",
    unit: "million",
    kind: "number",
    description: "Illustrative population in millions. Not an official population estimate.",
    decimals: 1,
    sortOrder: 7,
  },
];

export const INDICATOR_BY_CODE: Record<string, IndicatorDef> = Object.fromEntries(
  INDICATORS.map((i) => [i.code, i]),
);

/** Indicators that can be chosen as the map / ranking metric (everything but population). */
export const HEADLINE_INDICATORS = INDICATORS.filter((i) => i.code !== "population_millions");

export const POPULATION_CODE = "population_millions";
export const PRIMARY_INDICATOR = "electricity_access_pct";

/** "Electricity_Access_Pct_SYNTHETIC " -> "electricity_access_pct" */
export function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_")
    .replace(/_synthetic$/, "")
    // the sponsor workbook calls population "population_millions_synthetic"
    .replace(/__+/g, "_");
}

export function formatValue(value: number | null | undefined, ind: IndicatorDef): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const n = value.toLocaleString("en-GB", {
    minimumFractionDigits: ind.decimals,
    maximumFractionDigits: ind.decimals,
  });
  if (ind.kind === "percent") return `${n}%`;
  return n;
}

/** Value with its unit, e.g. "84%", "86 NGN/kWh", "6.0 million". */
export function formatWithUnit(value: number | null | undefined, ind: IndicatorDef): string {
  const base = formatValue(value, ind);
  if (base === "—" || ind.kind === "percent") return base;
  return `${base} ${ind.unit}`;
}
