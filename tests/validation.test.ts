import { describe, expect, it } from "vitest";
import { validateParsed, stateKey, type RawRow } from "@/lib/validation";

const known = [
  { name: "Lagos", code: "NG-24", lat: 6.5244, lng: 3.3792 },
  { name: "Kano", code: "NG-19", lat: 12.0022, lng: 8.5919 },
  { name: "FCT", code: "NG-37", lat: 9.0765, lng: 7.3986 },
];

const row = (over: RawRow = {}): RawRow => ({
  state: "Lagos",
  state_code: "NG-24",
  latitude: 6.5244,
  longitude: 3.3792,
  electricity_access_pct_synthetic: 84,
  mini_grid_sites_synthetic: 26,
  reporting_year: 2025,
  data_status: "SYNTHETIC — for software testing only",
  ...over,
});
const messages = (r: ReturnType<typeof validateParsed>, sev: "error" | "warning") =>
  r.issues.filter((i) => i.severity === sev).map((i) => i.message);

describe("state validation", () => {
  it("accepts a clean row and strips the _synthetic suffix", () => {
    const r = validateParsed({ stateRows: [row()] }, { knownStates: known });
    expect(r.ok).toBe(true);
    expect(r.states[0].values).toEqual({ electricity_access_pct: 84, mini_grid_sites: 26 });
  });

  it("rejects percentages outside 0–100", () => {
    for (const bad of [101, -1, 140]) {
      const r = validateParsed({ stateRows: [row({ electricity_access_pct_synthetic: bad })] }, { knownStates: known });
      expect(r.ok).toBe(false);
      expect(messages(r, "error")[0]).toMatch(/between 0 and 100/);
    }
  });

  it("accepts the 0 and 100 boundaries", () => {
    for (const v of [0, 100]) {
      expect(validateParsed({ stateRows: [row({ electricity_access_pct_synthetic: v })] }, { knownStates: known }).ok).toBe(true);
    }
  });

  it("rejects negative and fractional counts", () => {
    expect(validateParsed({ stateRows: [row({ mini_grid_sites_synthetic: -4 })] }, { knownStates: known }).ok).toBe(false);
    expect(validateParsed({ stateRows: [row({ mini_grid_sites_synthetic: 2.5 })] }, { knownStates: known }).ok).toBe(false);
  });

  it("rejects non-numeric values and booleans", () => {
    expect(validateParsed({ stateRows: [row({ electricity_access_pct_synthetic: "high" })] }, { knownStates: known }).ok).toBe(false);
    expect(validateParsed({ stateRows: [row({ electricity_access_pct_synthetic: true })] }, { knownStates: known }).ok).toBe(false);
  });

  it("accepts numeric strings with commas or a percent sign", () => {
    const r = validateParsed({ stateRows: [row({ electricity_access_pct_synthetic: "84%", mini_grid_sites_synthetic: "1,200" })] }, { knownStates: known });
    expect(r.ok).toBe(true);
    expect(r.states[0].values.mini_grid_sites).toBe(1200);
  });

  it("rejects out-of-range coordinates", () => {
    expect(validateParsed({ stateRows: [row({ latitude: 123.4 })] }, { knownStates: known }).ok).toBe(false);
    expect(validateParsed({ stateRows: [row({ longitude: -200 })] }, { knownStates: known }).ok).toBe(false);
  });

  it("only warns when coordinates are valid but outside Nigeria", () => {
    const r = validateParsed({ stateRows: [row({ latitude: 51.5, longitude: -0.12 })] }, { knownStates: [] });
    expect(r.ok).toBe(true);
    expect(messages(r, "warning").join(" ")).toMatch(/outside Nigeria/);
  });

  it("warns when a state's coordinates drift far from the stored point", () => {
    const r = validateParsed({ stateRows: [row({ latitude: 9.0, longitude: 8.0 })] }, { knownStates: known });
    expect(r.ok).toBe(true);
    expect(messages(r, "warning").join(" ")).toMatch(/stored reference point/);
  });

  it("requires data_status on every row (provenance must survive)", () => {
    const r = validateParsed({ stateRows: [row({ data_status: "  " })] }, { knownStates: known });
    expect(r.ok).toBe(false);
    expect(messages(r, "error")[0]).toMatch(/provenance/);
  });

  it("rejects unknown states and name/code mismatches", () => {
    expect(messages(validateParsed({ stateRows: [row({ state: "Atlantis", state_code: "NG-99" })] }, { knownStates: known }), "error")[0]).toMatch(/Unknown state/);
    expect(messages(validateParsed({ stateRows: [row({ state: "Atlantis" })] }, { knownStates: known }), "error")[0]).toMatch(/does not match "Lagos"/);
    expect(messages(validateParsed({ stateRows: [row({ state_code: "NG-01" })] }, { knownStates: known }), "error")[0]).toMatch(/does not match the stored code/);
  });

  it("matches state names loosely and understands FCT aliases", () => {
    expect(stateKey("Federal Capital Territory")).toBe("fct");
    expect(stateKey(" lagos ")).toBe("lagos");
    const r = validateParsed({ stateRows: [row({ state: "Federal Capital Territory", state_code: "NG-37" })] }, { knownStates: known });
    expect(r.ok).toBe(true);
    expect(r.states[0].name).toBe("FCT");
  });

  it("rejects duplicate state/year rows but allows the same state in two years", () => {
    expect(validateParsed({ stateRows: [row(), row()] }, { knownStates: known }).ok).toBe(false);
    expect(validateParsed({ stateRows: [row(), row({ reporting_year: 2026 })] }, { knownStates: known }).ok).toBe(true);
  });

  it("requires state_code on a first load and creates states from the file", () => {
    const { state_code: _omit, ...noCode } = row();
    void _omit;
    expect(validateParsed({ stateRows: [noCode] }, { knownStates: [] }).ok).toBe(false);
    expect(validateParsed({ stateRows: [row()] }, { knownStates: [] }).ok).toBe(true);
  });

  it("rejects one state_code shared by two states on a first load", () => {
    const r = validateParsed({ stateRows: [row(), row({ state: "Kano" })] }, { knownStates: [] });
    expect(r.ok).toBe(false);
  });

  it("reports missing required columns and unrecognised indicator sets", () => {
    const { data_status: _d, ...noStatus } = row();
    void _d;
    expect(validateParsed({ stateRows: [noStatus] }, { knownStates: known }).ok).toBe(false);
    const onlyMeta: RawRow = { state: "Lagos", latitude: 6.5, longitude: 3.4, reporting_year: 2025, data_status: "x" };
    expect(messages(validateParsed({ stateRows: [onlyMeta] }, { knownStates: known }), "error")[0]).toMatch(/No recognised indicator/);
  });

  it("warns (not errors) on blank indicator cells and unknown columns", () => {
    const r = validateParsed({ stateRows: [row({ mini_grid_sites_synthetic: "", mystery_col: 1 })] }, { knownStates: known });
    expect(r.ok).toBe(true);
    expect(messages(r, "warning").length).toBe(2);
  });

  it("enforces the year range", () => {
    expect(validateParsed({ stateRows: [row({ reporting_year: 1850 })] }, { knownStates: known }).ok).toBe(false);
    expect(validateParsed({ stateRows: [row({ reporting_year: 2025.5 })] }, { knownStates: known }).ok).toBe(false);
  });

  it("fails cleanly on empty input", () => {
    expect(validateParsed({}).ok).toBe(false);
    expect(validateParsed({ stateRows: [] }, { knownStates: known }).ok).toBe(false);
  });
});

