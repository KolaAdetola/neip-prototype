import type { IndicatorDef } from "@/lib/indicators";
import { NO_DATA, SEQ } from "@/lib/format";

function fmt(n: number, ind: IndicatorDef) {
  return n.toLocaleString("en-GB", { maximumFractionDigits: ind.decimals > 0 ? ind.decimals : 1 });
}

export default function MapLegend({ indicator, breaks }: { indicator: IndicatorDef; breaks: number[] }) {
  if (breaks.length < 2) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-2" role="group" aria-label={`Legend: ${indicator.label}`}>
      <span className="font-medium text-ink">
        {indicator.label} <span className="font-normal text-ink-3">({indicator.unit})</span>
      </span>
      <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {SEQ.map((c, i) => (
          <li key={c} className="flex items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-full ring-2 ring-white" style={{ background: c, boxShadow: "0 0 0 1px #c9c5b3" }} />
            <span className="num">
              {fmt(breaks[i], indicator)}–{fmt(breaks[i + 1], indicator)}
            </span>
          </li>
        ))}
        <li className="flex items-center gap-1.5 whitespace-nowrap">
          <span aria-hidden className="inline-block h-3.5 w-3.5 rounded-full" style={{ background: NO_DATA, boxShadow: "0 0 0 1px #c9c5b3" }} />
          no data
        </li>
      </ul>
    </div>
  );
}
