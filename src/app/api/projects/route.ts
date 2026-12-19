import { getProjects } from "@/lib/queries";
import { handleError, ok, provenance } from "@/lib/api";

export const dynamic = "force-dynamic";

/** GET /api/projects?state=NG-24&status=Operational&type=Solar%20mini-grid */
export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams;
    const projects = await getProjects({
      state: p.get("state") ?? undefined,
      status: p.get("status") ?? undefined,
      type: p.get("type") ?? undefined,
    });
    return ok({
      ...(await provenance()),
      count: projects.length,
      totalCapacityKw: projects.reduce((a, b) => a + b.capacityKw, 0),
      totalBeneficiaries: projects.reduce((a, b) => a + b.beneficiaries, 0),
      projects,
    });
  } catch (e) {
    return handleError(e);
  }
}
