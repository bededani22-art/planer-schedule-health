/** Compare two schedule updates: the evidence a windows / time-impact analysis starts from. */
import { criticalPath } from "./dcma";
import { dayOnly, fmtDate, fmtDays, signed } from "./format";
import {
  constraintText,
  finishActivity,
  finishOf,
  isActive,
  isComplete,
  isMilestone,
  origDurDays,
  projectFinish,
  relKey,
  relLabel,
  statusText,
  tfDays,
  type Schedule,
} from "./schedule";

export interface Section {
  title: string;
  intro: string;
  columns: string[];
  rows: string[][];
  /** highlight as a red flag when it has rows */
  flag?: boolean;
}

export interface Comparison {
  previous: Schedule;
  current: Schedule;
  summary: [string, string, string][];
  finishMovementDays: number | null;
  sections: Section[];
}

const move = (a: number | null, b: number | null) => (a == null || b == null ? "—" : signed(dayOnly(b) - dayOnly(a)));

export function compare(prev: Schedule, curr: Schedule): Comparison {
  const P = prev.activities;
  const C = curr.activities;
  const both = [...C.keys()].filter((c) => P.has(c));
  const pf = projectFinish(prev);
  const cf = projectFinish(curr);
  const pfa = finishActivity(prev);
  const cfa = finishActivity(curr);
  const count = (s: Schedule, fn: (a: never) => boolean) => [...s.activities.values()].filter(fn as never).length;

  const summary: [string, string, string][] = [
    ["Data date", fmtDate(prev.dataDate), fmtDate(curr.dataDate)],
    ["Forecast finish", fmtDate(pf), fmtDate(cf)],
    ["Float at finish (days)", fmtDays(pfa ? tfDays(pfa) : null), fmtDays(cfa ? tfDays(cfa) : null)],
    ["Activities", String(P.size), String(C.size)],
    ["Relationships", String(prev.relationships.length), String(curr.relationships.length)],
    ["Completed", String(count(prev, isComplete)), String(count(curr, isComplete))],
    ["In progress", String(count(prev, isActive)), String(count(curr, isActive))],
  ];
  const sections: Section[] = [];

  // Milestones
  const ms: Section = { title: "Milestone movement", intro: "Finish dates of every milestone. Movement is in calendar days.",
    columns: ["Activity", "Name", "Previous", "Current", "Movement (d)"], rows: [] };
  for (const code of [...new Set([...P.keys(), ...C.keys()])].sort()) {
    const a = C.get(code) ?? P.get(code)!;
    if (!isMilestone(a)) continue;
    const pa = P.get(code);
    const ca = C.get(code);
    const x = pa ? finishOf(pa) : null;
    const y = ca ? finishOf(ca) : null;
    ms.rows.push([code, a.name, fmtDate(x), fmtDate(y), move(x, y)]);
  }
  sections.push(ms);

  sections.push({ title: "Activities added", intro: "", columns: ["Activity", "Name", "WBS", "Original duration (d)"],
    rows: [...C.values()].filter((a) => !P.has(a.code)).map((a) => [a.code, a.name, a.wbs, fmtDays(origDurDays(a))]) });
  sections.push({ title: "Activities deleted", intro: "", columns: ["Activity", "Name", "Status in previous"], flag: true,
    rows: [...P.values()].filter((a) => !C.has(a.code)).map((a) => [a.code, a.name, statusText(a)]) });

  sections.push({ title: "Original duration changes", intro: "", columns: ["Activity", "Name", "Previous (d)", "Current (d)", "Change"],
    rows: both.filter((c) => Math.abs(P.get(c)!.origDurHr - C.get(c)!.origDurHr) > 0.01).map((c) => {
      const a = P.get(c)!;
      const b = C.get(c)!;
      const d = origDurDays(b) - origDurDays(a);
      return [c, b.name, fmtDays(origDurDays(a)), fmtDays(origDurDays(b)), (d > 0 ? "+" : "") + fmtDays(d)];
    }) });

  const pr = new Map(prev.relationships.map((r) => [relKey(r), r]));
  const cr = new Map(curr.relationships.map((r) => [relKey(r), r]));
  const logic: Section = { title: "Logic changes", intro: "Relationships added, deleted or edited (type or lag).",
    columns: ["Predecessor", "Successor", "Change", "Previous", "Current"], rows: [] };
  for (const [k, r] of cr) {
    const o = pr.get(k);
    if (!o) logic.rows.push([r.pred.code, r.succ.code, "Added", "—", relLabel(r)]);
    else if (o.type !== r.type || Math.abs(o.lagHr - r.lagHr) > 0.01) logic.rows.push([r.pred.code, r.succ.code, "Edited", relLabel(o), relLabel(r)]);
  }
  for (const [k, r] of pr) if (!cr.has(k)) logic.rows.push([r.pred.code, r.succ.code, "Deleted", relLabel(r), "—"]);
  sections.push(logic);

  sections.push({ title: "Constraint changes", intro: "", columns: ["Activity", "Name", "Previous", "Current"],
    rows: both.filter((c) => constraintText(P.get(c)!) !== constraintText(C.get(c)!))
      .map((c) => [c, C.get(c)!.name, constraintText(P.get(c)!), constraintText(C.get(c)!)]) });
  sections.push({ title: "Calendar changes", intro: "", columns: ["Activity", "Name", "Previous", "Current"],
    rows: both.filter((c) => P.get(c)!.calendar !== C.get(c)!.calendar).map((c) => [c, C.get(c)!.name, P.get(c)!.calendar, C.get(c)!.calendar]) });

  const retro: Section = { title: "Actual dates changed after they were recorded",
    intro: "Actuals should not change once reported. Each change here needs an explanation, because the other party will look for these first.",
    columns: ["Activity", "Name", "Field", "Previous", "Current"], rows: [], flag: true };
  for (const c of both) {
    const a = P.get(c)!;
    const b = C.get(c)!;
    for (const [label, x, y] of [["Actual start", a.actualStart, b.actualStart], ["Actual finish", a.actualFinish, b.actualFinish]] as const) {
      if (x != null && x !== y) retro.rows.push([c, b.name, label, fmtDate(x), y != null ? fmtDate(y) : "removed"]);
    }
  }
  sections.push(retro);

  const prog: Section = { title: "Progress this period", intro: "", columns: ["Activity", "Name", "Event", "Date"], rows: [] };
  for (const c of both) {
    const a = P.get(c)!;
    const b = C.get(c)!;
    if (a.actualStart == null && b.actualStart != null) prog.rows.push([c, b.name, "Started", fmtDate(b.actualStart)]);
    if (a.actualFinish == null && b.actualFinish != null) prog.rows.push([c, b.name, "Finished", fmtDate(b.actualFinish)]);
  }
  for (const b of C.values()) if (!P.has(b.code) && b.actualStart != null) prog.rows.push([b.code, b.name, "Added and started", fmtDate(b.actualStart)]);
  sections.push(prog);

  const eroded = both
    .map((c) => ({ c, a: P.get(c)!, b: C.get(c)! }))
    .filter(({ a, b }) => tfDays(a) != null && tfDays(b) != null && tfDays(b)! - tfDays(a)! < -0.05)
    .sort((x, y) => tfDays(x.b)! - tfDays(x.a)! - (tfDays(y.b)! - tfDays(y.a)!))
    .slice(0, 30);
  sections.push({ title: "Float erosion (top 30)", intro: "Activities that lost the most total float this period.",
    columns: ["Activity", "Name", "Previous TF (d)", "Current TF (d)", "Change (d)"],
    rows: eroded.map(({ c, a, b }) => [c, b.name, fmtDays(tfDays(a)), fmtDays(tfDays(b)), fmtDays(tfDays(b)! - tfDays(a)!)]) });

  const pc = new Set(criticalPath(prev).chain.map((a) => a.code));
  const cc = new Set(criticalPath(curr).chain.map((a) => a.code));
  sections.push({ title: "Critical path changes", intro: "Activities that joined or left the critical path.", columns: ["Activity", "Name", "Change"],
    rows: [
      ...[...cc].filter((c) => !pc.has(c) && C.has(c)).sort().map((c) => [c, C.get(c)!.name, "Joined critical path"]),
      ...[...pc].filter((c) => !cc.has(c)).sort().map((c) => [c, (C.get(c) ?? P.get(c))!.name, "Left critical path"]),
    ] });

  sections.push({ title: "Activity name changes", intro: "", columns: ["Activity", "Previous", "Current"],
    rows: both.filter((c) => P.get(c)!.name !== C.get(c)!.name).map((c) => [c, P.get(c)!.name, C.get(c)!.name]) });

  return {
    previous: prev,
    current: curr,
    summary,
    finishMovementDays: pf != null && cf != null ? dayOnly(cf) - dayOnly(pf) : null,
    sections,
  };
}
