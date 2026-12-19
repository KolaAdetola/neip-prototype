/**
 * Database side of dataset imports.
 *
 * Flow used by the admin UI:  parse -> validate -> stage -> (admin reviews) -> commit.
 * The seed script reuses `commitRecords` directly.
 *
 * Commit re-validates the staged rows against the *current* database, so a stale or
 * tampered staging row can never write invalid data.
 */
import type { PoolClient } from "pg";
import { z } from "zod";
import { query, withTx } from "./db";
import { INDICATORS } from "./indicators";
import {
  validateParsed,
  type KnownState,
  type ParsedRows,
  type ValidationResult,
} from "./validation";

export const metaSchema = z.object({
  name: z.string().trim().min(3, "Give the dataset a name (3+ characters).").max(120),
  source: z.string().trim().min(2, "Say where the data comes from.").max(200),
  methodology: z.string().trim().max(1000).optional().default(""),
  geographicLevel: z.string().trim().max(80).optional().default("State (reference point)"),
  confidence: z.enum(["synthetic", "low", "medium", "high"]).optional().default("synthetic"),
  collectedOn: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD.")
    .optional()
    .or(z.literal("")),
});
export type DatasetMeta = z.infer<typeof metaSchema>;

export class ImportError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

type Queryable = Pick<PoolClient, "query">;

export async function loadKnownStates(db?: Queryable): Promise<KnownState[]> {
  const sql = `SELECT name, code, ST_Y(geom) AS lat, ST_X(geom) AS lng FROM states ORDER BY name`;
  if (db) return (await db.query<KnownState>(sql)).rows;
  return query<KnownState>(sql);
}

export async function upsertIndicators(db: Queryable): Promise<void> {
  for (const i of INDICATORS) {
    await db.query(
      `INSERT INTO indicators (code, label, short_label, unit, kind, description, decimals, sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (code) DO UPDATE SET label=EXCLUDED.label, short_label=EXCLUDED.short_label,
         unit=EXCLUDED.unit, kind=EXCLUDED.kind, description=EXCLUDED.description,
         decimals=EXCLUDED.decimals, sort_order=EXCLUDED.sort_order`,
      [i.code, i.label, i.shortLabel, i.unit, i.kind, i.description, i.decimals, i.sortOrder],
    );
  }
}

/** Validate against the current DB and, if the file is acceptable, park it for review. */
export async function stageUpload(
  parsed: ParsedRows & { fileName: string; sha256: string },
): Promise<{ uploadId: string | null; result: ValidationResult }> {
  const known = await loadKnownStates();
  const result = validateParsed(parsed, { knownStates: known });
  if (!result.ok) return { uploadId: null, result };

  await query(`DELETE FROM upload_staging WHERE expires_at < now()`);
  const rows = await query<{ id: string }>(
    `INSERT INTO upload_staging (file_name, file_sha256, payload, report)
     VALUES ($1,$2,$3::jsonb,$4::jsonb) RETURNING id`,
    [
      parsed.fileName,
      parsed.sha256,
      JSON.stringify({ stateRows: parsed.stateRows ?? null, projectRows: parsed.projectRows ?? null }),
      JSON.stringify({ summary: result.summary, issues: result.issues }),
    ],
  );
  return { uploadId: rows[0].id, result };
}

export interface CommitSummary {
  datasetId: number;
  stateRows: number;
  projectRows: number;
  observations: number;
  statesCreated: number;
}

