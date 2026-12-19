import { getIndicators, getStateTable, getYears, parseYear } from "@/lib/queries";
import { fail, handleError, ok, provenance } from "@/lib/api";
import { summarize } from "@/lib/stats";

export const dynamic = "force-dynamic";

/** GET /api/states?year=2025&indicator=electricity_access_pct */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const years = await getYears();
    const year = parseYear(url.searchParams.get("year") ?? undefined, years);
    if (year === null) return ok({ ...(await provenance()), years, year: null, states: [] });
    const indicators = await getIndicators();
    const indicator = url.searchParams.get("indicator");
    if (indicator && !indicators.some((i) => i.code === indicator)) {
      return fail(400, `Unknown indicator "${indicator}".`, { valid: indicators.map((i) => i.code) });
    }
    const states = await getStateTable(year);
    return ok({
      ...(await provenance()),
      year,
      years,
      indicators,
      ...(indicator ? { summary: summarize(states, indicator) } : {}),
      states,
    });
  } catch (e) {
    return handleError(e);
  }
}
