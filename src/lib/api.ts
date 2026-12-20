import { NextResponse } from "next/server";
import { currentUser, sameOrigin } from "./auth";
import { AccountError, firstIssue, hasRole, type Role, type SessionUser } from "./users";
import { ZodError } from "zod";
import { ImportError } from "./importer";
import { UploadParseError } from "./parse";
import { DEMO_NOTICE } from "./constants";
import { query } from "./db";

const PUBLIC_CACHE = "public, s-maxage=60, stale-while-revalidate=300";

export function ok(data: Record<string, unknown>, opts: { cache?: boolean; status?: number } = {}) {
  return NextResponse.json(data, {
    status: opts.status ?? 200,
    headers: opts.cache === false ? { "Cache-Control": "no-store" } : { "Cache-Control": PUBLIC_CACHE },
  });
}

export function fail(status: number, message: string, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

export function handleError(e: unknown) {
  if (e instanceof ImportError) return fail(e.status, e.message);
  if (e instanceof AccountError) return fail(e.status, e.message);
  if (e instanceof ZodError) return fail(400, firstIssue(e));
  if (e instanceof UploadParseError) return fail(400, e.message);
  console.error("[api] unexpected error:", e);
  return fail(500, "Something went wrong on the server.");
}

/**
 * Guard for /api/admin/*: same-origin, a valid session for an active account, and at least `min` role.
 * Usage: `const { user, denied } = await requireRole(req, "editor"); if (denied) return denied;`
 */
export async function requireRole(
  req: Request,
  min: Role,
): Promise<{ user: SessionUser; denied?: undefined } | { user?: undefined; denied: Response }> {
  if (!sameOrigin(req)) return { denied: fail(403, "Cross-site request blocked.") };
  const user = await currentUser();
  if (!user) return { denied: fail(401, "Admin sign-in required.") };
  if (!hasRole(user, min)) return { denied: fail(403, "Your role does not allow this.") };
  return { user };
}

/** Whether any active dataset is synthetic, which switches the demo notice on. */
export async function isDemoData(): Promise<boolean> {
  const r = await query<{ demo: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM datasets WHERE status='active' AND confidence='synthetic') AS demo`,
  );
  return r[0]?.demo ?? true;
}

export async function provenance() {
  const demo = await isDemoData();
  return { demo, notice: demo ? DEMO_NOTICE : null };
}
