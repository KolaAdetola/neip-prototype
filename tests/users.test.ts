import { describe, expect, it } from "vitest";
import { changePasswordSchema, emailSchema, firstIssue, hasRole, newUserSchema, setupSchema, userUpdateSchema } from "@/lib/users";

const good = { name: "Ada Obi", email: "Ada.Obi@Example.org ", role: "editor", password: "long enough password" };

describe("account input rules", () => {
  it("normalises email to trimmed lower case", () => {
    expect(emailSchema.parse("  Ada.Obi@Example.ORG ")).toBe("ada.obi@example.org");
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
  });

  it("accepts a valid new account", () => {
    const r = newUserSchema.parse(good);
    expect(r).toEqual({ name: "Ada Obi", email: "ada.obi@example.org", role: "editor", password: "long enough password" });
  });

  it("rejects short passwords, unknown roles, short names and password = email", () => {
    const cases: [Record<string, unknown>, RegExp][] = [
      [{ ...good, password: "short" }, /12 characters/],
      [{ ...good, role: "owner" }, /role/i],
      [{ ...good, name: "A" }, /name/i],
      [{ ...good, email: "ada.obi.long@example.org", password: "ADA.OBI.LONG@example.org" }, /can't be the email/],
    ];
    for (const [input, msg] of cases) {
      const r = newUserSchema.safeParse(input);
      expect(r.success).toBe(false);
      if (!r.success) expect(firstIssue(r.error)).toMatch(msg);
    }
  });

  it("caps password length so hashing can't be used for a slow-request attack", () => {
    expect(newUserSchema.safeParse({ ...good, password: "x".repeat(201) }).success).toBe(false);
  });

  it("setup needs the setup password and creates an admin-shaped account", () => {
    expect(setupSchema.safeParse({ ...good, setupPassword: "" }).success).toBe(false);
    expect(setupSchema.parse({ ...good, setupPassword: "s" })).not.toHaveProperty("role");
  });

  it("an update must change something, and only valid fields", () => {
    expect(userUpdateSchema.safeParse({}).success).toBe(false);
    expect(userUpdateSchema.safeParse({ disabled: true }).success).toBe(true);
    expect(userUpdateSchema.safeParse({ role: "owner" }).success).toBe(false);
    expect(userUpdateSchema.safeParse({ password: "short" }).success).toBe(false);
  });

  it("a new password must differ from the current one", () => {
    expect(changePasswordSchema.safeParse({ current: "same password 123", next: "same password 123" }).success).toBe(false);
    expect(changePasswordSchema.safeParse({ current: "old password 123", next: "new password 456" }).success).toBe(true);
  });

  it("admins can do everything editors can, not the other way round", () => {
    expect(hasRole({ role: "admin" }, "editor")).toBe(true);
    expect(hasRole({ role: "admin" }, "admin")).toBe(true);
    expect(hasRole({ role: "editor" }, "editor")).toBe(true);
    expect(hasRole({ role: "editor" }, "admin")).toBe(false);
  });
});
