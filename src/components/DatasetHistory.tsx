"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { DatasetRow } from "@/lib/queries";

export default function DatasetHistory({ datasets }: { datasets: DatasetRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function act(id: number, action: "revoke" | "restore") {
    if (action === "revoke" && !confirm("Revoke this dataset? It will disappear from the public site and any values it replaced will reappear. You can restore it later.")) return;
    setBusy(id);
    setErr(null);
    try {
      const res = await fetch(`/api/admin/datasets/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Action failed");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  const when = (iso: string) =>
    new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const statusPill = (d: DatasetRow) => (
    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${d.status === "active" ? "bg-forest-100 text-forest-800" : "bg-wash text-ink-3"}`}>{d.status}</span>
  );
  const actionButton = (d: DatasetRow, size: string) => (
    <button disabled={busy === d.id} onClick={() => act(d.id, d.status === "active" ? "revoke" : "restore")} className={`rounded-md border border-line-strong font-medium hover:bg-wash disabled:opacity-60 ${size}`}>
      {d.status === "active" ? "Revoke" : "Restore"}
    </button>
  );

  return (
    <div>
      {err && <p role="alert" className="mb-3 rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{err}</p>}

      {/* Phones: one card per dataset so status and the revoke/restore action are always visible. */}
      <ul className="space-y-3 sm:hidden">
        {datasets.map((d) => (
          <li key={d.id} className="rounded-lg border border-line bg-card p-4 text-sm">
            <div className="flex items-start justify-between gap-3">
              <p className="font-medium">
                <span className="num text-ink-3">#{d.id}</span> {d.name}
              </p>
              {statusPill(d)}
            </div>
            <p className="mt-1 break-words text-xs text-ink-3">{d.fileName} · {d.source}</p>
            <p className="num mt-2 text-ink-2">{d.stateRows} states · {d.projectRows} projects · {d.confidence}</p>
            <p className="num text-xs text-ink-3">Uploaded {when(d.uploadedAt)}</p>
            <div className="mt-3">{actionButton(d, "px-4 py-2 text-sm")}</div>
          </li>
        ))}
        {datasets.length === 0 && <li className="rounded-lg border border-line p-4 text-center text-ink-3">No datasets yet.</li>}
      </ul>

      <div className="hidden overflow-x-auto rounded-lg border border-line sm:block">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-wash text-left text-xs uppercase tracking-wide text-ink-2">
            <tr>{["#", "Dataset", "Rows", "Confidence", "Uploaded", "Status", ""].map((h) => <th key={h} scope="col" className="px-3 py-2 font-semibold">{h}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line">
            {datasets.map((d) => (
              <tr key={d.id} className="align-top">
                <td className="num px-3 py-2">{d.id}</td>
                <th scope="row" className="px-3 py-2 text-left font-medium">{d.name}<span className="block text-xs font-normal text-ink-3">{d.fileName} · {d.source}</span></th>
                <td className="num px-3 py-2 whitespace-nowrap">{d.stateRows} states · {d.projectRows} projects</td>
                <td className="px-3 py-2">{d.confidence}</td>
                <td className="num px-3 py-2 whitespace-nowrap">{when(d.uploadedAt)}</td>
                <td className="px-3 py-2">{statusPill(d)}</td>
                <td className="px-3 py-2 text-right">{actionButton(d, "px-2.5 py-1 text-xs")}</td>
              </tr>
            ))}
            {datasets.length === 0 && <tr><td colSpan={7} className="px-3 py-6 text-center text-ink-3">No datasets yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
