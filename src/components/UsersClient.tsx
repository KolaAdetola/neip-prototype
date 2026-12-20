"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ROLES, ROLE_HELP, ROLE_LABEL, type Role } from "@/lib/roles";

interface UserRow {
  id: number;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
  createdBy: string | null;
  lastLoginAt: string | null;
  disabledAt: string | null;
}

const field = "mt-1 w-full rounded-md border border-line-strong bg-card px-3 py-2 text-sm";
const btn = "rounded-md border border-line-strong px-3 py-2 text-sm font-medium hover:bg-wash disabled:opacity-60";
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "never";

/** A random, readable temporary password (4 groups of 5, ~99 bits) for the admin to pass on privately. */
function generatePassword(): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789"; // no i, l, o, 0, 1
  const bytes = crypto.getRandomValues(new Uint32Array(20));
  const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return chars.match(/.{5}/g)!.join("-");
}

async function send(url: string, method: "POST" | "PATCH", body: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

function PasswordInput({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="mt-1 flex gap-2">
      {/* Visible text on purpose: the admin needs to read it out or copy it to the person. */}
      <input id={id} type="text" autoComplete="off" spellCheck={false} required minLength={12} maxLength={200} value={value} onChange={(e) => onChange(e.target.value)} className={`${field} mt-0 font-mono`} />
      <button type="button" onClick={() => onChange(generatePassword())} className={btn}>Generate</button>
    </div>
  );
}

function AddUser({ onDone }: { onDone: () => void }) {
  const empty = { name: "", email: "", role: "editor" as Role, password: "" };
  const [f, setF] = useState(empty);
  const [err, setErr] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setCreated(null);
    try {
      await send("/api/admin/users", "POST", f);
      setCreated(`Account created for ${f.email}. Give them the temporary password privately (not by email together with the address); they can change it under My account.`);
      setF(empty);
      onDone();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Could not create the account");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-line bg-card p-5">
      <h2 className="text-xl font-semibold">Add an account</h2>
      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium">Name<input required minLength={2} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={field} /></label>
        <label className="text-sm font-medium">Email<input type="email" required maxLength={254} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={field} /></label>
        <label className="text-sm font-medium">Role
          <select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })} className={field} aria-describedby="role-help">
            {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
          </select>
          <span id="role-help" className="mt-1 block text-xs font-normal text-ink-3">{ROLE_HELP[f.role]}</span>
        </label>
        <div className="text-sm font-medium">
          <label htmlFor="new-pw">Temporary password <span className="font-normal text-ink-3">(12+ characters)</span></label>
          <PasswordInput id="new-pw" value={f.password} onChange={(password) => setF({ ...f, password })} />
        </div>
      </div>
      {err && <p role="alert" className="mt-3 rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{err}</p>}
      {created && <p role="status" className="mt-3 rounded-md bg-forest-50 px-3 py-2 text-sm text-forest-900">{created}</p>}
      <button disabled={busy} className="mt-4 rounded-md bg-forest-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-forest-900 disabled:opacity-60">{busy ? "Creating…" : "Create account"}</button>
    </form>
  );
}

function UserCard({ u, isMe, onDone }: { u: UserRow; isMe: boolean; onDone: () => void }) {
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [pw, setPw] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const disabled = !!u.disabledAt;

  async function patch(body: Record<string, unknown>, done?: string) {
    setBusy(true);
    setErr(null);
    setNote(null);
    try {
      await send(`/api/admin/users/${u.id}`, "PATCH", body);
      if (done) setNote(done);
      onDone();
      return true;
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Request failed");
      return false;
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={`rounded-xl border border-line p-4 text-sm ${disabled ? "bg-wash" : "bg-card"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-ink">{u.name} {isMe && <span className="ml-1 rounded-full bg-wash px-2 py-0.5 text-xs font-semibold text-ink-2">You</span>}</p>
          <p className="break-all text-ink-2">{u.email}</p>
        </div>
        <div className="flex gap-1.5">
          <span className="rounded-full bg-forest-100 px-2 py-0.5 text-xs font-semibold text-forest-800">{ROLE_LABEL[u.role]}</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${disabled ? "bg-bad-wash text-bad" : "bg-wash text-ink-2"}`}>{disabled ? "Disabled" : "Active"}</span>
        </div>
      </div>
      <p className="num mt-2 text-xs text-ink-3">
        Last sign-in {when(u.lastLoginAt)} · created {when(u.createdAt)}{u.createdBy ? ` by ${u.createdBy}` : ""}
      </p>

      {isMe ? (
        <p className="mt-3 text-xs text-ink-3">Change your own password under My account. Another admin can change your role or access.</p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-ink-3">
            <span>Role</span>
            <select aria-label={`Role for ${u.name}`} disabled={busy} value={u.role} onChange={(e) => patch({ role: e.target.value }, "Role changed; their open sessions were signed out.")} className="rounded-md border border-line-strong bg-card px-2 py-2 text-sm text-ink">
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </label>
          <button
            type="button"
            disabled={busy}
            className={btn}
            onClick={() => {
              if (!disabled && !confirm(`Disable ${u.name}? They are signed out at once and can't sign in until re-enabled.`)) return;
              patch({ disabled: !disabled });
            }}
          >
            {disabled ? "Enable" : "Disable"}
          </button>
          <button type="button" disabled={busy} className={btn} onClick={() => { setResetting(!resetting); setPw(""); }} aria-expanded={resetting}>
            Reset password
          </button>
        </div>
      )}

      {resetting && !isMe && (
        <form
          className="mt-3 rounded-lg border border-line bg-paper p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await patch({ password: pw }, "Password reset; their open sessions were signed out. Give them the new password privately.")) setResetting(false);
          }}
        >
          <label htmlFor={`pw-${u.id}`} className="text-xs font-medium">New temporary password</label>
          <PasswordInput id={`pw-${u.id}`} value={pw} onChange={setPw} />
          <button disabled={busy} className="mt-2 rounded-md bg-forest-800 px-3 py-2 text-sm font-medium text-white hover:bg-forest-900 disabled:opacity-60">Save new password</button>
        </form>
      )}
      {err && <p role="alert" className="mt-3 rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{err}</p>}
      {note && <p role="status" className="mt-3 rounded-md bg-forest-50 px-3 py-2 text-sm text-forest-900">{note}</p>}
    </li>
  );
}

export default function UsersClient({ users, meId }: { users: UserRow[]; meId: number }) {
  const router = useRouter();
  const refresh = () => router.refresh();
  return (
    <div className="space-y-8">
      <AddUser onDone={refresh} />
      <section aria-labelledby="accounts-h">
        <h2 id="accounts-h" className="mb-3 text-2xl font-semibold">Accounts <span className="font-normal text-ink-3">({users.length})</span></h2>
        <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {users.map((u) => <UserCard key={u.id} u={u} isMe={u.id === meId} onDone={refresh} />)}
        </ul>
      </section>
    </div>
  );
}
