import { getStateTable, getYears, parseYear } from "@/lib/queries";
import { fail, handleError, ok, provenance } from "@/lib/api";
import { INDICATOR_BY_CODE } from "@/lib/indicators";

export const dynamic = "force-dynamic";

/** GET /api/compare?states=NG-24,NG-19&indicators=electricity_access_pct,clean_cooking_access_pct&year=2025 */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const codes = (url.searchParams.get("states") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    if (codes.length < 2 || codes.length > 5) return fail(400, "Pick between 2 and 5 states (states=NG-01,NG-02).");
    const wanted = (url.searchParams.get("indicators") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    for (const w of wanted) if (!INDICATOR_BY_CODE[w]) return fail(400, `Unknown indicator "${w}".`);
    const years = await getYears();
    const year = parseYear(url.searchParams.get("year") ?? undefined, years);
    if (year === null) return fail(404, "No data loaded yet.");
    const rows = await getStateTable(year);
    const picked = codes.map((c) => rows.find((r) => r.code.toLowerCase() === c.toLowerCase()));
    const missing = codes.filter((_, i) => !picked[i]);
    if (missing.length) return fail(404, `Unknown state code(s): ${missing.join(", ")}.`);
    const keep = wanted.length ? wanted : Object.keys(INDICATOR_BY_CODE);
    return ok({
      ...(await provenance()),
      year,
      indicators: keep,
      states: picked.map((s) => ({
        code: s!.code,
        name: s!.name,
        values: Object.fromEntries(keep.map((k) => [k, s!.values[k] ?? null])),
      })),
    });
  } catch (e) {
    return handleError(e);
  }
}
