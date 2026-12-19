"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";

interface Issue { severity: "error" | "warning"; sheet: string; row?: number; column?: string; message: string }
interface Report {
  uploadId: string | null;
  fileName: string;
  sheetsFound: string[];
  ok: boolean;
  truncated: boolean;
  willReplaceValues: number;
  duplicateOf: { id: number; name: string } | null;
  summary: { stateRows: number; projectRows: number; indicatorsFound: string[]; years: number[]; errors: number; warnings: number };
  issues: Issue[];
  preview: { states: { name: string; code: string; year: number; values: Record<string, number>; dataStatus: string }[]; projects: { projectId: string; name: string; stateName: string; status: string; capacityKw: number }[] };
  error?: string;
}

type Step = "choose" | "checking" | "report" | "publishing" | "done";

const fieldCls = "mt-1 w-full rounded-md border border-line-strong bg-card px-3 py-2 text-sm";

export default function UploadWizard() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>("choose");
  const [file, setFile] = useState<File | null>(null);
  const [hint, setHint] = useState("auto");
  const [drag, setDrag] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "error" | "warning">("all");
  const [done, setDone] = useState<{ datasetId: number; observations: number } | null>(null);
  const [meta, setMeta] = useState({ name: "", source: "", methodology: "", geographicLevel: "State (reference point)", confidence: "synthetic", collectedOn: "" });

  const pick = (f: File | null | undefined) => {
    if (!f) return;
    setFile(f);
    setErr(null);
    setMeta((m) => ({ ...m, name: m.name || f.name.replace(/\.(xlsx|csv)$/i, "").replace(/[_-]+/g, " ") }));
  };

  async function check() {
    if (!file) return;
    setStep("checking");
    setErr(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("hint", hint);
      const res = await fetch("/api/admin/uploads", { method: "POST", body: fd });
      const data = (await res.json()) as Report;
      if (!res.ok) throw new Error(data.error ?? "The file could not be checked.");
      setReport(data);
      setFilter(data.summary.errors ? "error" : "all");
      setStep("report");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "The file could not be checked.");
      setStep("choose");
    }
  }

  async function publish(e: React.FormEvent) {
    e.preventDefault();
    if (!report?.uploadId) return;
    setStep("publishing");
    setErr(null);
    try {
      const res = await fetch(`/api/admin/uploads/${report.uploadId}/commit`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(meta) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Publishing failed.");
      setDone({ datasetId: data.datasetId, observations: data.observations });
      setStep("done");
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Publishing failed.");
      setStep("report");
    }
  }

  function reset() {
    setStep("choose");
    setFile(null);
    setReport(null);
    setErr(null);
    setDone(null);
    setMeta({ name: "", source: "", methodology: "", geographicLevel: "State (reference point)", confidence: "synthetic", collectedOn: "" });
    if (inputRef.current) inputRef.current.value = "";
  }

  const shown = report?.issues.filter((i) => filter === "all" || i.severity === filter) ?? [];

  if (step === "done" && done) {
    return (
      <div className="rounded-xl border border-forest-200 bg-forest-50 p-6" role="status">
        <h3 className="text-xl font-semibold text-forest-900">Dataset #{done.datasetId} published</h3>
        <p className="mt-1 text-sm text-forest-900">{done.observations.toLocaleString("en-GB")} values are now live on the public site.</p>
        <div className="mt-4 flex gap-2">
          <Link href="/" className="rounded-md bg-forest-800 px-4 py-2 text-sm font-medium text-white">View the dashboard</Link>
          <button onClick={reset} className="rounded-md border border-line-strong bg-card px-4 py-2 text-sm font-medium">Upload another file</button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Step 1 */}
      {(step === "choose" || step === "checking") && (
        <div>
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
            className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${drag ? "border-forest-700 bg-forest-50" : "border-line-strong bg-card"}`}
          >
            <p className="font-medium">{file ? file.name : "Drop an .xlsx or .csv file here"}</p>
            <p className="mt-1 text-sm text-ink-3">{file ? `${(file.size / 1024).toFixed(1)} KB` : "Up to 5 MB. Nothing is published until you confirm."}</p>
            <input ref={inputRef} id="file" type="file" accept=".xlsx,.csv" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
            <label htmlFor="file" className="mt-4 inline-block cursor-pointer rounded-md border border-line-strong bg-paper px-4 py-2 text-sm font-medium hover:bg-wash focus-within:outline-2">Choose file</label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <span className="text-ink-3">File contains</span>
              <select value={hint} onChange={(e) => setHint(e.target.value)} className="rounded-md border border-line-strong bg-card px-2 py-1.5 text-sm">
                <option value="auto">Detect automatically</option>
                <option value="states">State indicators</option>
                <option value="projects">Project records</option>
              </select>
            </label>
            <button onClick={check} disabled={!file || step === "checking"} className="rounded-md bg-forest-800 px-4 py-2 text-sm font-medium text-white hover:bg-forest-900 disabled:opacity-50">
              {step === "checking" ? "Checking…" : "Check file"}
            </button>
          </div>
          {err && <p role="alert" className="mt-3 rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{err}</p>}
        </div>
      )}

      {/* Step 2 */}
      {(step === "report" || step === "publishing") && report && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-2">Checked <strong className="text-ink">{report.fileName}</strong>{report.sheetsFound.length > 1 && <> · sheets: {report.sheetsFound.join(", ")}</>}</p>
            <button onClick={reset} className="text-sm text-ink-3 underline underline-offset-2 hover:text-ink">Start over</button>
          </div>

          <div role="status" className={`rounded-xl border p-4 ${report.duplicateOf ? "border-amber-ink/30 bg-amber-wash text-amber-ink" : report.ok ? "border-forest-200 bg-forest-50 text-forest-900" : "border-bad/30 bg-bad-wash text-bad"}`}>
            <p className="font-semibold">
              {report.duplicateOf ? "Already loaded: nothing new to publish" : report.ok ? "✓ Ready to publish" : `✕ ${report.summary.errors} problem${report.summary.errors === 1 ? "" : "s"} to fix before this can be published`}
              {report.summary.warnings > 0 && <span className="font-normal"> · {report.summary.warnings} warning{report.summary.warnings === 1 ? "" : "s"}</span>}
            </p>
            {report.duplicateOf && <p className="mt-1 text-sm">This exact file is already the active dataset “{report.duplicateOf.name}”. The data is valid, but publishing it again would be refused. To load it again, revoke that dataset first in the upload history below.</p>}
            {report.ok && !report.duplicateOf && <p className="mt-1 text-sm">{report.willReplaceValues > 0 ? `${report.willReplaceValues} values already on the site (same state, indicator and year) will be replaced. Revoking this dataset later brings them back.` : "No existing values will be replaced."}</p>}
          </div>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[["State rows", report.summary.stateRows], ["Project rows", report.summary.projectRows], ["Indicators", report.summary.indicatorsFound.length], ["Years", report.summary.years.join(", ") || "—"]].map(([l, v]) => (
              <div key={String(l)} className="rounded-lg border border-line bg-card p-3"><dt className="text-xs uppercase tracking-wide text-ink-3">{l}</dt><dd className="num mt-1 font-display text-2xl font-semibold">{v}</dd></div>
            ))}
          </dl>

          {report.issues.length > 0 && (
            <div>
              <div className="mb-2 flex items-center gap-2 text-sm" role="group" aria-label="Filter issues">
                {(["all", "error", "warning"] as const).map((f) => (
                  <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)} className={`rounded-full border px-3 py-1 ${filter === f ? "border-forest-800 bg-forest-800 text-white" : "border-line-strong bg-card"}`}>
                    {f === "all" ? "All" : f === "error" ? `Errors (${report.summary.errors})` : `Warnings (${report.summary.warnings})`}
                  </button>
                ))}
              </div>
              <div className="max-h-72 overflow-auto rounded-lg border border-line bg-card">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-wash text-left text-xs uppercase tracking-wide text-ink-2"><tr><th className="px-3 py-2">Type</th><th className="px-3 py-2">Where</th><th className="px-3 py-2">Problem</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {shown.map((i, n) => (
                      <tr key={n} className="align-top">
                        <td className="px-3 py-1.5 whitespace-nowrap"><span className={`font-semibold ${i.severity === "error" ? "text-bad" : "text-amber-ink"}`}>{i.severity === "error" ? "✕ Error" : "⚠ Warning"}</span></td>
                        <td className="num px-3 py-1.5 whitespace-nowrap text-ink-3">{i.sheet}{i.row ? ` · row ${i.row}` : ""}{i.column ? ` · ${i.column}` : ""}</td>
                        <td className="px-3 py-1.5">{i.message}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {report.truncated && <p className="mt-1 text-xs text-ink-3">Only the first 200 issues are listed.</p>}
            </div>
          )}

          {report.ok && report.preview.states.length > 0 && (
            <details className="rounded-lg border border-line bg-card p-3">
              <summary className="cursor-pointer text-sm font-medium">Preview first {report.preview.states.length} state rows</summary>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[480px] text-xs">
                  <thead className="text-left text-ink-3"><tr><th className="py-1 pr-3">State</th><th className="px-2">Year</th>{report.summary.indicatorsFound.slice(0, 4).map((c) => <th key={c} className="px-2">{c.replace(/_/g, " ")}</th>)}</tr></thead>
                  <tbody className="divide-y divide-line">
                    {report.preview.states.map((s) => (
                      <tr key={s.code}><td className="py-1 pr-3 font-medium">{s.name}</td><td className="num px-2">{s.year}</td>{report.summary.indicatorsFound.slice(0, 4).map((c) => <td key={c} className="num px-2">{s.values[c] ?? "—"}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          {report.ok && report.uploadId && !report.duplicateOf && (
            <form onSubmit={publish} className="space-y-4 rounded-xl border border-line bg-card p-5">
              <h3 className="text-xl font-semibold">Describe this dataset</h3>
              <p className="text-sm text-ink-3">This provenance is shown publicly on the Data &amp; methods page.</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="text-sm font-medium">Dataset name<input required minLength={3} maxLength={120} value={meta.name} onChange={(e) => setMeta({ ...meta, name: e.target.value })} className={fieldCls} /></label>
                <label className="text-sm font-medium">Source<input required maxLength={200} placeholder="e.g. NBS survey 2024, or Synthetic test data" value={meta.source} onChange={(e) => setMeta({ ...meta, source: e.target.value })} className={fieldCls} /></label>
                <label className="text-sm font-medium">Geographic level<input maxLength={80} value={meta.geographicLevel} onChange={(e) => setMeta({ ...meta, geographicLevel: e.target.value })} className={fieldCls} /></label>
                <label className="text-sm font-medium">Confidence
                  <select value={meta.confidence} onChange={(e) => setMeta({ ...meta, confidence: e.target.value })} className={fieldCls}>
                    <option value="synthetic">Synthetic (fictional test data)</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
                  </select>
                </label>
                <label className="text-sm font-medium">Collected on (optional)<input type="date" value={meta.collectedOn} onChange={(e) => setMeta({ ...meta, collectedOn: e.target.value })} className={fieldCls} /></label>
                <label className="text-sm font-medium sm:col-span-2">Methodology notes (optional)<textarea rows={3} maxLength={1000} value={meta.methodology} onChange={(e) => setMeta({ ...meta, methodology: e.target.value })} className={fieldCls} /></label>
              </div>
              {meta.confidence !== "synthetic" && <p className="rounded-md bg-amber-wash px-3 py-2 text-sm text-amber-ink">The “Demo data” banner stays on while any active dataset is marked synthetic. Datasets marked low, medium or high are shown as real data.</p>}
              {err && <p role="alert" className="rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{err}</p>}
              <button disabled={step === "publishing"} className="rounded-md bg-forest-800 px-5 py-2.5 font-medium text-white hover:bg-forest-900 disabled:opacity-60">{step === "publishing" ? "Publishing…" : "Publish dataset"}</button>
            </form>
          )}
          {report.duplicateOf && <button onClick={reset} className="rounded-md bg-forest-800 px-4 py-2 text-sm font-medium text-white">Upload a different file</button>}
          {!report.ok && <button onClick={reset} className="rounded-md bg-forest-800 px-4 py-2 text-sm font-medium text-white">Fix the file and upload again</button>}
        </div>
      )}
    </div>
  );
}
