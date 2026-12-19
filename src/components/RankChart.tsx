"use client";

import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { StateRow } from "@/lib/stats";
import { classIndex, rankOf } from "@/lib/stats";
import type { IndicatorDef } from "@/lib/indicators";
import { formatValue, formatWithUnit } from "@/lib/indicators";
import { SEQ } from "@/lib/format";
import { ordinal } from "@/lib/format";

interface Props {
  states: StateRow[];
  indicator: IndicatorDef;
  breaks: number[];
  selected: string | null;
  onSelect: (code: string) => void;
  mean: number | null;
}

interface Datum {
  code: string;
  name: string;
  value: number;
}

export default function RankChart({ states, indicator, breaks, selected, onSelect, mean }: Props) {
  const data: Datum[] = states
    .filter((s) => typeof s.values[indicator.code] === "number")
    .map((s) => ({ code: s.code, name: s.name, value: s.values[indicator.code] }))
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));

  const height = data.length * 19 + 52;
  const pct = indicator.kind === "percent";

  const Tick = (p: { x?: number | string; y?: number | string; payload?: { value: string } }) => {
    const d = data.find((x) => x.name === p.payload?.value);
    const isSel = d?.code === selected;
    return (
      <text
        x={Number(p.x) - 4}
        y={Number(p.y)}
        dy={4}
        textAnchor="end"
        fontSize={11}
        fontWeight={isSel ? 700 : 400}
        fill={isSel ? "#16231b" : "#445349"}
        style={{ cursor: "pointer" }}
        onClick={() => d && onSelect(d.code)}
      >
        {p.payload?.value}
      </text>
    );
  };

  const renderLabel = (props: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; index?: number }) => {
    const i = props.index ?? -1;
    const d = data[i];
    if (!d || d.code !== selected) return null;
    return (
      <text x={Number(props.x) + Number(props.width) + 6} y={Number(props.y) + Number(props.height) / 2} dy={4} fontSize={12} fontWeight={700} fill="#16231b">
        {formatValue(d.value, indicator)}
      </text>
    );
  };

  return (
    <div role="img" aria-label={`Bar chart ranking all states by ${indicator.label}. The data table below lists every value.`} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 20, right: 40, bottom: 4, left: 0 }} barCategoryGap={3}>
          <CartesianGrid horizontal={false} stroke="#e2dfd2" strokeWidth={1} />
          <XAxis
            type="number"
            domain={pct ? [0, 100] : [0, "auto"]}
            tickCount={5}
            tick={{ fontSize: 11, fill: "#5c6b61" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => (pct ? `${v}%` : String(v))}
          />
          <YAxis type="category" dataKey="name" width={96} interval={0} axisLine={false} tickLine={false} tick={<Tick />} />
          <Tooltip
            cursor={{ fill: "rgba(22,35,27,0.05)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as Datum;
              const r = rankOf(states, indicator.code, d.code);
              return (
                <div className="rounded-lg border border-line-strong bg-card px-3 py-2 text-xs shadow-lg">
                  <p className="font-semibold text-ink">{d.name}</p>
                  <p className="num text-ink-2">
                    {indicator.label}: <strong className="text-ink">{formatWithUnit(d.value, indicator)}</strong>
                  </p>
                  {r && <p className="text-ink-3">{ordinal(r.rank)} of {r.of} · demo data</p>}
                </div>
              );
            }}
          />
          {mean !== null && (
            <ReferenceLine
              x={mean}
              stroke="#5c6b61"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{ value: `Mean ${formatValue(mean, { ...indicator, decimals: indicator.decimals })}`, position: "top", fontSize: 11, fill: "#445349" }}
            />
          )}
          <Bar
            dataKey="value"
            barSize={12}
            radius={[0, 4, 4, 0]}
            isAnimationActive={false}
            cursor="pointer"
            onClick={(d: unknown) => {
              const code = (d as { code?: string; payload?: { code?: string } })?.code ?? (d as { payload?: { code?: string } })?.payload?.code;
              if (code) onSelect(code);
            }}
          >
            {data.map((d) => (
              <Cell key={d.code} fill={SEQ[classIndex(d.value, breaks)]} fillOpacity={selected && selected !== d.code ? 0.5 : 1} />
            ))}
            <LabelList dataKey="value" content={renderLabel as never} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
