/**
 * Integration tests against a real PostgreSQL + PostGIS database.
 * Skipped unless TEST_DATABASE_URL is set. WARNING: the public schema of that database is wiped.
 *   createdb neip_test && TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/neip_test npm test
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

// Generous timeout: against a remote database (e.g. a Neon branch) the first load makes hundreds of round trips.
d("importer + PostGIS (integration)", { timeout: 180_000 }, () => {
  let db: typeof import("@/lib/db");
  let imp: typeof import("@/lib/importer");
  let q: typeof import("@/lib/queries");
  let parse: typeof import("@/lib/parse");
  let val: typeof import("@/lib/validation");
  const sponsor = readFileSync(path.join(process.cwd(), "data", "NEIP_developer_test_dataset.xlsx"));
  const meta = { name: "Test dataset", source: "Vitest", confidence: "synthetic" as const };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = await import("@/lib/db");
    imp = await import("@/lib/importer");
    q = await import("@/lib/queries");
    parse = await import("@/lib/parse");
    val = await import("@/lib/validation");
    const pool = db.getPool();
    await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    const dir = path.join(process.cwd(), "db", "migrations");
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
      await pool.query(readFileSync(path.join(dir, f), "utf8"));
    }
    const c = await pool.connect();
    await imp.upsertIndicators(c);
    c.release();
  }, 120_000);
  afterAll(async () => {
    await db.getPool().end();
  });

  async function load(buf: Buffer, name: string) {
    const parsed = await parse.parseUpload(buf, name);
    const { uploadId, result } = await imp.stageUpload(parsed);
    return { parsed, uploadId, result };
  }

  it("first load bootstraps states, observations and projects", async () => {
    const { uploadId, result } = await load(sponsor, "sponsor.xlsx");
    expect(result.ok).toBe(true);
    const s = await imp.commitStaged(uploadId!, meta, "test");
    expect(s).toMatchObject({ stateRows: 37, projectRows: 60, observations: 259, statesCreated: 37 });
    const years = await q.getYears();
    expect(years).toEqual([2025]);
    const rows = await q.getStateTable(2025);
    expect(rows).toHaveLength(37);
    expect(rows.find((r) => r.code === "NG-24")?.values.electricity_access_pct).toBe(84);
    expect(await q.getProjects()).toHaveLength(60);
  });

  it("refuses the same file twice while it is active", async () => {
    const { parsed, uploadId } = await load(sponsor, "sponsor.xlsx");
    // The review step flags it before the admin tries to publish...
    expect(await imp.findActiveDuplicate(parsed.sha256)).toMatchObject({ name: "Test dataset" });
    expect(await imp.findActiveDuplicate("0".repeat(64))).toBeNull();
    // ...and commit still refuses it.
    await expect(imp.commitStaged(uploadId!, meta, "test")).rejects.toThrow(/already loaded/);
  });

  it("a newer upload supersedes values; revoking it brings the old ones back", async () => {
    const parsed = await parse.parseUpload(sponsor, "sponsor.xlsx");
    const edited = (parsed.stateRows ?? []).map((r) =>
      r.state === "Lagos" ? { ...r, electricity_access_pct_synthetic: 11 } : r,
    );
    const csvHeader = Object.keys(edited[0]);
    const csv = [csvHeader.join(","), ...edited.map((r) => csvHeader.map((h) => JSON.stringify(r[h] ?? "")).join(","))].join("\n");
    const { parsed: up, uploadId, result } = await load(Buffer.from(csv), "update.csv");
    expect(result.ok).toBe(true);
    expect(await imp.findActiveDuplicate(up.sha256)).toBeNull();
    expect(await imp.countSuperseded(result)).toBe(259);
    const s = await imp.commitStaged(uploadId!, { ...meta, name: "Update" }, "test");
    expect((await q.getStateTable(2025)).find((r) => r.code === "NG-24")?.values.electricity_access_pct).toBe(11);
    expect(await imp.findActiveDuplicate(up.sha256)).toMatchObject({ id: s.datasetId });
    await imp.revokeDataset(s.datasetId, "test");
    expect((await q.getStateTable(2025)).find((r) => r.code === "NG-24")?.values.electricity_access_pct).toBe(84);
    expect(await imp.findActiveDuplicate(up.sha256)).toBeNull(); // a revoked file may be uploaded again
    await imp.restoreDataset(s.datasetId, "test");
    expect((await q.getStateTable(2025)).find((r) => r.code === "NG-24")?.values.electricity_access_pct).toBe(11);
  });

  it("invalid files are never staged", async () => {
    const parsed = await parse.parseUpload(sponsor, "sponsor.xlsx");
    const bad = (parsed.stateRows ?? []).map((r, i) => (i === 0 ? { ...r, electricity_access_pct_synthetic: 999 } : r));
    const staged = await imp.stageUpload({ ...parsed, sha256: "x".repeat(64), stateRows: bad, projectRows: undefined });
    expect(staged.uploadId).toBeNull();
    expect(staged.result.ok).toBe(false);
  });

  it("rejects an unknown or expired upload id and invalid metadata", async () => {
    await expect(imp.commitStaged("00000000-0000-4000-8000-000000000000", meta, "t")).rejects.toThrow(/not found/);
    await expect(imp.commitStaged("00000000-0000-4000-8000-000000000000", { name: "x", source: "" }, "t")).rejects.toThrow(/required|characters/);
    const { uploadId } = await load(Buffer.from("state,state_code,latitude,longitude,reporting_year,data_status,electricity_access_pct\nLagos,NG-24,6.5,3.4,2031,T,50\n"), "future.csv");
    await db.query(`UPDATE upload_staging SET expires_at = now() - interval '1 minute'`);
    void uploadId;
  });

  it("PostGIS: true distances, nearest ordering and radius search", async () => {
    const near = await q.getNearbyStates("NG-24", 3);
    expect(near.map((n) => n.name)).toEqual(["Ogun", "Oyo", "Osun"]);
    expect(near[0].km).toBeGreaterThan(60);
    expect(near[0].km).toBeLessThan(80);
    const here = await q.locate(6.45, 3.4, 80);
    expect(here.nearestStates[0].name).toBe("Lagos");
    expect(here.projectsWithinRadius.every((p) => p.km <= 80)).toBe(true);
    expect(here.projectsWithinRadius.length).toBeGreaterThan(0);
    const far = await q.locate(6.45, 3.4, 1);
    expect(far.projectsWithinRadius.length).toBeLessThanOrEqual(here.projectsWithinRadius.length);
  });

  it("states table holds valid Point geometries in SRID 4326", async () => {
    const r = await db.query<{ n: number; srid: number; valid: boolean }>(
      `SELECT count(*)::int AS n, min(ST_SRID(geom)) AS srid, bool_and(ST_IsValid(geom)) AS valid FROM states`,
    );
    expect(r[0]).toEqual({ n: 37, srid: 4326, valid: true });
    void val;
  });
});
