import { clearFailures, clientIp, recordFailure, sameOrigin, sessionConfigured, startSession, throttled } from "@/lib/auth";
import { fail, ok } from "@/lib/api";
import { authenticate } from "@/lib/users";

export const dynamic = "force-dynamic";

/** POST { email, password } : signs in an active account. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked.");
  if (!sessionConfigured()) return fail(503, "Admin sign-in is not configured on this server.");
  let email = "";
  let password = "";
  try {
    const body = (await req.json()) as { email?: unknown; password?: unknown };
    email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 254) : "";
    password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
  } catch {
    return fail(400, "Invalid request.");
  }
  if (!email || !password) return fail(400, "Enter your email and password.");
  const keys = [`ip:${clientIp(req)}`, `email:${email}`];
  if (throttled(...keys)) return fail(429, "Too many attempts. Try again in a few minutes.");
  const user = await authenticate(email, password);
  if (!user) {
    recordFailure(...keys);
    return fail(401, "Incorrect email or password.");
  }
  clearFailures(...keys);
  await startSession(user);
  return ok({ ok: true, user: { name: user.name, role: user.role } }, { cache: false });
}
