import { fail, handleError, ok, requireRole } from "@/lib/api";
import { firstIssue, updateUser, userUpdateSchema } from "@/lib/users";

export const dynamic = "force-dynamic";

/** PATCH { name?, role?, disabled?, password? } : changes another account (admins only). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { user, denied } = await requireRole(req, "admin");
  if (denied) return denied;
  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n) || n < 1) return fail(400, "Invalid account id.");
  const parsed = userUpdateSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  try {
    return ok({ user: await updateUser(n, parsed.data, user) }, { cache: false });
  } catch (e) {
    return handleError(e);
  }
}
