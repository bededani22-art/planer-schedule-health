import type { Analysis } from "../analysis";
import {
  constraintText,
  finishOf,
  fmtDate,
  fmtDays,
  origDurDays,
  projectFinish,
  remDurDays,
  startOf,
  statusText,
  tfDays,
} from "../engine";

type Cell = string | number | null;

type SheetJS = typeof import("xlsx");

/** Build the Excel workbook: Summary, Findings, Critical path, Changes, Activities. */
export function buildWorkbook(XLSX: SheetJS, a: Analysis) {
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: Cell[][], widths: number[]) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws["!cols"] = widths.map((wch) => ({ wch }));
    if (rows.length > 1) ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length - 1, c: widths.length - 1 } }) };
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  const s = a.current;
  const verdict = (p: boolean | null) => (p === null ? "N/A" : p ? "PASS" : "FAIL");

  add("Summary", [
    ["Schedule Health Check", "", "", ""],
    ["Project", `${s.name} [${s.shortName}]`, "", ""],
    ["Current file", s.source, "", ""],
    ["Previous file", a.previous?.source ?? "—", "", ""],
    ["Baseline file", a.baseline?.source ?? "— (planned dates in current file)", "", ""],
    ["Data date", fmtDate(s.dataDate), "", ""],
    ["Forecast finish", fmtDate(projectFinish(s)), "", ""],
    ["Finish movement (cal. days)", a.comparison?.finishMovementDays ?? "—", "", ""],
    [],
    ["Check", "Title", "Result", "Target", "Verdict", "Findings", "Note"],
    ...[...a.dcma, ...a.extra].map((c) => [c.number, c.title, c.result, c.threshold, verdict(c.passed), c.findings.length, c.note ?? ""]),
  ], [26, 40, 34, 12, 9, 9, 80]);

  add("Findings", [
    ["Check", "Title", "Activity", "Name", "Detail"],
    ...[...a.dcma, ...a.extra].flatMap((c) => c.findings.map((f) => [c.number, c.title, f.code, f.name, f.detail])),
  ], [7, 26, 22, 50, 60]);

  add("Critical path", [
    ["Activity", "Name", "Status", "Start", "Finish", "Rem. dur (d)", "TF (d)"],
    ...a.cp.chain.map((x) => [x.code, x.name, statusText(x), fmtDate(startOf(x)), fmtDate(finishOf(x)), remDurDays(x), tfDays(x)]),
  ], [18, 50, 12, 13, 13, 12, 9]);

  if (a.comparison) {
    add("Changes", [
      ["Section", "Col 1", "Col 2", "Col 3", "Col 4", "Col 5"],
      ...a.comparison.summary.map((r) => ["Summary", ...r]),
      ...a.comparison.sections.flatMap((sec) => [
        [sec.title, ...sec.columns] as Cell[],
        ...sec.rows.map((r) => [sec.title, ...r] as Cell[]),
      ]),
    ], [34, 18, 40, 18, 18, 14]);
  }

  add("Activities", [
    ["Activity", "Name", "WBS", "Status", "Start", "Finish", "Orig. dur (d)", "Rem. dur (d)", "TF (d)", "Calendar", "Constraints", "Predecessors", "Successors"],
    ...[...s.activities.values()].map((x) => [
      x.code, x.name, x.wbs, statusText(x), fmtDate(startOf(x)), fmtDate(finishOf(x)),
      Number(fmtDays(origDurDays(x))), Number(fmtDays(remDurDays(x))), tfDays(x) == null ? null : Number(fmtDays(tfDays(x))),
      x.calendar, constraintText(x), x.preds.length, x.succs.length,
    ]),
  ], [18, 50, 36, 12, 13, 13, 10, 10, 8, 26, 30, 7, 7]);

  return wb;
}

/** Download the workbook. SheetJS is loaded only when the user exports. */
export async function exportExcel(a: Analysis) {
  const XLSX = await import("xlsx");
  const stem = a.current.source.replace(/\.xer$/i, "");
  XLSX.writeFile(buildWorkbook(XLSX, a), `${stem} - Schedule Health Check.xlsx`);
}
