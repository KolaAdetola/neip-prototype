/**
 * Admin accounts: input rules (pure, unit-tested) and database operations.
 *
 * Roles: "editor" uploads, publishes, revokes and restores datasets; "admin" can also manage accounts.
 * Every change that should end existing sessions (disable, role change, password change or reset)
 * bumps `session_version`; the session cookie carries the version it was issued with.
 */
import type { PoolClient } from "pg";
import { z } from "zod";
import { query, withTx } from "./db";
import { dummyHash, hashPassword, verifyPassword } from "./passwords";

import { ROLES, type Role } from "./roles";

export { ROLES, ROLE_HELP, ROLE_LABEL, hasRole, type Role } from "./roles";

// ---------- input rules ----------

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address."));
export const nameSchema = z.string().trim().min(2, "Enter a name (2+ characters).").max(80, "Use at most 80 characters.");
export const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters for the password.")
  .max(200, "Use at most 200 characters for the password.");

const notEmail = (d: { email: string; password: string }) => d.password.trim().toLowerCase() !== d.email;
const notEmailMsg = { message: "The password can't be the email address.", path: ["password"] };

export const newUserSchema = z
  .object({ email: emailSchema, name: nameSchema, role: z.enum(ROLES, "Choose a role."), password: passwordSchema })
  .refine(notEmail, notEmailMsg);
export type NewUser = z.infer<typeof newUserSchema>;

export const setupSchema = z
  .object({ setupPassword: z.string().min(1, "Enter the setup password.").max(200), email: emailSchema, name: nameSchema, password: passwordSchema })
  .refine(notEmail, notEmailMsg);

export const userUpdateSchema = z
  .object({ name: nameSchema.optional(), role: z.enum(ROLES).optional(), disabled: z.boolean().optional(), password: passwordSchema.optional() })
  .refine((d) => Object.values(d).some((v) => v !== undefined), { message: "Nothing to change." });
export type UserUpdate = z.infer<typeof userUpdateSchema>;

export const changePasswordSchema = z
  .object({ current: z.string().min(1, "Enter your current password.").max(200), next: passwordSchema })
  .refine((d) => d.next !== d.current, { message: "Choose a password different from the current one.", path: ["next"] });

/** First validation message, for a one-line API error. */
export function firstIssue(e: z.ZodError): string {
  return e.issues[0]?.message ?? "Invalid input.";
}

// ---------- types ----------

export class AccountError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export interface SessionUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  sessionVersion: number;
}

export interface AdminUser {
  id: number;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
  createdBy: string | null;
  lastLoginAt: string | null;
  passwordChangedAt: string;
  disabledAt: string | null;
}

const USER_COLS = `id, email, name, role, created_at AS "createdAt", created_by AS "createdBy",
  last_login_at AS "lastLoginAt", password_changed_at AS "passwordChangedAt", disabled_at AS "disabledAt"`;
const SESSION_COLS = `id, email, name, role, session_version AS "sessionVersion"`;

async function audit(db: PoolClient, actor: string, action: string, detail: Record<string, unknown>) {
  await db.query(`INSERT INTO audit_log (actor, action, detail) VALUES ($1, $2, $3::jsonb)`, [actor, action, JSON.stringify(detail)]);
}

function isUniqueViolation(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: string }).code === "23505";
}

// ---------- reads ----------

export async function countUsers(): Promise<number> {
  const r = await query<{ n: number }>(`SELECT count(*)::int AS n FROM admin_users`);
  return r[0]?.n ?? 0;
}

export async function listUsers(): Promise<AdminUser[]> {
  return query<AdminUser>(`SELECT ${USER_COLS} FROM admin_users ORDER BY disabled_at IS NOT NULL, lower(name), id`);
}

/** The account behind a session, only if it is still active and the session has not been invalidated. */
export async function getSessionUser(id: number, sessionVersion: number): Promise<SessionUser | null> {
  const r = await query<SessionUser>(
    `SELECT ${SESSION_COLS} FROM admin_users WHERE id = $1 AND session_version = $2 AND disabled_at IS NULL`,
    [id, sessionVersion],
  );
  return r[0] ?? null;
}

/** Email + password check. Unknown, disabled and wrong-password cases all take the same time and return null. */
export async function authenticate(emailIn: string, password: string): Promise<SessionUser | null> {
  const email = emailIn.trim().toLowerCase();
  const r = await query<SessionUser & { passwordHash: string; disabled: boolean }>(
    `SELECT ${SESSION_COLS}, password_hash AS "passwordHash", disabled_at IS NOT NULL AS disabled
     FROM admin_users WHERE lower(email) = $1`,
    [email],
  );
  const row = r[0];
  const ok = await verifyPassword(password, row?.passwordHash ?? (await dummyHash()));
  if (!row || !ok || row.disabled) return null;
  await query(`UPDATE admin_users SET last_login_at = now() WHERE id = $1`, [row.id]);
  return { id: row.id, email: row.email, name: row.name, role: row.role, sessionVersion: row.sessionVersion };
}

// ---------- writes ----------

