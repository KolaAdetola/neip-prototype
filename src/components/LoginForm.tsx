"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const field = "mt-1 w-full rounded-md border border-line-strong bg-card px-3 py-2";

export default function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/admin/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: pw }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Sign-in failed");
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-6 max-w-sm rounded-xl border border-line bg-card p-6">
      <h1 className="text-2xl font-semibold">Admin sign-in</h1>
      <p className="mt-1 text-sm text-ink-2">Upload and manage datasets. Public pages do not need an account.</p>
      <label className="mt-5 block text-sm font-medium" htmlFor="email">Email</label>
      <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
      <label className="mt-4 block text-sm font-medium" htmlFor="pw">Password</label>
      <input id="pw" type="password" autoComplete="current-password" required value={pw} onChange={(e) => setPw(e.target.value)} className={field} />
      {err && <p role="alert" className="mt-3 rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{err}</p>}
      <button disabled={busy || !email || !pw} className="mt-5 w-full rounded-md bg-forest-800 px-4 py-2.5 font-medium text-white hover:bg-forest-900 disabled:opacity-60">{busy ? "Signing in…" : "Sign in"}</button>
      <p className="mt-4 text-xs text-ink-3">Forgotten your password? Ask an admin to reset it.</p>
    </form>
  );
}
