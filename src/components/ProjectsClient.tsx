"use client";

import { useMemo, useState } from "react";
import MapLoader from "./MapLoader";
import StatusIcon from "./StatusIcon";
import type { ProjectRow, LocateResult } from "@/lib/queries";
import type { StateRow } from "@/lib/stats";
import { STATUS_STYLE } from "@/lib/status";

interface LocateResponse extends LocateResult {
  insideNigeriaBox: boolean;
  error?: string;
}

export default function ProjectsClient({ projects, states }: { projects: ProjectRow[]; states: StateRow[] }) {
  const [statuses, setStatuses] = useState<string[]>([]);
  const [type, setType] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [selectedProject, setSelectedProject] = useState<string | null>(null);
  const [pin, setPin] = useState<{ lat: number; lng: number; radiusKm: number } | null>(null);
  const [radius, setRadius] = useState(50);
  const [loc, setLoc] = useState<LocateResponse | null>(null);
  const [locBusy, setLocBusy] = useState(false);
  const [locErr, setLocErr] = useState<string | null>(null);

  const types = useMemo(() => [...new Set(projects.map((p) => p.projectType))].sort(), [projects]);
  const statusList = useMemo(() => {
    const present = [...new Set(projects.map((p) => p.status))];
    const order = Object.keys(STATUS_STYLE);
    return present.sort((a, b) => (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99);
  }, [projects]);

  const filtered = useMemo(
    () => projects.filter((p) => (statuses.length === 0 || statuses.includes(p.status)) && (!type || p.projectType === type) && (!stateCode || p.stateCode === stateCode)),
    [projects, statuses, type, stateCode],
  );
  const totals = useMemo(() => ({ kw: filtered.reduce((a, p) => a + p.capacityKw, 0), ben: filtered.reduce((a, p) => a + p.beneficiaries, 0) }), [filtered]);
  const countBy = (s: string) => projects.filter((p) => p.status === s && (!type || p.projectType === type) && (!stateCode || p.stateCode === stateCode)).length;

  async function runLocate(lat: number, lng: number, r = radius) {
    setLocBusy(true);
    setLocErr(null);
    setPin({ lat, lng, radiusKm: r });
    try {
      const res = await fetch(`/api/locate?lat=${lat}&lng=${lng}&radiusKm=${r}`);
      const data = (await res.json()) as LocateResponse;
      if (!res.ok) throw new Error(data.error ?? "Lookup failed");
      setLoc(data);
    } catch (e) {
      setLoc(null);
      setLocErr(e instanceof Error ? e.message : "Lookup failed");
    } finally {
      setLocBusy(false);
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) return setLocErr("Your browser does not support location lookup.");
    setLocBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => runLocate(Number(pos.coords.latitude.toFixed(4)), Number(pos.coords.longitude.toFixed(4))),
      () => {
        setLocBusy(false);
        setLocErr("Location permission was not granted. You can tap or click the map instead.");
      },
      { timeout: 8000 },
    );
  }

  const toggle = (s: string) => setStatuses((cur) => (cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]));

  return (
    <div className="space-y-6">
      {/* filters */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
        {statusList.map((s) => {
          const on = statuses.includes(s);
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(s)}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium ${on ? "border-forest-800 bg-forest-800 text-white" : "border-line-strong bg-card text-ink-2 hover:border-forest-700"}`}
            >
              <span className="rounded-full bg-white p-0.5"><StatusIcon status={s} size={13} /></span>
              {s} <span className="num opacity-70">{countBy(s)}</span>
            </button>
          );
        })}
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Project type" className="rounded-md border border-line-strong bg-card px-2.5 py-1.5 text-sm">
          <option value="">All project types</option>
          {types.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select value={stateCode} onChange={(e) => setStateCode(e.target.value)} aria-label="State" className="rounded-md border border-line-strong bg-card px-2.5 py-1.5 text-sm">
          <option value="">All states</option>
          {states.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}
        </select>
        {(statuses.length > 0 || type || stateCode) && (
          <button type="button" onClick={() => { setStatuses([]); setType(""); setStateCode(""); }} className="px-2 text-sm text-ink-3 underline underline-offset-2 hover:text-ink">Reset</button>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          ["Projects", filtered.length.toLocaleString("en-GB")],
          ["Combined capacity", `${totals.kw.toLocaleString("en-GB")} kW`],
          ["Est. beneficiaries", totals.ben.toLocaleString("en-GB")],
        ].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-line bg-card p-3 sm:p-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-3 sm:text-xs">{l}</p>
            <p className="num mt-1 font-display text-xl font-semibold sm:text-3xl">{v}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-labelledby="pm-h" className="space-y-2">
          <h2 id="pm-h" className="text-xl font-semibold">Project map</h2>
          <p className="text-sm text-ink-3">Tap or click empty map space to drop a pin and see what is nearby. Grey dots are state reference points.</p>
          <div className="h-[420px] overflow-hidden rounded-xl border border-line sm:h-[540px]">
            <MapLoader
              states={states}
              statesAsContext
              projects={filtered}
              selectedProject={selectedProject}
              onSelectProject={setSelectedProject}
              pin={pin}
              onPick={(lat, lng) => runLocate(lat, lng)}
              label="Map of demo energy projects"
            />
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2" aria-label="Status key">
            {Object.keys(STATUS_STYLE).map((s) => (
              <li key={s} className="flex items-center gap-1.5"><StatusIcon status={s} /> {s}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="near-h" className="rounded-xl border border-line bg-card p-4" aria-live="polite">
          <h2 id="near-h" className="text-xl font-semibold">What’s near a point?</h2>
          <p className="mt-1 text-sm text-ink-3">Powered by PostGIS: true distances and a radius search from any spot you choose.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-sm">
              <span className="text-ink-3">Radius</span>
              <select
                value={radius}
                onChange={(e) => { const r = Number(e.target.value); setRadius(r); if (pin) runLocate(pin.lat, pin.lng, r); }}
                className="rounded-md border border-line-strong bg-card px-2 py-1.5 text-sm"
              >
                {[25, 50, 100, 200].map((r) => <option key={r} value={r}>{r} km</option>)}
              </select>
            </label>
            <button type="button" onClick={useMyLocation} disabled={locBusy} className="rounded-md border border-line-strong px-3 py-1.5 text-sm font-medium hover:bg-wash disabled:opacity-60">Use my location</button>
            {pin && <button type="button" onClick={() => { setPin(null); setLoc(null); setLocErr(null); }} className="px-2 text-sm text-ink-3 underline underline-offset-2">Clear pin</button>}
          </div>
          {locBusy && <p className="mt-4 text-sm text-ink-3">Searching…</p>}
          {locErr && <p role="alert" className="mt-4 rounded-md bg-bad-wash px-3 py-2 text-sm text-bad">{locErr}</p>}
          {!pin && !locBusy && !locErr && <p className="mt-4 text-sm text-ink-2">No pin yet. Tap or click the map, or use your location.</p>}
          {loc && pin && !locBusy && (
            <div className="mt-4 space-y-4 text-sm">
              <p className="num text-ink-3">Pin at {loc.point.lat}°N, {loc.point.lng}°E</p>
              {!loc.insideNigeriaBox && <p className="rounded-md bg-amber-wash px-3 py-2 text-amber-ink">This point is outside Nigeria’s approximate bounds.</p>}
              <div>
                <h3 className="font-sans text-sm font-semibold" style={{ fontFamily: "var(--font-sans)", letterSpacing: 0 }}>Nearest state reference points</h3>
                <ol className="mt-1 divide-y divide-line">
                  {loc.nearestStates.map((n) => (
                    <li key={n.code} className="flex justify-between py-1.5"><a className="font-medium text-forest-800 hover:underline" href={`/states/${n.code}`}>{n.name}</a><span className="num text-ink-3">{n.km} km</span></li>
                  ))}
                </ol>
              </div>
              <div>
                <h3 className="font-sans text-sm font-semibold" style={{ fontFamily: "var(--font-sans)", letterSpacing: 0 }}>Projects within {loc.radiusKm} km ({loc.projectsWithinRadius.length})</h3>
                {loc.projectsWithinRadius.length === 0 ? (
                  <p className="mt-1 text-ink-2">None in range. Try a wider radius.</p>
                ) : (
                  <ul className="mt-1 divide-y divide-line">
                    {loc.projectsWithinRadius.map((p) => (
                      <li key={p.projectId} className="flex items-start justify-between gap-3 py-1.5">
                        <button type="button" onClick={() => setSelectedProject(p.projectId)} className="text-left hover:underline">
                          <StatusIcon status={p.status} /> <span className="font-medium">{p.projectId}</span>
                          <span className="block pl-5 text-xs text-ink-3">{p.projectType} · {p.stateName}</span>
                        </button>
                        <span className="num shrink-0 text-ink-3">{p.km} km</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      <section aria-labelledby="pt-h" className="rounded-xl border border-line bg-card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="pt-h" className="text-xl font-semibold">All projects <span className="text-base font-normal text-ink-3">({filtered.length})</span></h2>
          <a href="/api/export?type=projects" className="rounded-md border border-line-strong px-3 py-1.5 text-sm font-medium hover:bg-wash">Download CSV</a>
        </div>
        <div className="max-h-[520px] overflow-auto rounded-lg border border-line">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <thead className="sticky top-0 bg-wash text-left text-xs uppercase tracking-wide text-ink-2">
              <tr>
                {["ID", "State", "Type", "Status", "kW", "Beneficiaries", "Year", "Data status"].map((h, i) => (
                  <th key={h} scope="col" className={`px-3 py-2 font-semibold ${i >= 4 && i <= 6 ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((p) => (
                <tr key={p.projectId} onClick={() => setSelectedProject(p.projectId)} className={`cursor-pointer hover:bg-forest-50 ${selectedProject === p.projectId ? "bg-forest-100" : ""}`}>
                  <th scope="row" className="num whitespace-nowrap px-3 py-1.5 text-left font-medium">{p.projectId}</th>
                  <td className="px-3 py-1.5"><a href={`/states/${p.stateCode}`} className="text-forest-800 hover:underline" onClick={(e) => e.stopPropagation()}>{p.stateName}</a></td>
                  <td className="px-3 py-1.5">{p.projectType}</td>
                  <td className="whitespace-nowrap px-3 py-1.5"><StatusIcon status={p.status} /> {p.status}</td>
                  <td className="num px-3 py-1.5 text-right">{p.capacityKw.toLocaleString("en-GB")}</td>
                  <td className="num px-3 py-1.5 text-right">{p.beneficiaries.toLocaleString("en-GB")}</td>
                  <td className="num px-3 py-1.5 text-right">{p.commissioningYear ?? "—"}</td>
                  <td className="px-3 py-1.5 text-xs text-ink-3">{p.dataStatus}</td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={8} className="px-3 py-8 text-center text-ink-3">No projects match these filters.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