/** Creates the first admin. Refused once any account exists (checked under a table lock, so two racing requests can't both win). */
export async function createFirstAdmin(input: { email: string; name: string; password: string }): Promise<SessionUser> {
  const hash = await hashPassword(input.password);
  return withTx(async (db) => {
    await db.query(`LOCK TABLE admin_users IN SHARE ROW EXCLUSIVE MODE`);
    const n = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM admin_users`);
    if ((n.rows[0]?.n ?? 0) > 0) throw new AccountError("An admin account already exists. Sign in instead.", 409);
    const r = await db.query<SessionUser>(
      `INSERT INTO admin_users (email, name, role, password_hash, created_by, last_login_at)
       VALUES ($1, $2, 'admin', $3, 'setup', now()) RETURNING ${SESSION_COLS}`,
      [input.email, input.name, hash],
    );
    await audit(db, input.email, "user.setup", { userId: r.rows[0].id, role: "admin" });
    return r.rows[0];
  });
}

export async function createUser(input: NewUser, actor: SessionUser): Promise<AdminUser> {
  const hash = await hashPassword(input.password);
  try {
    return await withTx(async (db) => {
      const r = await db.query<AdminUser>(
        `INSERT INTO admin_users (email, name, role, password_hash, created_by)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${USER_COLS}`,
        [input.email, input.name, input.role, hash, actor.email],
      );
      await audit(db, actor.email, "user.create", { userId: r.rows[0].id, email: input.email, role: input.role });
      return r.rows[0];
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw new AccountError("An account with that email already exists.", 409);
    throw e;
  }
}

/**
 * Admin changes to another account. Guards:
 *  - your own account is changed on the My account page, never here (so nobody demotes, disables or
 *    resets themselves by accident);
 *  - the last active admin can't be demoted or disabled.
 */
export async function updateUser(id: number, changes: UserUpdate, actor: SessionUser): Promise<AdminUser> {
  if (id === actor.id) throw new AccountError("Use My account to change your own details.", 400);
  const hash = changes.password ? await hashPassword(changes.password) : null;
  return withTx(async (db) => {
    // Serialise account changes so two admins can't demote each other at the same moment.
    await db.query(`LOCK TABLE admin_users IN SHARE ROW EXCLUSIVE MODE`);
    const cur = await db.query<{ role: Role; disabled: boolean }>(
      `SELECT role, disabled_at IS NOT NULL AS disabled FROM admin_users WHERE id = $1`,
      [id],
    );
    const target = cur.rows[0];
    if (!target) throw new AccountError("Account not found.", 404);

    const losesAdmin =
      target.role === "admin" && !target.disabled && ((changes.role && changes.role !== "admin") || changes.disabled === true);
    if (losesAdmin) {
      const others = await db.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM admin_users WHERE role = 'admin' AND disabled_at IS NULL AND id <> $1`,
        [id],
      );
      if ((others.rows[0]?.n ?? 0) === 0) throw new AccountError("At least one active admin is required.", 409);
    }

    const roleChanged = changes.role !== undefined && changes.role !== target.role;
    const disabledChanged = changes.disabled !== undefined && changes.disabled !== target.disabled;
    const endSessions = roleChanged || disabledChanged || hash !== null;
    const r = await db.query<AdminUser>(
      `UPDATE admin_users SET
         name = COALESCE($2, name),
         role = COALESCE($3, role),
         disabled_at = CASE WHEN $4::boolean IS NULL THEN disabled_at WHEN $4 THEN COALESCE(disabled_at, now()) ELSE NULL END,
         password_hash = COALESCE($5, password_hash),
         password_changed_at = CASE WHEN $5::text IS NULL THEN password_changed_at ELSE now() END,
         session_version = session_version + CASE WHEN $6 THEN 1 ELSE 0 END
       WHERE id = $1 RETURNING ${USER_COLS}`,
      [id, changes.name ?? null, changes.role ?? null, changes.disabled ?? null, hash, endSessions],
    );
    // Never log the password itself; only that it was reset.
    await audit(db, actor.email, "user.update", {
      userId: id,
      ...(changes.name !== undefined && { name: changes.name }),
      ...(roleChanged && { role: changes.role }),
      ...(disabledChanged && { disabled: changes.disabled }),
      ...(hash !== null && { passwordReset: true }),
    });
    return r.rows[0];
  });
}

/** Self-service password change. Returns the new session version so the caller can re-issue this device's session. */
export async function changeOwnPassword(user: SessionUser, current: string, next: string): Promise<number> {
  const r = await query<{ passwordHash: string }>(`SELECT password_hash AS "passwordHash" FROM admin_users WHERE id = $1`, [user.id]);
  if (!r[0] || !(await verifyPassword(current, r[0].passwordHash))) {
    throw new AccountError("Your current password is incorrect.", 400);
  }
  if (next.trim().toLowerCase() === user.email) throw new AccountError("The password can't be the email address.", 400);
  const hash = await hashPassword(next);
  return withTx(async (db) => {
    const u = await db.query<{ sessionVersion: number }>(
      `UPDATE admin_users SET password_hash = $2, password_changed_at = now(), session_version = session_version + 1
       WHERE id = $1 RETURNING session_version AS "sessionVersion"`,
      [user.id, hash],
    );
    await audit(db, user.email, "user.password_change", { userId: user.id });
    return u.rows[0].sessionVersion;
  });
}
