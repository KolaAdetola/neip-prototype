/** Read-side queries. All geography work (distances, radius search) is done by PostGIS. */
import { query } from "./db";
import type { IndicatorDef } from "./indicators";
import type { StateRow } from "./stats";

export interface ProjectRow {
  id: number;
  projectId: string;
  name: string;
  stateCode: string;
  stateName: string;
  projectType: string;
  status: string;
  capacityKw: number;
  beneficiaries: number;
  commissioningYear: number | null;
  lat: number;
  lng: number;
  dataStatus: string;
}

export interface DatasetRow {
  id: number;
  name: string;
  source: string;
  methodology: string;
  geographicLevel: string;
  confidence: string;
  collectedOn: string | null;
  fileName: string;
  fileSha256: string;
  stateRows: number;
  projectRows: number;
  observationCount: number;
  status: "active" | "revoked";
  uploadedBy: string;
  uploadedAt: string;
  revokedAt: string | null;
}

export async function getIndicators(): Promise<IndicatorDef[]> {
  return query<IndicatorDef>(
    `SELECT code, label, short_label AS "shortLabel", unit, kind, description, decimals,
            sort_order AS "sortOrder"
     FROM indicators ORDER BY sort_order`,
  );
}

export async function getYears(): Promise<number[]> {
  const rows = await query<{ year: number }>(`SELECT DISTINCT year FROM current_observations ORDER BY year DESC`);
  return rows.map((r) => r.year);
}

export async function getStateTable(year: number): Promise<StateRow[]> {
  return query<StateRow>(
    `SELECT s.id, s.code, s.name, ST_Y(s.geom) AS lat, ST_X(s.geom) AS lng,
            COALESCE(jsonb_object_agg(o.indicator_code, o.value) FILTER (WHERE o.indicator_code IS NOT NULL), '{}'::jsonb) AS values,
            min(o.data_status) AS "dataStatus"
     FROM states s
     LEFT JOIN current_observations o ON o.state_id = s.id AND o.year = $1
     GROUP BY s.id
     ORDER BY s.name`,
    [year],
  );
}

const PROJECT_SELECT = `
  SELECT p.id, p.project_id AS "projectId", p.name, s.code AS "stateCode", s.name AS "stateName",
         p.project_type AS "projectType", p.status, p.capacity_kw AS "capacityKw",
         p.beneficiaries_estimate AS beneficiaries, p.commissioning_year AS "commissioningYear",
         ST_Y(p.geom) AS lat, ST_X(p.geom) AS lng, p.data_status AS "dataStatus"
  FROM current_projects p JOIN states s ON s.id = p.state_id`;

export interface ProjectFilter {
  state?: string;
  status?: string;
  type?: string;
}

export async function getProjects(f: ProjectFilter = {}): Promise<ProjectRow[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (f.state) {
    params.push(f.state);
    where.push(`s.code = $${params.length}`);
  }
  if (f.status) {
    params.push(f.status);
    where.push(`p.status = $${params.length}`);
  }
  if (f.type) {
    params.push(f.type);
    where.push(`p.project_type = $${params.length}`);
  }
  return query<ProjectRow>(
    `${PROJECT_SELECT} ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY p.project_id`,
    params,
  );
}

export interface NearbyState {
  code: string;
  name: string;
  km: number;
}

/** Code and name of one state (code matched case-insensitively), or null. */
export async function getStateName(code: string): Promise<{ code: string; name: string } | null> {
  const r = await query<{ code: string; name: string }>(`SELECT code, name FROM states WHERE upper(code) = upper($1)`, [code]);
  return r[0] ?? null;
}

/** Nearest reference points to a state, using geography (true distance on the ellipsoid). */
export async function getNearbyStates(code: string, limit = 5): Promise<NearbyState[]> {
  return query<NearbyState>(
    `SELECT s2.code, s2.name,
            round((ST_Distance(s1.geom::geography, s2.geom::geography) / 1000)::numeric, 0)::float8 AS km
     FROM states s1
     JOIN states s2 ON s2.id <> s1.id
     WHERE s1.code = $1
     ORDER BY ST_Distance(s1.geom::geography, s2.geom::geography)
     LIMIT $2`,
    [code, limit],
  );
}

export interface LocateResult {
  point: { lat: number; lng: number };
  nearestStates: NearbyState[];
  radiusKm: number;
  projectsWithinRadius: (ProjectRow & { km: number })[];
}

/** "What is near this point?" - nearest state reference points and projects within a radius. */
export async function locate(lat: number, lng: number, radiusKm = 50): Promise<LocateResult> {
  const nearestStates = await query<NearbyState>(
    `WITH p AS (SELECT ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography AS g)
     SELECT s.code, s.name,
            round((ST_Distance(s.geom::geography, p.g) / 1000)::numeric, 1)::float8 AS km
     FROM states s, p
     ORDER BY ST_Distance(s.geom::geography, p.g)
     LIMIT 3`,
    [lat, lng],
  );
  const projectsWithinRadius = await query<ProjectRow & { km: number }>(
    `WITH p AS (SELECT ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography AS g)
     SELECT q.*, round((ST_Distance(pr.geom::geography, p.g) / 1000)::numeric, 1)::float8 AS km
     FROM current_projects pr
     JOIN states s ON s.id = pr.state_id
     CROSS JOIN p
     CROSS JOIN LATERAL (
       SELECT pr.id, pr.project_id AS "projectId", pr.name, s.code AS "stateCode", s.name AS "stateName",
              pr.project_type AS "projectType", pr.status, pr.capacity_kw AS "capacityKw",
              pr.beneficiaries_estimate AS beneficiaries, pr.commissioning_year AS "commissioningYear",
              ST_Y(pr.geom) AS lat, ST_X(pr.geom) AS lng, pr.data_status AS "dataStatus"
     ) q
     WHERE ST_DWithin(pr.geom::geography, p.g, $3 * 1000)
     ORDER BY ST_Distance(pr.geom::geography, p.g)
     LIMIT 25`,
    [lat, lng, radiusKm],
  );
  return { point: { lat, lng }, nearestStates, radiusKm, projectsWithinRadius };
}

export async function getActiveDatasets(): Promise<DatasetRow[]> {
  return listDatasets(true);
}

export async function listDatasets(activeOnly = false): Promise<DatasetRow[]> {
  return query<DatasetRow>(
    `SELECT id, name, source, methodology, geographic_level AS "geographicLevel", confidence,
            to_char(collected_on, 'YYYY-MM-DD') AS "collectedOn", file_name AS "fileName",
            file_sha256 AS "fileSha256", state_rows AS "stateRows", project_rows AS "projectRows",
            observation_count AS "observationCount", status, uploaded_by AS "uploadedBy",
            uploaded_at AS "uploadedAt", revoked_at AS "revokedAt"
     FROM datasets ${activeOnly ? "WHERE status = 'active'" : ""}
     ORDER BY uploaded_at DESC, id DESC`,
  );
}

export async function health(): Promise<{ ok: boolean; postgis: string | null; states: number }> {
  const r = await query<{ postgis: string; states: number }>(
    `SELECT postgis_lib_version() AS postgis, (SELECT count(*) FROM states)::int AS states`,
  );
  return { ok: true, postgis: r[0]?.postgis ?? null, states: r[0]?.states ?? 0 };
}

export function parseYear(raw: string | string[] | undefined, years: number[]): number | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  const n = v ? Number(v) : NaN;
  if (Number.isInteger(n) && years.includes(n)) return n;
  return years[0] ?? null;
}
