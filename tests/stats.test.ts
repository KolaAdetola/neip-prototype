import { describe, expect, it } from "vitest";
import { classBreaks, classIndex, rankOf, summarize, type StateRow } from "@/lib/stats";
import { toCsv } from "@/lib/csv";
import { haversineKm } from "@/lib/geo";
import { ordinal, signed } from "@/lib/format";

const mk = (code: string, a: number, pop?: number): StateRow => ({
  id: 1, code, name: code, lat: 0, lng: 0, dataStatus: null,
  values: { electricity_access_pct: a, ...(pop !== undefined ? { population_millions: pop } : {}) },
});

describe("summarize", () => {
  const rows = [mk("A", 20, 1), mk("B", 80, 3), mk("C", 50, 1)];
  it("computes mean, median, extremes", () => {
    const s = summarize(rows, "electricity_access_pct");
    expect(s.mean).toBe(50);
    expect(s.median).toBe(50);
    expect(s.max?.code).toBe("B");
    expect(s.min?.code).toBe("A");
  });
  it("weights by population when every state has one", () => {
    expect(summarize(rows, "electricity_access_pct").weightedMean).toBeCloseTo((20 * 1 + 80 * 3 + 50 * 1) / 5, 6);
  });
  it("does not weight when population is incomplete", () => {
    expect(summarize([mk("A", 20, 1), mk("B", 80)], "electricity_access_pct").weightedMean).toBeNull();
  });
  it("handles an empty or missing indicator", () => {
    expect(summarize([], "x").mean).toBeNull();
    expect(summarize(rows, "nope").count).toBe(0);
  });
  it("median of an even-sized set is the midpoint", () => {
    expect(summarize([mk("A", 10), mk("B", 20), mk("C", 30), mk("D", 40)], "electricity_access_pct").median).toBe(25);
  });
});

describe("rankOf", () => {
  it("ranks highest first and lets ties share a rank", () => {
    const rows = [mk("A", 90), mk("B", 80), mk("C", 80), mk("D", 10)];
    expect(rankOf(rows, "electricity_access_pct", "A")).toEqual({ rank: 1, of: 4 });
    expect(rankOf(rows, "electricity_access_pct", "B")?.rank).toBe(2);
    expect(rankOf(rows, "electricity_access_pct", "C")?.rank).toBe(2);
    expect(rankOf(rows, "electricity_access_pct", "D")?.rank).toBe(4);
    expect(rankOf(rows, "electricity_access_pct", "ZZ")).toBeNull();
  });
});

describe("classBreaks", () => {
  it("makes five clean percentage classes that contain every value", () => {
    const vals = [29, 85, 50, 61];
    const b = classBreaks(vals, 5, "percent");
    expect(b).toHaveLength(6);
    expect(b[0]).toBeLessThanOrEqual(29);
    expect(b[5]).toBeGreaterThanOrEqual(85);
    expect(b.every((x) => Number.isInteger(x) && x % 5 === 0)).toBe(true);
    expect(b[5]).toBeLessThanOrEqual(100);
  });
  it("is monotonic and handles identical values", () => {
    const b = classBreaks([7, 7, 7], 5, "other");
    expect(b[5]).toBeGreaterThan(b[0]);
    for (let i = 1; i < b.length; i++) expect(b[i]).toBeGreaterThan(b[i - 1]);
  });
  it("classIndex puts boundary values in the upper class and clamps the maximum", () => {
    const b = [0, 20, 40, 60, 80, 100];
    expect(classIndex(0, b)).toBe(0);
    expect(classIndex(19.9, b)).toBe(0);
    expect(classIndex(20, b)).toBe(1);
    expect(classIndex(100, b)).toBe(4);
    expect(classIndex(150, b)).toBe(4);
  });
});

describe("helpers", () => {
  it("neutralises spreadsheet formula injection in CSV but keeps numbers", () => {
    const csv = toCsv(["a", "b"], [["=HYPERLINK(\"http://x\")", -5], ["+1+1", "-3.5"], ["ok, with comma", 'say "hi"']]);
    expect(csv).toContain("\"'=HYPERLINK(\"\"http://x\"\")\"");
    expect(csv).toContain("'+1+1");
    expect(csv).toContain(",-5");
    expect(csv).toContain(",-3.5");
    expect(csv).toContain('"ok, with comma","say ""hi"""');
  });
  it("haversine matches a known distance (Lagos to Abuja is roughly 535 km)", () => {
    const km = haversineKm(6.5244, 3.3792, 9.0765, 7.3986);
    expect(km).toBeGreaterThan(520);
    expect(km).toBeLessThan(550);
    expect(haversineKm(1, 1, 1, 1)).toBe(0);
  });
  it("formats ordinals and signed deltas", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 37].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "37th"]);
    expect(signed(5)).toBe("+5");
    expect(signed(-5)).toBe("−5");
    expect(signed(0)).toBe("±0");
  });
});
