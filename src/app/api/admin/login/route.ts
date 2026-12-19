import { adminConfigured, checkPassword, clearFailures, clientIp, recordFailure, sameOrigin, startSession, throttled } from "@/lib/auth";
import { fail, ok } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked.");
  if (!adminConfigured()) return fail(503, "Admin sign-in is not configured on this server.");
  const ip = clientIp(req);
  if (throttled(ip)) return fail(429, "Too many attempts. Try again in a few minutes.");
  let password = "";
  try {
    const body = (await req.json()) as { password?: unknown };
    password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
  } catch {
    return fail(400, "Invalid request.");
  }
  if (!checkPassword(password)) {
    recordFailure(ip);
    return fail(401, "Incorrect password.");
  }
  clearFailures(ip);
  await startSession();
  return ok({ ok: true }, { cache: false });
}
