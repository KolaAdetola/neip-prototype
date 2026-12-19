/** Applies db/migrations/*.sql in order and seeds the indicator catalogue. Safe to re-run. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { getPool } from "../src/lib/db";
import { upsertIndicators } from "../src/lib/importer";

async function main() {
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
    const dir = path.join(process.cwd(), "db", "migrations");
    const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    for (const f of files) {
      const done = await client.query(`SELECT 1 FROM schema_migrations WHERE name=$1`, [f]);
      if (done.rowCount) {
        console.log(`skip   ${f}`);
        continue;
      }
      await client.query("BEGIN");
      try {
        await client.query(readFileSync(path.join(dir, f), "utf8"));
        await client.query(`INSERT INTO schema_migrations (name) VALUES ($1)`, [f]);
        await client.query("COMMIT");
        console.log(`apply  ${f}`);
      } catch (e) {
        await client.query("ROLLBACK");
        throw e;
      }
    }
    await upsertIndicators(client);
    console.log("indicator catalogue up to date");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
