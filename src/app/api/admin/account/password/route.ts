import { startSession } from "@/lib/auth";
import { fail, handleError, ok, requireRole } from "@/lib/api";
import { changeOwnPassword, changePasswordSchema, firstIssue } from "@/lib/users";

export const dynamic = "force-dynamic";

/** POST { current, next } : changes your own password. Other sessions end; this one is re-issued. */
export async function POST(req: Request) {
  const { user, denied } = await requireRole(req, "editor");
  if (denied) return denied;
  const parsed = changePasswordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  try {
    const sessionVersion = await changeOwnPassword(user, parsed.data.current, parsed.data.next);
    await startSession({ id: user.id, sessionVersion });
    return ok({ ok: true }, { cache: false });
  } catch (e) {
    return handleError(e);
  }
}
