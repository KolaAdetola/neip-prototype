import { listDatasets } from "@/lib/queries";
import { handleError, ok, requireRole } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { denied } = await requireRole(req, "editor");
  if (denied) return denied;
  try {
    return ok({ datasets: await listDatasets() }, { cache: false });
  } catch (e) {
    return handleError(e);
  }
}
