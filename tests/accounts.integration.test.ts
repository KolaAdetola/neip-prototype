/**
 * Admin accounts against a real database. Skipped unless TEST_DATABASE_URL is set.
 * WARNING: the public schema of that database is wiped.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const url = process.env.TEST_DATABASE_URL;
const d = url ? describe : describe.skip;

d("admin accounts (integration)", { timeout: 120_000 }, () => {
  let db: typeof import("@/lib/db");
  let u: typeof import("@/lib/users");

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = await import("@/lib/db");
    u = await import("@/lib/users");
    const pool = db.getPool();
    await pool.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    const dir = path.join(process.cwd(), "db", "migrations");
    for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
      await pool.query(readFileSync(path.join(dir, f), "utf8"));
    }
  }, 120_000);
  afterAll(async () => {
    await db.getPool().end();
  });

  const pw = { admin: "first admin password 1", editor: "editor password 22", admin2: "second admin password 3" };
  let admin: import("@/lib/users").SessionUser;
  let editorId: number;
  let admin2Id: number;

  it("creates the first admin once; a second setup is refused", async () => {
    expect(await u.countUsers()).toBe(0);
    admin = await u.createFirstAdmin({ email: "ada@example.org", name: "Ada", password: pw.admin });
    expect(admin).toMatchObject({ email: "ada@example.org", role: "admin", sessionVersion: 1 });
    await expect(u.createFirstAdmin({ email: "eve@example.org", name: "Eve", password: "another password 1" })).rejects.toMatchObject({ status: 409 });
    expect(await u.countUsers()).toBe(1);
  });

  it("signs in with the right password only; email is case-insensitive", async () => {
    expect(await u.authenticate("ADA@example.org ", pw.admin)).toMatchObject({ id: admin.id });
    expect(await u.authenticate("ada@example.org", "wrong password 123")).toBeNull();
    expect(await u.authenticate("nobody@example.org", pw.admin)).toBeNull();
    const [row] = await db.query<{ last: Date | null }>(`SELECT last_login_at AS last FROM admin_users WHERE id=$1`, [admin.id]);
    expect(row.last).not.toBeNull();
  });

  it("admins create accounts; duplicate emails (any case) are refused", async () => {
    const e = await u.createUser({ email: "bola@example.org", name: "Bola", role: "editor", password: pw.editor }, admin);
    editorId = e.id;
    expect(e).toMatchObject({ role: "editor", createdBy: "ada@example.org", disabledAt: null });
    await expect(u.createUser({ email: "bola@example.org", name: "Bola 2", role: "editor", password: pw.editor }, admin)).rejects.toMatchObject({ status: 409 });
    await expect(db.query(`INSERT INTO admin_users (email, name, role, password_hash) VALUES ('BOLA@example.org','x','editor','x')`)).rejects.toThrow();
  });

  it("disabling ends the session at once and blocks sign-in; enabling restores sign-in", async () => {
    const s = (await u.authenticate("bola@example.org", pw.editor))!;
    expect(await u.getSessionUser(s.id, s.sessionVersion)).not.toBeNull();
    await u.updateUser(editorId, { disabled: true }, admin);
    expect(await u.getSessionUser(s.id, s.sessionVersion)).toBeNull();
    expect(await u.authenticate("bola@example.org", pw.editor)).toBeNull();
    await u.updateUser(editorId, { disabled: false }, admin);
    const again = (await u.authenticate("bola@example.org", pw.editor))!;
    expect(again.sessionVersion).toBeGreaterThan(s.sessionVersion); // the old session stays dead
    expect(await u.getSessionUser(s.id, s.sessionVersion)).toBeNull();
  });

  it("an admin password reset ends old sessions; only the new password works", async () => {
    const s = (await u.authenticate("bola@example.org", pw.editor))!;
    await u.updateUser(editorId, { password: "reset by admin 4567" }, admin);
    expect(await u.getSessionUser(s.id, s.sessionVersion)).toBeNull();
    expect(await u.authenticate("bola@example.org", pw.editor)).toBeNull();
    expect(await u.authenticate("bola@example.org", "reset by admin 4567")).not.toBeNull();
    pw.editor = "reset by admin 4567";
  });

  it("nobody changes their own account here, and the last active admin can't be demoted or disabled", async () => {
    await expect(u.updateUser(admin.id, { role: "editor" }, admin)).rejects.toMatchObject({ status: 400 });
    const a2 = await u.createUser({ email: "chi@example.org", name: "Chi", role: "admin", password: pw.admin2 }, admin);
    admin2Id = a2.id;
    const chi = (await u.authenticate("chi@example.org", pw.admin2))!;
    // Chi demotes Ada: allowed, because Chi remains an active admin.
    await u.updateUser(admin.id, { role: "editor" }, chi);
    // Ada (now an editor) can't be the actor for account changes in the app (route requires admin), but the
    // last-admin rule holds regardless of who asks: Chi is now the only admin.
    await expect(u.updateUser(admin2Id, { role: "editor" }, { ...admin, role: "admin" })).rejects.toMatchObject({ status: 409 });
    await expect(u.updateUser(admin2Id, { disabled: true }, { ...admin, role: "admin" })).rejects.toMatchObject({ status: 409 });
    await u.updateUser(admin.id, { role: "admin" }, chi); // restore Ada
    expect(await u.getSessionUser(admin.id, admin.sessionVersion)).toBeNull(); // role changes end sessions too
  });

  it("changing your own password needs the current one and ends your other sessions", async () => {
    const s = (await u.authenticate("bola@example.org", pw.editor))!;
    await expect(u.changeOwnPassword(s, "not my password 1", "brand new password 1")).rejects.toMatchObject({ status: 400 });
    const sv = await u.changeOwnPassword(s, pw.editor, "brand new password 1");
    expect(sv).toBe(s.sessionVersion + 1);
    expect(await u.getSessionUser(s.id, s.sessionVersion)).toBeNull();
    expect(await u.getSessionUser(s.id, sv)).not.toBeNull();
    expect(await u.authenticate("bola@example.org", "brand new password 1")).not.toBeNull();
  });

  it("the audit log names the actor and never contains a password", async () => {
    const rows = await db.query<{ actor: string; action: string; detail: unknown }>(`SELECT actor, action, detail FROM audit_log ORDER BY id`);
    expect(rows.map((r) => r.action)).toEqual(expect.arrayContaining(["user.setup", "user.create", "user.update", "user.password_change"]));
    expect(rows.find((r) => r.action === "user.create")?.actor).toBe("ada@example.org");
    expect(rows.some((r) => (r.detail as { passwordReset?: boolean }).passwordReset === true)).toBe(true);
    const all = JSON.stringify(rows);
    for (const secret of ["first admin password 1", "reset by admin 4567", "brand new password 1", "scrypt$"]) expect(all).not.toContain(secret);
    expect(await u.listUsers()).toHaveLength(3);
  });
});
