import { NextResponse } from "next/server";
import { isAdmin, sameOrigin } from "./auth";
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
  if (e instanceof UploadParseError) return fail(400, e.message);
  console.error("[api] unexpected error:", e);
  return fail(500, "Something went wrong on the server.");
}

/** Admin guard: same-origin + valid session cookie. Returns a Response when access is denied. */
export async function requireAdmin(req: Request) {
  if (!sameOrigin(req)) return fail(403, "Cross-site request blocked.");
  if (!(await isAdmin())) return fail(401, "Admin sign-in required.");
  return null;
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
