/** Project status styling. Colour = categorical slot (validated); shape = second channel so identity never depends on colour alone. */
export type Shape = "circle" | "triangle" | "square" | "diamond";

export const STATUS_STYLE: Record<string, { color: string; shape: Shape }> = {
  Operational: { color: "#257de0", shape: "circle" },
  "Under construction": { color: "#f47230", shape: "triangle" },
  Planned: { color: "#00b894", shape: "square" },
  "Needs verification": { color: "#f2a600", shape: "diamond" },
};
export const FALLBACK_STYLE = { color: "#6b7a70", shape: "circle" as Shape };

export function styleFor(status: string) {
  return STATUS_STYLE[status] ?? FALLBACK_STYLE;
}

export function shapeMarkup(shape: Shape, color: string, size = 16): string {
  const common = `fill="${color}" stroke="#ffffff" stroke-width="1.6" stroke-linejoin="round"`;
  const body =
    shape === "circle"
      ? `<circle cx="8" cy="8" r="6" ${common}/>`
      : shape === "triangle"
        ? `<path d="M8 2 L14.5 13.5 H1.5 Z" ${common}/>`
        : shape === "square"
          ? `<rect x="2.5" y="2.5" width="11" height="11" rx="1.5" ${common}/>`
          : `<path d="M8 1.5 L14.5 8 L8 14.5 L1.5 8 Z" ${common}/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 16 16" class="neip-pin">${body}</svg>`;
}
