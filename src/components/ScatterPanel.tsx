"use client";

import { useState } from "react";
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import type { StateRow } from "@/lib/stats";
import type { IndicatorDef } from "@/lib/indicators";
import { formatWithUnit } from "@/lib/indicators";

interface Props {
  states: StateRow[];
  indicators: IndicatorDef[];
  selected: string | null;
  onSelect: (code: string) => void;
}

interface Pt {
  code: string;
  name: string;
  x: number;
  y: number;
}

export default function ScatterPanel({ states, indicators, selected, onSelect }: Props) {
  const [xCode, setX] = useState("grid_supply_reliability_pct");
  const [yCode, setY] = useState("electricity_access_pct");
  const xi = indicators.find((i) => i.code === xCode) ?? indicators[0];
  const yi = indicators.find((i) => i.code === yCode) ?? indicators[0];

  const data: Pt[] = states
    .filter((s) => typeof s.values[xi.code] === "number" && typeof s.values[yi.code] === "number")
    .map((s) => ({ code: s.code, name: s.name, x: s.values[xi.code], y: s.values[yi.code] }));

  const dom = (i: IndicatorDef): [number, number | "auto"] => (i.kind === "percent" ? [0, 100] : [0, "auto"]);

  const Dot = (p: { cx?: number; cy?: number; payload?: Pt }) => {
    const isSel = p.payload?.code === selected;
    return (
      <circle
        cx={p.cx}
        cy={p.cy}
        r={isSel ? 7 : 5}
        fill={isSel ? "#16231b" : "#1f7a52"}
        fillOpacity={isSel ? 1 : selected ? 0.4 : 0.6}
        stroke="#ffffff"
        strokeWidth={2}
        style={{ cursor: "pointer" }}
        onClick={() => p.payload && onSelect(p.payload.code)}
      />
    );
  };

  const Select = ({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) => (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-ink-3">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-md border border-line-strong bg-card px-2 py-1.5 text-sm">
        {indicators.map((i) => (
          <option key={i.code} value={i.code}>
            {i.label}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Select label="Horizontal" value={xCode} onChange={setX} />
        <Select label="Vertical" value={yCode} onChange={setY} />
      </div>
      <p aria-hidden className="mt-3 text-xs font-medium text-ink-2">↑ {yi.label} ({yi.unit})</p>
      <div role="img" aria-label={`Scatter plot of ${yi.label} against ${xi.label} for ${data.length} states`} className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 8, right: 16, bottom: 28, left: 8 }}>
            <CartesianGrid stroke="#e2dfd2" strokeWidth={1} />
            <XAxis type="number" dataKey="x" name={xi.label} domain={dom(xi)} tick={{ fontSize: 11, fill: "#5c6b61" }} axisLine={{ stroke: "#c9c5b3" }} tickLine={false} label={{ value: `${xi.label} (${xi.unit})`, position: "insideBottom", offset: -16, fontSize: 12, fill: "#445349" }} />
            <YAxis type="number" dataKey="y" name={yi.label} domain={dom(yi)} tick={{ fontSize: 11, fill: "#5c6b61" }} axisLine={false} tickLine={false} width={44} />
            <Tooltip
              cursor={{ strokeDasharray: "4 4", stroke: "#8a9890" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as Pt;
                return (
                  <div className="rounded-lg border border-line-strong bg-card px-3 py-2 text-xs shadow-lg">
                    <p className="font-semibold">{d.name}</p>
                    <p className="num text-ink-2">{xi.label}: {formatWithUnit(d.x, xi)}</p>
                    <p className="num text-ink-2">{yi.label}: {formatWithUnit(d.y, yi)}</p>
                    <p className="text-ink-3">demo data</p>
                  </div>
                );
              }}
            />
            <Scatter data={data} shape={<Dot />} isAnimationActive={false} />
          </ScatterChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-1 text-xs text-ink-3">
        Each dot is one state; darker dots are states with identical values. These values are synthetic, so any pattern here is illustrative, not a finding.
      </p>
    </div>
  );
}