/** Writes already-validated records. Must run inside a transaction. */
export async function commitRecords(
  db: PoolClient,
  result: ValidationResult,
  file: { fileName: string; sha256: string },
  metaIn: z.input<typeof metaSchema>,
  actor: string,
): Promise<CommitSummary> {
  const meta = metaSchema.parse(metaIn);

  // 1. States that do not exist yet (first load only; validation rejects unknown states otherwise).
  let statesCreated = 0;
  const seenStates = new Set<string>();
  for (const s of result.states) {
    if (seenStates.has(s.code)) continue;
    seenStates.add(s.code);
    const r = await db.query(
      `INSERT INTO states (code, name, geom)
       VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326))
       ON CONFLICT (code) DO NOTHING`,
      [s.code, s.name, s.lng, s.lat],
    );
    statesCreated += r.rowCount ?? 0;
  }
  const idRows = await db.query<{ id: number; name: string }>(`SELECT id, name FROM states`);
  const idByName = new Map(idRows.rows.map((r) => [r.name, r.id]));

  // 2. Dataset row.
  const obsCount = result.states.reduce((n, s) => n + Object.keys(s.values).length, 0);
  const ds = await db.query<{ id: number }>(
    `INSERT INTO datasets (name, source, methodology, geographic_level, confidence, collected_on,
        file_name, file_sha256, state_rows, project_rows, observation_count, uploaded_by)
     VALUES ($1,$2,$3,$4,$5,NULLIF($6,'')::date,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [
      meta.name,
      meta.source,
      meta.methodology,
      meta.geographicLevel,
      meta.confidence,
      meta.collectedOn ?? "",
      file.fileName,
      file.sha256,
      result.states.length,
      result.projects.length,
      obsCount,
      actor,
    ],
  );
  const datasetId = ds.rows[0].id;

  // 3. Observations in one bulk insert.
  const sId: number[] = [],
    sInd: string[] = [],
    sYear: number[] = [],
    sVal: number[] = [],
    sStatus: string[] = [];
  for (const s of result.states) {
    const id = idByName.get(s.name);
    if (!id) throw new ImportError(`State "${s.name}" could not be resolved.`, 500);
    for (const [code, value] of Object.entries(s.values)) {
      sId.push(id);
      sInd.push(code);
      sYear.push(s.year);
      sVal.push(value);
      sStatus.push(s.dataStatus);
    }
  }
  if (sId.length) {
    await db.query(
      `INSERT INTO observations (dataset_id, state_id, indicator_code, year, value, data_status)
       SELECT $1, * FROM unnest($2::int[], $3::text[], $4::int[], $5::float8[], $6::text[])`,
      [datasetId, sId, sInd, sYear, sVal, sStatus],
    );
  }

  // 4. Projects.
  for (const p of result.projects) {
    const stateId = idByName.get(p.stateName);
    if (!stateId) throw new ImportError(`State "${p.stateName}" could not be resolved.`, 500);
    await db.query(
      `INSERT INTO projects (dataset_id, project_id, name, state_id, project_type, status,
          capacity_kw, beneficiaries_estimate, commissioning_year, geom, data_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9, ST_SetSRID(ST_MakePoint($10,$11),4326), $12)`,
      [
        datasetId,
        p.projectId,
        p.name,
        stateId,
        p.projectType,
        p.status,
        p.capacityKw,
        p.beneficiaries,
        p.commissioningYear,
        p.lng,
        p.lat,
        p.dataStatus,
      ],
    );
  }

  await db.query(`INSERT INTO audit_log (actor, action, detail) VALUES ($1,'dataset.commit',$2::jsonb)`, [
    actor,
    JSON.stringify({ datasetId, file: file.fileName, sha256: file.sha256, states: result.states.length, projects: result.projects.length }),
  ]);

  return {
    datasetId,
    stateRows: result.states.length,
    projectRows: result.projects.length,
    observations: sId.length,
    statesCreated,
  };
}

export async function commitStaged(
  uploadId: string,
  metaIn: z.input<typeof metaSchema>,
  actor: string,
): Promise<CommitSummary> {
  // Validate metadata first so we fail before touching the database.
  const parsedMeta = metaSchema.safeParse(metaIn);
  if (!parsedMeta.success) {
    const labels: Record<string, string> = {
      name: "Dataset name",
      source: "Source",
      collectedOn: "Collection date",
      confidence: "Confidence",
    };
    throw new ImportError(
      parsedMeta.error.issues
        .map((i) => {
          const key = String(i.path[0] ?? "");
          const bad = i.message.startsWith("Invalid input");
          return bad ? `${labels[key] ?? key} is required.` : i.message;
        })
        .join(" "),
    );
  }
  return withTx(async (db) => {
    const st = await db.query<{
      file_name: string;
      file_sha256: string;
      payload: { stateRows: Record<string, unknown>[] | null; projectRows: Record<string, unknown>[] | null };
      expired: boolean;
    }>(
      `SELECT file_name, file_sha256, payload, (expires_at < now()) AS expired
       FROM upload_staging WHERE id = $1 FOR UPDATE`,
      [uploadId],
    );
    if (st.rowCount === 0) throw new ImportError("That upload was not found. It may already have been confirmed.", 404);
    const row = st.rows[0];
    if (row.expired) throw new ImportError("That upload expired. Please upload the file again.", 410);

    // Same file already active? Refuse silent duplicates.
    const dup = await db.query(`SELECT id FROM datasets WHERE file_sha256 = $1 AND status = 'active' LIMIT 1`, [row.file_sha256]);
    if ((dup.rowCount ?? 0) > 0) {
      throw new ImportError("This exact file is already loaded as an active dataset.", 409);
    }

    const known = await loadKnownStates(db);
    const result = validateParsed(
      { stateRows: row.payload.stateRows ?? undefined, projectRows: row.payload.projectRows ?? undefined },
      { knownStates: known },
    );
    if (!result.ok) throw new ImportError("The data no longer passes validation. Upload the file again.", 422);

    const summary = await commitRecords(db, result, { fileName: row.file_name, sha256: row.file_sha256 }, parsedMeta.data, actor);
    await db.query(`DELETE FROM upload_staging WHERE id = $1`, [uploadId]);
    return summary;
  });
}

export async function revokeDataset(datasetId: number, actor: string): Promise<void> {
  await withTx(async (db) => {
    const r = await db.query(
      `UPDATE datasets SET status='revoked', revoked_at=now(), revoked_by=$2
       WHERE id=$1 AND status='active'`,
      [datasetId, actor],
    );
    if (r.rowCount === 0) throw new ImportError("Dataset not found or already revoked.", 404);
    await db.query(`INSERT INTO audit_log (actor, action, detail) VALUES ($1,'dataset.revoke',$2::jsonb)`, [
      actor,
      JSON.stringify({ datasetId }),
    ]);
  });
}

export async function restoreDataset(datasetId: number, actor: string): Promise<void> {
  await withTx(async (db) => {
    const r = await db.query(
      `UPDATE datasets SET status='active', revoked_at=NULL, revoked_by=NULL WHERE id=$1 AND status='revoked'`,
      [datasetId],
    );
    if (r.rowCount === 0) throw new ImportError("Dataset not found or not revoked.", 404);
    await db.query(`INSERT INTO audit_log (actor, action, detail) VALUES ($1,'dataset.restore',$2::jsonb)`, [
      actor,
      JSON.stringify({ datasetId }),
    ]);
  });
}

/**
 * The active dataset loaded from this exact file, if any. Shown at review time so the admin
 * learns before publishing that `commitStaged` will refuse it (it re-checks inside the transaction).
 */
export async function findActiveDuplicate(sha256: string): Promise<{ id: number; name: string } | null> {
  const r = await query<{ id: number; name: string }>(
    `SELECT id, name FROM datasets WHERE file_sha256 = $1 AND status = 'active' ORDER BY id LIMIT 1`,
    [sha256],
  );
  return r[0] ?? null;
}

/** How many currently visible values the staged rows would replace (same state, indicator, year). */
export async function countSuperseded(result: ValidationResult): Promise<number> {
  const names: string[] = [],
    inds: string[] = [],
    years: number[] = [];
  for (const s of result.states)
    for (const code of Object.keys(s.values)) {
      names.push(s.name);
      inds.push(code);
      years.push(s.year);
    }
  if (!names.length) return 0;
  const r = await query<{ n: number }>(
    `SELECT count(*)::int AS n
     FROM current_observations co
     JOIN states s ON s.id = co.state_id
     JOIN unnest($1::text[], $2::text[], $3::int[]) AS t(name, ind, yr)
       ON t.name = s.name AND t.ind = co.indicator_code AND t.yr = co.year`,
    [names, inds, years],
  );
  return r[0]?.n ?? 0;
}
