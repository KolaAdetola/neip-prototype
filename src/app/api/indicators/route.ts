import { getIndicators } from "@/lib/queries";
import { handleError, ok, provenance } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return ok({ ...(await provenance()), indicators: await getIndicators() });
  } catch (e) {
    return handleError(e);
  }
}
