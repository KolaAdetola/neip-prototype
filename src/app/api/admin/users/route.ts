import { fail, handleError, ok, requireRole } from "@/lib/api";
import { createUser, firstIssue, listUsers, newUserSchema } from "@/lib/users";

export const dynamic = "force-dynamic";

/** GET : all accounts (admins only). */
export async function GET(req: Request) {
  const { denied } = await requireRole(req, "admin");
  if (denied) return denied;
  try {
    return ok({ users: await listUsers() }, { cache: false });
  } catch (e) {
    return handleError(e);
  }
}

/** POST { email, name, role, password } : creates an account (admins only). */
export async function POST(req: Request) {
  const { user, denied } = await requireRole(req, "admin");
  if (denied) return denied;
  const parsed = newUserSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  try {
    return ok({ user: await createUser(parsed.data, user) }, { cache: false, status: 201 });
  } catch (e) {
    return handleError(e);
  }
}
