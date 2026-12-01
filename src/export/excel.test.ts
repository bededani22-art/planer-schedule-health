import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { analyse } from "../analysis";
import { decodeXer, loadSchedule, parseXer } from "../engine";
import { buildWorkbook } from "./excel";

const load = (name: string) =>
  loadSchedule(parseXer(decodeXer(readFileSync(resolve(__dirname, "../../public/samples", name)))), name);

describe("Excel export", () => {
  it("builds every sheet with the findings", () => {
    const a = analyse(load("update_02.xer"), load("update_01.xer"), load("baseline.xer"));
    const wb = buildWorkbook(XLSX, a);
    expect(wb.SheetNames).toEqual(["Summary", "Findings", "Critical path", "Changes", "Activities"]);
    const findings = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.Findings, { header: 1 });
    const total = [...a.dcma, ...a.extra].reduce((n, c) => n + c.findings.length, 0);
    expect(findings.length).toBe(total + 1);
    const acts = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets.Activities);
    expect(acts).toHaveLength(28);
    // round-trips through a real .xlsx file
    const bytes = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    expect(XLSX.read(bytes).SheetNames).toHaveLength(5);
  });
});
