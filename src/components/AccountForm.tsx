"use client";

import { useState } from "react";

const field = "mt-1 w-full rounded-md border border-line-strong bg-card px-3 py-2";

export default function AccountForm() {
  const [f, setF] = useState({ current: "", next: "", confirm: "" });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (f.next !== f.confirm) return setMsg({ ok: false, text: "The two new passwords don't match." });
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/account/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ current: f.current, next: f.next }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not change the password");
      setF({ current: "", next: "", confirm: "" });
      setMsg({ ok: true, text: "Password changed. You stay signed in here; any other devices have been signed out." });
    } catch (e2) {
      setMsg({ ok: false, text: e2 instanceof Error ? e2.message : "Could not change the password" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-xl rounded-xl border border-line bg-card p-5">
      <h2 className="text-xl font-semibold">Change password</h2>
      <label className="mt-4 block text-sm font-medium" htmlFor="cur">Current password</label>
      <input id="cur" type="password" autoComplete="current-password" required value={f.current} onChange={set("current")} className={field} />
      <label className="mt-4 block text-sm font-medium" htmlFor="new">New password <span className="font-normal text-ink-3">(12+ characters)</span></label>
      <input id="new" type="password" autoComplete="new-password" required minLength={12} maxLength={200} value={f.next} onChange={set("next")} className={field} />
      <label className="mt-4 block text-sm font-medium" htmlFor="new2">Repeat new password</label>
      <input id="new2" type="password" autoComplete="new-password" required value={f.confirm} onChange={set("confirm")} className={field} />
      {msg && <p role={msg.ok ? "status" : "alert"} className={`mt-3 rounded-md px-3 py-2 text-sm ${msg.ok ? "bg-forest-50 text-forest-900" : "bg-bad-wash text-bad"}`}>{msg.text}</p>}
      <button disabled={busy} className="mt-5 rounded-md bg-forest-800 px-4 py-2.5 font-medium text-white hover:bg-forest-900 disabled:opacity-60">{busy ? "Saving…" : "Change password"}</button>
    </form>
  );
}
