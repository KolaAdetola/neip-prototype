import { getNearbyStates, getProjects, getStateTable, getYears, parseYear } from "@/lib/queries";
import { fail, handleError, ok, provenance } from "@/lib/api";
import { rankOf, summarize } from "@/lib/stats";
import { INDICATORS } from "@/lib/indicators";

export const dynamic = "force-dynamic";

/** GET /api/states/NG-24?year=2025 : one state with ranks, national means, neighbours and projects. */
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  try {
    const { code } = await ctx.params;
    const years = await getYears();
    const year = parseYear(new URL(req.url).searchParams.get("year") ?? undefined, years);
    if (year === null) return fail(404, "No data loaded yet.");
    const rows = await getStateTable(year);
    const state = rows.find((r) => r.code.toLowerCase() === code.toLowerCase());
    if (!state) return fail(404, `State "${code}" not found.`);
    const ranks: Record<string, { rank: number; of: number } | null> = {};
    const national: Record<string, number | null> = {};
    for (const i of INDICATORS) {
      ranks[i.code] = rankOf(rows, i.code, state.code);
      national[i.code] = summarize(rows, i.code).mean;
    }
    return ok({
      ...(await provenance()),
      year,
      state,
      ranks,
      nationalMean: national,
      nearbyStates: await getNearbyStates(state.code),
      projects: await getProjects({ state: state.code }),
    });
  } catch (e) {
    return handleError(e);
  }
}
