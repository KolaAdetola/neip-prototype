import { restoreDataset, revokeDataset } from "@/lib/importer";
import { fail, handleError, ok, requireRole } from "@/lib/api";

export const dynamic = "force-dynamic";

/** PATCH { action: "revoke" | "restore" } : revoking hides a dataset; older values reappear. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { user, denied } = await requireRole(req, "editor");
  if (denied) return denied;
  try {
    const { id } = await ctx.params;
    const n = Number(id);
    if (!Number.isInteger(n) || n < 1) return fail(400, "Invalid dataset id.");
    const body = (await req.json().catch(() => ({}))) as { action?: string };
    if (body.action === "revoke") await revokeDataset(n, user.email);
    else if (body.action === "restore") await restoreDataset(n, user.email);
    else return fail(400, 'action must be "revoke" or "restore".');
    return ok({ ok: true }, { cache: false });
  } catch (e) {
    return handleError(e);
  }
}
