import { health } from "@/lib/queries";
import { fail, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return ok({ status: "ok", ...(await health()) }, { cache: false });
  } catch {
    return fail(503, "Database unavailable.");
  }
}
