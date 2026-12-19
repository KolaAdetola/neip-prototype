/**
 * Loads the sponsor's synthetic workbook through the SAME parse -> validate -> commit
 * path that the admin upload uses. Idempotent: skips if this exact file is already active.
 *
 *   npm run db:seed                       (uses data/NEIP_developer_test_dataset.xlsx)
 *   npm run db:seed -- path/to/file.xlsx
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { getPool, withTx } from "../src/lib/db";
import { parseUpload } from "../src/lib/parse";
import { validateParsed } from "../src/lib/validation";
import { commitRecords, loadKnownStates } from "../src/lib/importer";

async function main() {
  const file = process.argv[2] ?? path.join(process.cwd(), "data", "NEIP_developer_test_dataset.xlsx");
  const buf = readFileSync(file);
  const parsed = await parseUpload(buf, path.basename(file));

  const summary = await withTx(async (db) => {
    const dup = await db.query(`SELECT id FROM datasets WHERE file_sha256=$1 AND status='active'`, [parsed.sha256]);
    if (dup.rowCount) return { skipped: true as const, datasetId: dup.rows[0].id as number };

    const known = await loadKnownStates(db);
    const result = validateParsed(parsed, { knownStates: known });
    for (const i of result.issues) {
      console.log(`${i.severity.toUpperCase()} [${i.sheet}${i.row ? ` r${i.row}` : ""}] ${i.message}`);
    }
    if (!result.ok) throw new Error(`Seed file failed validation (${result.summary.errors} errors).`);

    return {
      skipped: false as const,
      ...(await commitRecords(
        db,
        result,
        { fileName: parsed.fileName, sha256: parsed.sha256 },
        {
          name: "NEIP developer test dataset (synthetic)",
          source: "NEIP prototype assessment pack — synthetic data supplied for software testing",
          methodology:
            "Fictional values generated for the NEIP developer assessment. Not official statistics; do not cite.",
          geographicLevel: "State (reference point)",
          confidence: "synthetic",
        },
        "seed-script",
      )),
    };
  });

  if (summary.skipped) console.log(`Already loaded as dataset #${summary.datasetId}. Nothing to do.`);
  else console.log(`Loaded dataset #${summary.datasetId}: ${summary.stateRows} state rows, ${summary.projectRows} projects, ${summary.observations} observations.`);
  await getPool().end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
