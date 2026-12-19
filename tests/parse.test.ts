import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseUpload, UploadParseError } from "@/lib/parse";
import { validateParsed } from "@/lib/validation";

const sponsor = readFileSync(path.join(process.cwd(), "data", "NEIP_developer_test_dataset.xlsx"));

describe("parseUpload", () => {
  it("reads the sponsor workbook: 37 states and 60 projects, and it passes validation", async () => {
    const p = await parseUpload(sponsor, "NEIP_developer_test_dataset.xlsx");
    expect(p.format).toBe("xlsx");
    expect(p.stateRows).toHaveLength(37);
    expect(p.projectRows).toHaveLength(60);
    expect(p.sha256).toMatch(/^[0-9a-f]{64}$/);
    const r = validateParsed(p, { knownStates: [] });
    expect(r.ok).toBe(true);
    expect(r.summary.errors).toBe(0);
    expect(r.summary.indicatorsFound).toHaveLength(7);
    expect(r.states.every((s) => s.dataStatus.startsWith("SYNTHETIC"))).toBe(true);
  });

  it("parses a state CSV (including a UTF-8 BOM) and detects its type", async () => {
    const csv = "\uFEFFstate,state_code,latitude,longitude,reporting_year,data_status,electricity_access_pct\r\nLagos,NG-24,6.5,3.4,2025,Test,84\r\n";
    const p = await parseUpload(Buffer.from(csv), "states.csv");
    expect(p.stateRows).toHaveLength(1);
    expect(p.projectRows).toBeUndefined();
    expect(validateParsed(p, { knownStates: [] }).ok).toBe(true);
  });

  it("detects a project CSV by its project_id column", async () => {
    const csv = "project_id,project_name,state,project_type,status,capacity_kw,beneficiaries_estimate,latitude,longitude,data_status\nP1,Name,Lagos,Solar mini-grid,Planned,10,100,6.5,3.4,Test\n";
    const p = await parseUpload(Buffer.from(csv), "p.csv");
    expect(p.projectRows).toHaveLength(1);
  });

  it("rejects empty, oversized, binary, and mislabelled files", async () => {
    await expect(parseUpload(Buffer.alloc(0), "a.csv")).rejects.toBeInstanceOf(UploadParseError);
    await expect(parseUpload(Buffer.alloc(5 * 1024 * 1024 + 1, 65), "a.csv")).rejects.toThrow(/5 MB/);
    await expect(parseUpload(Buffer.from([0, 1, 2, 3, 4, 5]), "a.csv")).rejects.toThrow(/Unsupported/);
    await expect(parseUpload(sponsor, "renamed.csv")).rejects.toThrow(/does not match its extension/);
    await expect(parseUpload(Buffer.from("PK\u0003\u0004 not really a zip"), "fake.xlsx")).rejects.toThrow(/could not be opened/);
    await expect(parseUpload(Buffer.from("hello,world\n1,2\n"), "x.csv")).rejects.toThrow(/Could not tell/);
  });

  it("sanitises hostile file names", async () => {
    const csv = "state,state_code,latitude,longitude,reporting_year,data_status,electricity_access_pct\nLagos,NG-24,6.5,3.4,2025,T,84\n";
    const p = await parseUpload(Buffer.from(csv), "../../etc/<script>.csv");
    expect(p.fileName).not.toMatch(/[<>/]/);
  });
});
