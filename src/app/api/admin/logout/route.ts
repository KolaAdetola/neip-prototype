import { endSession, sameOrigin } from "@/lib/auth";
import { fail, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked.");
  await endSession();
  return ok({ ok: true }, { cache: false });
}
