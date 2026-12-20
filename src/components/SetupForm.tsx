"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

const field = "mt-1 w-full rounded-md border border-line-strong bg-card px-3 py-2";

/** Shown only while no account exists: creates the first admin, authorised by the server's setup password. */
export default function SetupForm() {
  const router = useRouter();
  const [f, setF] = useState({ setupPassword: "", name: "", email: "", password: "", confirm: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.password !== f.confirm) return setErr("The two new passwords don't match.");
    setBusy(true);
    setErr(null);
    try {
      const { confirm: _confirm, ...body } = f;
      const res = await fetch("/api/admin/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Setup failed");
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Setup failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto mt-6 max-w-md rounded-xl border border-line bg-card p-6">
      <h1 className="text-2xl font-semibold">Create the first admin account</h1>
      <p className="mt-1 text-sm text-ink-2">
        No accounts exist yet. Enter the server&apos;s setup password (the <code>ADMIN_PASSWORD</code> environment variable) to create
        yours. After this, everyone signs in with their own email and password, and the setup password is no longer accepted.
      </p>
      <label className="mt-5 block text-sm font-medium" htmlFor="setup">Setup password</label>
      <input id="setup" type="password" autoComplete="off" required value={f.setupPassword} onChange={set("setupPassword")} className={field} />
      <label className="mt-4 block text-sm font-medium" htmlFor="name">Your name</label>
      <input id="name" autoComplete="name" required minLength={2} maxLength={80} value={f.name} onChange={set("name")} className={field} />
      <label className="mt-4 block text-sm font-medium" htmlFor="email">Your email</label>
      <input id="email" type="email" autoComplete="username" required value={f.email} onChange={set("email")} className={field} />
      <label className="mt-4 block text-sm font-medium" htmlFor="pw">New password <span className="font-normal text-ink-3">(12+ characters)</span></label>
      <input id="pw" type="password" autoComplete="new-password" required minLength={12} maxLength={200} value={f.password} onChange={set("password")} className={field} />
      <label className="mt-4 block text-sm font-medium" htmlFor="pw2">Repeat new password</label>
      <input id="pw2" type="password" autoComplete="new-password" required value={f.confirm} onChange={set("confirm")} className={field} />
      {err && <p role="alert" className="mt-3 rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{err}</p>}
      <button disabled={busy} className="mt-5 w-full rounded-md bg-forest-800 px-4 py-2.5 font-medium text-white hover:bg-forest-900 disabled:opacity-60">{busy ? "Creating…" : "Create admin account"}</button>
    </form>
  );
}
