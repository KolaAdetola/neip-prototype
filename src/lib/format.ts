export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function signed(n: number, decimals = 0): string {
  const f = Math.abs(n).toLocaleString("en-GB", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${n > 0 ? "+" : n < 0 ? "−" : "±"}${f}`;
}

export const SEQ = ["#74ba8c", "#4fa271", "#2d8659", "#176848", "#0a4a33"] as const;
export const NO_DATA = "#d4d1c4";