const prow = (over: RawRow = {}): RawRow => ({
  project_id: "NEIP-DEMO-001",
  project_name: "Demonstration Energy Project 001",
  state: "Lagos",
  project_type: "Solar mini-grid",
  status: "Operational",
  capacity_kw: 62,
  beneficiaries_estimate: 581,
  latitude: 6.5,
  longitude: 3.4,
  commissioning_year: 2022,
  data_status: "SYNTHETIC — fictional demonstration record",
  ...over,
});

describe("project validation", () => {
  it("accepts a clean project", () => {
    const r = validateParsed({ projectRows: [prow()] }, { knownStates: known });
    expect(r.ok).toBe(true);
    expect(r.projects[0].stateName).toBe("Lagos");
  });
  it("rejects duplicates, unknown states, negatives and bad coordinates", () => {
    expect(validateParsed({ projectRows: [prow(), prow()] }, { knownStates: known }).ok).toBe(false);
    expect(validateParsed({ projectRows: [prow({ state: "Nowhere" })] }, { knownStates: known }).ok).toBe(false);
    expect(validateParsed({ projectRows: [prow({ capacity_kw: -1 })] }, { knownStates: known }).ok).toBe(false);
    expect(validateParsed({ projectRows: [prow({ beneficiaries_estimate: 1.5 })] }, { knownStates: known }).ok).toBe(false);
    expect(validateParsed({ projectRows: [prow({ latitude: 95 })] }, { knownStates: known }).ok).toBe(false);
  });
  it("warns on unrecognised status/type but accepts them", () => {
    const r = validateParsed({ projectRows: [prow({ status: "Stalled", project_type: "Wind" })] }, { knownStates: known });
    expect(r.ok).toBe(true);
    expect(r.summary.warnings).toBe(2);
  });
  it("accepts projects that reference states defined in the same first-load file", () => {
    const r = validateParsed({ stateRows: [row()], projectRows: [prow()] }, { knownStates: [] });
    expect(r.ok).toBe(true);
  });
});
