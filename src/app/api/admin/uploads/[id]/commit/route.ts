import { commitStaged } from "@/lib/importer";
import { fail, handleError, ok, requireRole } from "@/lib/api";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** POST { name, source, methodology?, geographicLevel?, confidence?, collectedOn? } */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { user, denied } = await requireRole(req, "editor");
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    if (!UUID.test(id)) return fail(400, "Invalid upload id.");
    const meta = await req.json().catch(() => null);
    if (!meta || typeof meta !== "object") return fail(400, "Send the dataset details as JSON.");
    const summary = await commitStaged(id, meta, user.email);
    return ok({ ok: true, ...summary }, { cache: false, status: 201 });
  } catch (e) {
    return handleError(e);
  }
}
