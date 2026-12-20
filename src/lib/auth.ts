/**
 * Admin authentication.
 *  - Per-user accounts (admin_users, see users.ts) with scrypt password hashes.
 *  - A signed, httpOnly, SameSite=Strict session cookie (JWT, HS256, 8 hours) carrying only the
 *    account id and its session version. Every request re-reads the account, so disabling it,
 *    changing its role or resetting its password ends its sessions immediately.
 *  - ADMIN_PASSWORD is now only the setup password: it authorises creating the first admin while
 *    no account exists, and is ignored afterwards.
 *  - Best-effort in-memory login throttling (per server instance) and a same-origin check on
 *    state-changing requests.
 */
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { cache } from "react";
import { createHash, timingSafeEqual } from "node:crypto";
import { getSessionUser, type SessionUser } from "./users";

export const SESSION_COOKIE = "neip_admin";
const SESSION_HOURS = 8;
const DEV_SECRET = "dev-only-secret-do-not-use-in-production-0123456789";

function secretKey(): Uint8Array {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET must be set to 32+ characters in production.");
    }
    return new TextEncoder().encode(DEV_SECRET);
  }
  return new TextEncoder().encode(s);
}

/** Sessions can be signed (always true outside production). */
export function sessionConfigured(): boolean {
  const s = process.env.SESSION_SECRET;
  return process.env.NODE_ENV !== "production" || (!!s && s.length >= 32);
}

function setupPassword(): string | null {
  const p = process.env.ADMIN_PASSWORD;
  if (p && p.length > 0) return p;
  return process.env.NODE_ENV === "production" ? null : "neip-demo-admin";
}

/** A setup password exists, so the first admin account can be created. */
export function setupConfigured(): boolean {
  return setupPassword() !== null;
}

export function checkSetupPassword(input: string): boolean {
  const expected = setupPassword();
  if (!expected) return false;
  const a = createHash("sha256").update(input).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function startSession(user: Pick<SessionUser, "id" | "sessionVersion">): Promise<void> {
  const token = await new SignJWT({ sv: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secretKey());
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/** The signed-in, still-active account for this request, or null. Cached per request. */
export const currentUser = cache(async (): Promise<SessionUser | null> => {
  try {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    const id = Number(payload.sub);
    const sv = Number(payload.sv);
    if (!Number.isInteger(id) || !Number.isInteger(sv)) return null; // e.g. a cookie from the old shared-password scheme
    return await getSessionUser(id, sv);
  } catch {
    return null;
  }
});

/** Reject cross-site POSTs. Browsers always send Origin on cross-origin POSTs. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // same-origin navigations / non-browser clients (cookie still required)
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

// --- login throttling (best effort; resets on cold start). Keys: "ip:<addr>" and "email:<address>". ---
const attempts = new Map<string, { count: number; first: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 6;

export function throttled(...keys: string[]): boolean {
  const now = Date.now();
  return keys.some((k) => {
    const a = attempts.get(k);
    return !!a && now - a.first <= WINDOW_MS && a.count >= MAX_ATTEMPTS;
  });
}
export function recordFailure(...keys: string[]): void {
  const now = Date.now();
  for (const k of keys) {
    const a = attempts.get(k);
    if (!a || now - a.first > WINDOW_MS) attempts.set(k, { count: 1, first: now });
    else a.count++;
  }
}
export function clearFailures(...keys: string[]): void {
  for (const k of keys) attempts.delete(k);
}
export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim();
}
