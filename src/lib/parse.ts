/**
 * Turns an uploaded .xlsx or .csv file into raw row objects.
 * No validation happens here beyond "can we read it, and is it a sane size".
 */
import ExcelJS from "exceljs";
import Papa from "papaparse";
import { createHash } from "node:crypto";
import { MAX_ROWS, type ParsedRows, type RawRow } from "./validation";
import { normalizeHeader } from "./indicators";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export interface ParsedUpload extends ParsedRows {
  fileName: string;
  sha256: string;
  format: "xlsx" | "csv";
  sheetsFound: string[];
}

export class UploadParseError extends Error {}

export type UploadHint = "auto" | "states" | "projects";

function cellToValue(v: ExcelJS.CellValue): unknown {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    const o = v as unknown as Record<string, unknown>;
    if ("result" in o) return cellToValue(o.result as ExcelJS.CellValue); // formula
    if ("richText" in o && Array.isArray(o.richText))
      return (o.richText as { text: string }[]).map((t) => t.text).join("");
    if ("text" in o) return String(o.text); // hyperlink
    if ("error" in o) return null;
    return String(v);
  }
  return v;
}

function sheetToRows(ws: ExcelJS.Worksheet): RawRow[] {
  const headerRow = ws.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, col) => {
    const raw = cellToValue(cell.value);
    headers[col] = raw === null ? "" : String(raw).trim();
  });
  const rows: RawRow[] = [];
  const last = Math.min(ws.rowCount, MAX_ROWS + 50);
  for (let r = 2; r <= last; r++) {
    const row = ws.getRow(r);
    const obj: RawRow = {};
    let any = false;
    for (let c = 1; c < headers.length; c++) {
      if (!headers[c]) continue;
      const v = cellToValue(row.getCell(c).value);
      if (v !== null && String(v).trim() !== "") any = true;
      obj[headers[c]] = v;
    }
    if (any) rows.push(obj);
  }
  return rows;
}

function classify(rows: RawRow[]): "states" | "projects" | "unknown" {
  const cols = new Set<string>();
  for (const r of rows.slice(0, 5)) for (const k of Object.keys(r)) cols.add(normalizeHeader(k));
  if (cols.has("project_id")) return "projects";
  if (cols.has("state") && (cols.has("reporting_year") || cols.has("state_code"))) return "states";
  return "unknown";
}

function sniff(buf: Buffer): "xlsx" | "csv" | "unknown" {
  if (buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b) return "xlsx"; // "PK" zip container
  const head = buf.subarray(0, 2000).toString("utf8");
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0008\u000e-\u001f]/.test(head)) return "unknown"; // binary
  return head.includes(",") || head.includes(";") ? "csv" : "unknown";
}

export async function parseUpload(
  buf: Buffer,
  fileName: string,
  hint: UploadHint = "auto",
): Promise<ParsedUpload> {
  if (buf.length === 0) throw new UploadParseError("The file is empty.");
  if (buf.length > MAX_UPLOAD_BYTES) throw new UploadParseError("The file is larger than 5 MB.");

  const lower = fileName.toLowerCase();
  const kind = sniff(buf);
  if (kind === "unknown") throw new UploadParseError("Unsupported file. Upload an .xlsx workbook or a .csv file.");
  if ((kind === "xlsx" && !lower.endsWith(".xlsx")) || (kind === "csv" && !lower.endsWith(".csv"))) {
    throw new UploadParseError("The file content does not match its extension. Use .xlsx or .csv.");
  }
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const safeName = fileName.replace(/[^\w.\- ]+/g, "_").slice(0, 120);

  if (kind === "csv") {
    const text = buf.toString("utf8").replace(/^\uFEFF/, "");
    const res = Papa.parse<RawRow>(text, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => h.trim(),
      dynamicTyping: false,
    });
    if (res.errors.some((e) => e.type === "Delimiter" || e.type === "Quotes")) {
      throw new UploadParseError("The CSV could not be read (check delimiters and quotes).");
    }
    const rows = res.data;
    const detected = hint === "auto" ? classify(rows) : hint;
    if (detected === "unknown") {
      throw new UploadParseError(
        'Could not tell whether this CSV holds state indicators or projects. Include a "project_id" column for projects, or a "state" and "reporting_year" column for state indicators.',
      );
    }
    return {
      fileName: safeName,
      sha256,
      format: "csv",
      sheetsFound: ["csv"],
      ...(detected === "states" ? { stateRows: rows } : { projectRows: rows }),
    };
  }

  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    throw new UploadParseError("The workbook could not be opened. Is it a valid .xlsx file?");
  }
  const out: ParsedUpload = { fileName: safeName, sha256, format: "xlsx", sheetsFound: [] };
  for (const ws of wb.worksheets) {
    out.sheetsFound.push(ws.name);
    if (ws.rowCount < 2) continue;
    const rows = sheetToRows(ws);
    const type = hint !== "auto" ? hint : classify(rows);
    if (type === "states" && !out.stateRows) out.stateRows = rows;
    else if (type === "projects" && !out.projectRows) out.projectRows = rows;
  }
  return out;
}
