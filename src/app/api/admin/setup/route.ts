import { checkSetupPassword, clientIp, recordFailure, sameOrigin, sessionConfigured, setupConfigured, startSession, throttled } from "@/lib/auth";
import { fail, handleError, ok } from "@/lib/api";
import { countUsers, createFirstAdmin, firstIssue, setupSchema } from "@/lib/users";

export const dynamic = "force-dynamic";

/**
 * POST { setupPassword, email, name, password } : creates the first admin account.
 * Only works while no account exists; the setup password is the ADMIN_PASSWORD environment variable.
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked.");
  if (!sessionConfigured() || !setupConfigured()) return fail(503, "Admin setup is not configured on this server.");
  // Once any account exists the setup password is dead: refuse before looking at it.
  // (createFirstAdmin re-checks under a table lock, so two simultaneous setups can't both succeed.)
  if ((await countUsers()) > 0) return fail(409, "An admin account already exists. Sign in instead.");
  const key = `ip:${clientIp(req)}`;
  if (throttled(key)) return fail(429, "Too many attempts. Try again in a few minutes.");
  const parsed = setupSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, firstIssue(parsed.error));
  if (!checkSetupPassword(parsed.data.setupPassword)) {
    recordFailure(key);
    return fail(401, "The setup password is incorrect.");
  }
  try {
    const user = await createFirstAdmin(parsed.data);
    await startSession(user);
    return ok({ ok: true }, { cache: false, status: 201 });
  } catch (e) {
    return handleError(e);
  }
}
