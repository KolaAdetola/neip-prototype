/**
 * Upload validation. Pure functions (no I/O) so they are easy to test.
 *
 * Rules follow the sponsor's suggested validation: percentages 0–100,
 * latitude -90..90, longitude -180..180, non-negative counts. Beyond that we
 * add structural checks (required columns, duplicates, unknown states) and
 * provenance checks (every row must carry a data_status label).
 */
import { INDICATORS, INDICATOR_BY_CODE, normalizeHeader, type IndicatorDef } from "./indicators";
import { haversineKm, insideNigeriaBox } from "./geo";

export type RawRow = Record<string, unknown>;

export interface Issue {
  severity: "error" | "warning";
  sheet: "file" | "states" | "projects";
  row?: number; // spreadsheet row number (header = row 1)
  column?: string;
  message: string;
}

export interface StateRecord {
  name: string;
  code: string;
  lat: number;
  lng: number;
  year: number;
  dataStatus: string;
  values: Record<string, number>;
}

export interface ProjectRecord {
  projectId: string;
  name: string;
  stateName: string;
  projectType: string;
  status: string;
  capacityKw: number;
  beneficiaries: number;
  lat: number;
  lng: number;
  commissioningYear: number | null;
  dataStatus: string;
}

export interface KnownState {
  name: string;
  code: string;
  lat: number;
  lng: number;
}

export interface ValidationOptions {
  /** States already in the database. Empty/undefined means "first load": states are created from the file. */
  knownStates?: KnownState[];
  /** Used for the year range check; injectable for tests. */
  currentYear?: number;
}

export interface ValidationResult {
  ok: boolean;
  truncated: boolean;
  issues: Issue[];
  states: StateRecord[];
  projects: ProjectRecord[];
  summary: {
    stateRows: number;
    projectRows: number;
    indicatorsFound: string[];
    years: number[];
    errors: number;
    warnings: number;
  };
}

export const MAX_ISSUES = 200;
export const MAX_ROWS = 5000;
export const PROJECT_STATUSES = ["Operational", "Under construction", "Planned", "Needs verification"];
export const PROJECT_TYPES = [
  "Solar mini-grid",
  "Public facility solar",
  "Grid extension",
  "Clean cooking pilot",
];
/** Warn if a state's reference point in the upload differs from the stored one by more than this. */
export const COORD_DRIFT_WARN_KM = 100;

const STATE_REQUIRED = ["state", "latitude", "longitude", "reporting_year", "data_status"];
const PROJECT_REQUIRED = [
  "project_id",
  "project_name",
  "state",
  "project_type",
  "status",
  "capacity_kw",
  "beneficiaries_estimate",
  "latitude",
  "longitude",
  "data_status",
];

class IssueCollector {
  issues: Issue[] = [];
  truncated = false;
  errorCount = 0;
  warningCount = 0;
  add(i: Issue) {
    if (i.severity === "error") this.errorCount++;
    else this.warningCount++;
    if (this.issues.length >= MAX_ISSUES) {
      this.truncated = true;
      return;
    }
    this.issues.push(i);
  }
}

/** Lowercase letters/digits only, so "Akwa Ibom", "akwa-ibom" and "AKWA IBOM " match. */
export function stateKey(name: string): string {
  const k = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (k === "federalcapitalterritory" || k === "fctabuja" || k === "abuja" || k === "fct") return "fct";
  return k;
}

