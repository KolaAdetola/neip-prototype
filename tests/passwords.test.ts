import { describe, expect, it } from "vitest";
import { DEFAULT_PARAMS, dummyHash, hashPassword, verifyPassword } from "@/lib/passwords";

// Low-cost parameters keep these tests fast; one test checks the real defaults.
const FAST = { N: 2 ** 10, r: 8, p: 1 };

describe("password hashing", () => {
  it("verifies the right password and rejects a wrong one", async () => {
    const h = await hashPassword("correct horse battery staple", FAST);
    expect(await verifyPassword("correct horse battery staple", h)).toBe(true);
    expect(await verifyPassword("correct horse battery stapl", h)).toBe(false);
    expect(await verifyPassword("", h)).toBe(false);
  });

  it("stores the algorithm and parameters with a fresh salt each time", async () => {
    const a = await hashPassword("same password here", FAST);
    const b = await hashPassword("same password here", FAST);
    expect(a).toMatch(/^scrypt\$1024\$8\$1\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    expect(a).not.toBe(b);
    expect(a).not.toContain("same password here");
  });

  it("uses the OWASP scrypt parameters by default", async () => {
    expect(DEFAULT_PARAMS).toEqual({ N: 2 ** 17, r: 8, p: 1 });
    const h = await hashPassword("a strong default-cost password");
    expect(h.startsWith("scrypt$131072$8$1$")).toBe(true);
    expect(await verifyPassword("a strong default-cost password", h)).toBe(true);
  });

  it("treats Unicode compatibility forms as the same password", async () => {
    const h = await hashPassword("ﬁsh and chips 2026", FAST); // "ﬁ" ligature
    expect(await verifyPassword("fish and chips 2026", h)).toBe(true);
  });

  it("returns false (never throws) for malformed or hostile hashes", async () => {
    for (const bad of ["", "plain", "bcrypt$x", "scrypt$1024$8$1$c2FsdA==", "scrypt$abc$8$1$c2FsdHNhbHQ=$aGFzaGhhc2hoYXNoaGFzaA==", "scrypt$2097152$8$1$c2FsdHNhbHQ=$aGFzaGhhc2hoYXNoaGFzaA==", "scrypt$1024$8$1$$"]) {
      expect(await verifyPassword("anything", bad)).toBe(false);
    }
  });

  it("dummy hash is a valid hash that matches nothing guessable", async () => {
    const d = await dummyHash();
    expect(d.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("", d)).toBe(false);
    expect(await dummyHash()).toBe(d); // computed once
  });
});
