import { getIndicators, getProjects, getStateTable, getYears, parseYear } from "@/lib/queries";
import { fail, handleError } from "@/lib/api";
import { toCsv } from "@/lib/csv";

export const dynamic = "force-dynamic";

/** GET /api/export?type=states&year=2025  or  /api/export?type=projects */
export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams;
    const type = p.get("type") ?? "states";
    let body: string;
    let name: string;
    if (type === "projects") {
      const rows = await getProjects();
      body = toCsv(
        ["project_id", "project_name", "state", "state_code", "project_type", "status", "capacity_kw", "beneficiaries_estimate", "commissioning_year", "latitude", "longitude", "data_status"],
        rows.map((r) => [r.projectId, r.name, r.stateName, r.stateCode, r.projectType, r.status, r.capacityKw, r.beneficiaries, r.commissioningYear, r.lat, r.lng, r.dataStatus]),
      );
      name = "neip-projects.csv";
    } else if (type === "states") {
      const years = await getYears();
      const year = parseYear(p.get("year") ?? undefined, years);
      if (year === null) return fail(404, "No data loaded yet.");
      const inds = await getIndicators();
      const rows = await getStateTable(year);
      body = toCsv(
        ["state", "state_code", "latitude", "longitude", "reporting_year", ...inds.map((i) => i.code), "data_status"],
        rows.map((r) => [r.name, r.code, r.lat, r.lng, year, ...inds.map((i) => r.values[i.code] ?? ""), r.dataStatus ?? ""]),
      );
      name = `neip-states-${year}.csv`;
    } else {
      return fail(400, 'type must be "states" or "projects".');
    }
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "public, s-maxage=60",
      },
    });
  } catch (e) {
    return handleError(e);
  }
}