function cleanText(v: unknown, max = 300): string {
  if (v === null || v === undefined) return "";
  // eslint-disable-next-line no-control-regex
  return String(v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
}

/** Parse a numeric cell. Returns undefined for blank, NaN for unparseable. */
function parseNumber(v: unknown): number | undefined {
  if (v === null || v === undefined) return undefined;
  if (typeof v === "number") return Number.isFinite(v) ? v : Number.NaN;
  if (typeof v === "boolean") return Number.NaN;
  const s = String(v).trim().replace(/,/g, "").replace(/%$/, "");
  if (s === "") return undefined;
  if (!/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(s)) return Number.NaN;
  return Number(s);
}

function normalizeRowKeys(row: RawRow): RawRow {
  const out: RawRow = {};
  for (const [k, v] of Object.entries(row)) out[normalizeHeader(k)] = v;
  return out;
}

function headerSet(rows: RawRow[]): Set<string> {
  const s = new Set<string>();
  for (const r of rows) for (const k of Object.keys(r)) s.add(normalizeHeader(k));
  return s;
}

function checkRequiredColumns(
  cols: Set<string>,
  required: string[],
  sheet: "states" | "projects",
  c: IssueCollector,
): boolean {
  let ok = true;
  for (const col of required) {
    if (!cols.has(col)) {
      ok = false;
      c.add({ severity: "error", sheet, column: col, message: `Required column "${col}" is missing.` });
    }
  }
  return ok;
}

export function validateStateRows(
  rawRows: RawRow[],
  opts: ValidationOptions,
  c: IssueCollector,
): { records: StateRecord[]; indicators: string[] } {
  const currentYear = opts.currentYear ?? new Date().getFullYear();
  const known = opts.knownStates ?? [];
  const knownByKey = new Map(known.map((s) => [stateKey(s.name), s]));
  const knownByCode = new Map(known.map((s) => [s.code.toLowerCase(), s]));
  const bootstrap = known.length === 0;

  if (rawRows.length === 0) {
    c.add({ severity: "error", sheet: "states", message: "The state sheet has no data rows." });
    return { records: [], indicators: [] };
  }

  const rows = rawRows.map(normalizeRowKeys);
  const cols = headerSet(rows);
  if (!checkRequiredColumns(cols, STATE_REQUIRED, "states", c)) return { records: [], indicators: [] };
  if (bootstrap && !cols.has("state_code")) {
    c.add({
      severity: "error",
      sheet: "states",
      column: "state_code",
      message: 'Column "state_code" is required when loading states for the first time.',
    });
    return { records: [], indicators: [] };
  }

  const indicatorCols: IndicatorDef[] = INDICATORS.filter((i) => cols.has(i.code));
  const ignored = [...cols].filter(
    (k) =>
      !STATE_REQUIRED.includes(k) &&
      k !== "state_code" &&
      !INDICATOR_BY_CODE[k],
  );
  if (ignored.length) {
    c.add({
      severity: "warning",
      sheet: "states",
      message: `Ignored unrecognised column(s): ${ignored.join(", ")}.`,
    });
  }
  if (indicatorCols.length === 0) {
    c.add({
      severity: "error",
      sheet: "states",
      message: `No recognised indicator columns. Expected at least one of: ${INDICATORS.map((i) => i.code).join(", ")}.`,
    });
    return { records: [], indicators: [] };
  }

  const seen = new Set<string>();
  const codeOwner = new Map<string, string>();
  const records: StateRecord[] = [];

  rows.forEach((r, idx) => {
    const rowNo = idx + 2;
    const err = (message: string, column?: string) =>
      c.add({ severity: "error", sheet: "states", row: rowNo, column, message });
    const warn = (message: string, column?: string) =>
      c.add({ severity: "warning", sheet: "states", row: rowNo, column, message });

    const rawName = cleanText(r.state, 100);
    if (!rawName) return err("State name is empty.", "state");

    let canonName = rawName;
    let code = cleanText(r.state_code, 20);
    let stored: KnownState | undefined;
    if (!bootstrap) {
      stored = knownByKey.get(stateKey(rawName));
      if (!stored) {
        const byCode = code ? knownByCode.get(code.toLowerCase()) : undefined;
        return err(
          byCode
            ? `State name "${rawName}" does not match "${byCode.name}", the stored name for ${byCode.code}.`
            : `Unknown state "${rawName}". It does not match any of the ${known.length} reference states.`,
          "state",
        );
      }
      canonName = stored.name;
      if (code && code.toLowerCase() !== stored.code.toLowerCase()) {
        return err(`state_code "${code}" does not match the stored code "${stored.code}" for ${stored.name}.`, "state_code");
      }
      code = stored.code;
    } else if (!code) {
      return err("state_code is empty.", "state_code");
    }

    let bad = false;

    const lat = parseNumber(r.latitude);
    const lng = parseNumber(r.longitude);
    if (lat === undefined || Number.isNaN(lat)) {
      err("Latitude is missing or not a number.", "latitude");
      bad = true;
    } else if (lat < -90 || lat > 90) {
      err(`Latitude ${lat} is outside -90..90.`, "latitude");
      bad = true;
    }
    if (lng === undefined || Number.isNaN(lng)) {
      err("Longitude is missing or not a number.", "longitude");
      bad = true;
    } else if (lng < -180 || lng > 180) {
      err(`Longitude ${lng} is outside -180..180.`, "longitude");
      bad = true;
    }

    const year = parseNumber(r.reporting_year);
    if (year === undefined || Number.isNaN(year) || !Number.isInteger(year)) {
      err("reporting_year must be a whole number such as 2025.", "reporting_year");
      bad = true;
    } else if (year < 1990 || year > currentYear + 1) {
      err(`reporting_year ${year} is outside 1990..${currentYear + 1}.`, "reporting_year");
      bad = true;
    }

    const dataStatus = cleanText(r.data_status, 200);
    if (!dataStatus) {
      err("data_status is empty. Every row must keep its provenance label.", "data_status");
      bad = true;
    }

    const values: Record<string, number> = {};
    for (const ind of indicatorCols) {
      const v = parseNumber(r[ind.code]);
      if (v === undefined) {
        warn(`No value for ${ind.code}; this state will show "no data" for it.`, ind.code);
        continue;
      }
      if (Number.isNaN(v)) {
        err(`${ind.code} is not a number.`, ind.code);
        bad = true;
        continue;
      }
      if (ind.kind === "percent" && (v < 0 || v > 100)) {
        err(`${ind.code} is ${v}; percentages must be between 0 and 100.`, ind.code);
        bad = true;
        continue;
      }
      if (v < 0) {
        err(`${ind.code} is ${v}; this indicator cannot be negative.`, ind.code);
        bad = true;
        continue;
      }
      if (ind.kind === "count" && !Number.isInteger(v)) {
        err(`${ind.code} is ${v}; counts must be whole numbers.`, ind.code);
        bad = true;
        continue;
      }
      values[ind.code] = v;
    }

    if (bad) return;

    const key = `${stateKey(canonName)}|${year}`;
    if (seen.has(key)) {
      err(`Duplicate row for ${canonName} in ${year}.`, "state");
      return;
    }
    if (bootstrap) {
      // The same code may repeat across years for one state, but never across two states.
      const owner = codeOwner.get(code.toLowerCase());
      if (owner && owner !== stateKey(canonName)) {
        err(`state_code "${code}" is already used by another state.`, "state_code");
        return;
      }
      codeOwner.set(code.toLowerCase(), stateKey(canonName));
    }
    seen.add(key);

    if (!insideNigeriaBox(lat as number, lng as number)) {
      warn(`${canonName}: coordinates (${lat}, ${lng}) fall outside Nigeria's approximate bounding box.`, "latitude");
    }
    if (stored) {
      const km = haversineKm(stored.lat, stored.lng, lat as number, lng as number);
      if (km > COORD_DRIFT_WARN_KM) {
        warn(
          `${canonName}: coordinates are ${Math.round(km)} km from the stored reference point. The stored point is kept.`,
          "latitude",
        );
      }
    }

    records.push({
      name: canonName,
      code,
      lat: lat as number,
      lng: lng as number,
      year: year as number,
      dataStatus,
      values,
    });
  });

  return { records, indicators: indicatorCols.map((i) => i.code) };
}

export function validateProjectRows(
  rawRows: RawRow[],
  opts: ValidationOptions,
  stateNames: Set<string> | null,
  c: IssueCollector,
): ProjectRecord[] {
  if (rawRows.length === 0) {
    c.add({ severity: "error", sheet: "projects", message: "The project sheet has no data rows." });
    return [];
  }
  const rows = rawRows.map(normalizeRowKeys);
  if (!checkRequiredColumns(headerSet(rows), PROJECT_REQUIRED, "projects", c)) return [];

  const known = opts.knownStates ?? [];
  const byKey = new Map(known.map((s) => [stateKey(s.name), s.name]));
  // States defined in the same upload (first load) are also valid targets.
  if (stateNames) for (const n of stateNames) byKey.set(stateKey(n), n);

  const seen = new Set<string>();
  const out: ProjectRecord[] = [];

  rows.forEach((r, idx) => {
    const rowNo = idx + 2;
    const err = (message: string, column?: string) =>
      c.add({ severity: "error", sheet: "projects", row: rowNo, column, message });
    const warn = (message: string, column?: string) =>
      c.add({ severity: "warning", sheet: "projects", row: rowNo, column, message });
    let bad = false;

    const projectId = cleanText(r.project_id, 60);
    if (!projectId) return err("project_id is empty.", "project_id");
    if (seen.has(projectId)) return err(`Duplicate project_id "${projectId}".`, "project_id");

    const name = cleanText(r.project_name, 200);
    if (!name) {
      err("project_name is empty.", "project_name");
      bad = true;
    }

    const rawState = cleanText(r.state, 100);
    const canon = byKey.get(stateKey(rawState));
    if (!canon) {
      err(`Unknown state "${rawState}".`, "state");
      bad = true;
    }

    const projectType = cleanText(r.project_type, 80);
    if (!projectType) {
      err("project_type is empty.", "project_type");
      bad = true;
    } else if (!PROJECT_TYPES.includes(projectType)) {
      warn(`Unrecognised project_type "${projectType}" (known: ${PROJECT_TYPES.join(", ")}).`, "project_type");
    }

    const status = cleanText(r.status, 80);
    if (!status) {
      err("status is empty.", "status");
      bad = true;
    } else if (!PROJECT_STATUSES.includes(status)) {
      warn(`Unrecognised status "${status}" (known: ${PROJECT_STATUSES.join(", ")}).`, "status");
    }

    const cap = parseNumber(r.capacity_kw);
    if (cap === undefined || Number.isNaN(cap) || cap < 0) {
      err("capacity_kw must be a number ≥ 0.", "capacity_kw");
      bad = true;
    }
    const ben = parseNumber(r.beneficiaries_estimate);
    if (ben === undefined || Number.isNaN(ben) || ben < 0 || !Number.isInteger(ben)) {
      err("beneficiaries_estimate must be a whole number ≥ 0.", "beneficiaries_estimate");
      bad = true;
    }

    const lat = parseNumber(r.latitude);
    const lng = parseNumber(r.longitude);
    if (lat === undefined || Number.isNaN(lat) || lat < -90 || lat > 90) {
      err("latitude must be a number between -90 and 90.", "latitude");
      bad = true;
    }
    if (lng === undefined || Number.isNaN(lng) || lng < -180 || lng > 180) {
      err("longitude must be a number between -180 and 180.", "longitude");
      bad = true;
    }

    let commissioning: number | null = null;
    const cy = parseNumber(r.commissioning_year);
    if (cy !== undefined) {
      if (Number.isNaN(cy) || !Number.isInteger(cy) || cy < 1950 || cy > 2100) {
        err("commissioning_year must be a whole year between 1950 and 2100.", "commissioning_year");
        bad = true;
      } else commissioning = cy;
    }

    const dataStatus = cleanText(r.data_status, 200);
    if (!dataStatus) {
      err("data_status is empty. Every row must keep its provenance label.", "data_status");
      bad = true;
    }

    if (bad) return;
    if (!insideNigeriaBox(lat as number, lng as number)) {
      warn(`${projectId}: coordinates fall outside Nigeria's approximate bounding box.`, "latitude");
    }
    seen.add(projectId);
    out.push({
      projectId,
      name,
      stateName: canon as string,
      projectType,
      status,
      capacityKw: cap as number,
      beneficiaries: ben as number,
      lat: lat as number,
      lng: lng as number,
      commissioningYear: commissioning,
      dataStatus,
    });
  });

  return out;
}

export interface ParsedRows {
  stateRows?: RawRow[];
  projectRows?: RawRow[];
}

export function validateParsed(parsed: ParsedRows, opts: ValidationOptions = {}): ValidationResult {
  const c = new IssueCollector();
  let states: StateRecord[] = [];
  let projects: ProjectRecord[] = [];
  let indicators: string[] = [];

  if (!parsed.stateRows && !parsed.projectRows) {
    c.add({
      severity: "error",
      sheet: "file",
      message:
        "No usable data found. Expected a sheet of state indicators (State_Indicators) and/or project records (Demo_Project_Records).",
    });
  }
  if ((parsed.stateRows?.length ?? 0) > MAX_ROWS || (parsed.projectRows?.length ?? 0) > MAX_ROWS) {
    c.add({ severity: "error", sheet: "file", message: `Too many rows (limit ${MAX_ROWS} per sheet).` });
  } else {
    if (parsed.stateRows) {
      const r = validateStateRows(parsed.stateRows, opts, c);
      states = r.records;
      indicators = r.indicators;
    }
    if (parsed.projectRows) {
      const names = new Set(states.map((s) => s.name));
      projects = validateProjectRows(parsed.projectRows, opts, names, c);
    }
  }

  const years = [...new Set(states.map((s) => s.year))].sort((a, b) => a - b);
  return {
    ok: c.errorCount === 0,
    truncated: c.truncated,
    issues: c.issues,
    states,
    projects,
    summary: {
      stateRows: states.length,
      projectRows: projects.length,
      indicatorsFound: indicators,
      years,
      errors: c.errorCount,
      warnings: c.warningCount,
    },
  };
}
