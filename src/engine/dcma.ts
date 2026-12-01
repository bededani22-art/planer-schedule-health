/** DCMA 14-point assessment, extra forensic checks and critical path trace. */
import { DAY_MS, dayOnly, fmtDate, fmtDays } from "./format";
import {
  constraintText,
  finishActivity,
  finishOf,
  hasHardConstraint,
  isActive,
  isComplete,
  isMilestone,
  isNotStarted,
  isSummary,
  lagDays,
  origDurDays,
  relLabel,
  startOf,
  statusText,
  tfDays,
  type Activity,
  type Relationship,
  type Schedule,
} from "./schedule";

export const HIGH_DAYS = 44; // DCMA threshold for high float and high duration (working days)

export interface Finding {
  code: string;
  name: string;
  detail: string;
}

export interface Check {
  number: string;
  title: string;
  description: string;
  threshold: string;
  result: string;
  /** null = not applicable / informational */
  passed: boolean | null;
  findings: Finding[];
  note?: string;
}

const actF = (a: Activity, detail: string): Finding => ({ code: a.code, name: a.name, detail });
const relF = (r: Relationship, detail: string): Finding => ({
  code: `${r.pred.code} → ${r.succ.code}`,
  name: `${r.pred.name} → ${r.succ.name}`,
  detail,
});
const ratio = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}% (${n} of ${d})` : "N/A (nothing in scope)");

function maxPct(number: string, title: string, description: string, limit: number, findings: Finding[], population: number, note?: string): Check {
  return {
    number,
    title,
    description,
    threshold: `≤ ${limit}%`,
    result: ratio(findings.length, population),
    passed: population ? (100 * findings.length) / population <= limit : null,
    findings,
    note,
  };
}

function zeroPct(number: string, title: string, description: string, findings: Finding[], population: number): Check {
  return {
    number,
    title,
    description,
    threshold: "0%",
    result: ratio(findings.length, population),
    passed: population ? findings.length === 0 : null,
    findings,
  };
}

// ---------------------------------------------------------------- critical path

export interface CriticalPath {
  chain: Activity[];
  continuous: boolean;
  basis: string;
  reason: string;
}

/**
 * Trace the critical path backwards from the finish activity. Uses P6's longest-path flag when
 * the file has it, otherwise activities whose float is no greater than the finish activity's.
 */
export function criticalPath(s: Schedule): CriticalPath {
  const fin = finishActivity(s);
  if (!fin) return { chain: [], continuous: false, basis: "", reason: "No activities with dates." };
  const acts = [...s.activities.values()].filter((a) => !isSummary(a));
  const flagged = acts.filter((a) => a.drivingPath);
  let crit: Set<Activity>;
  let basis: string;
  if (flagged.length) {
    crit = new Set([...flagged, fin]);
    basis = "P6 longest-path flag";
  } else {
    const ref = fin.totalFloatHr ?? 0;
    crit = new Set(acts.filter((a) => a.totalFloatHr != null && a.totalFloatHr <= ref + 1));
    crit.add(fin);
    basis = `total float ≤ ${fmtDays(ref / fin.hoursPerDay)} d (the finish activity's float)`;
  }

  const dd = s.dataDate;
  const chain = [fin];
  const seen = new Set([fin]);
  let cur = fin;
  let continuous = false;
  let reason = "";
  for (;;) {
    if (isComplete(cur) || isActive(cur)) {
      continuous = true;
      reason = `Reaches the data date at ${cur.code} (${statusText(cur).toLowerCase()}).`;
      break;
    }
    const cands = cur.preds.map((r) => r.pred).filter((p) => crit.has(p) && !seen.has(p) && !isComplete(p));
    if (!cands.length) {
      const st = startOf(cur);
      if (dd != null && st != null && st <= dd + DAY_MS) {
        continuous = true;
        reason = `Reaches the data date at ${cur.code}.`;
      } else if (cur.preds.length && cur.preds.every((r) => isComplete(r.pred))) {
        continuous = true;
        reason = `${cur.code} is driven by completed work.`;
      } else if (!cur.preds.length) {
        const first = Math.min(...acts.map((a) => startOf(a) ?? Infinity));
        continuous = st === first;
        reason = continuous ? `Starts at ${cur.code}, the project start.` : `Breaks at ${cur.code}: it has no predecessor (open start).`;
      } else if (hasHardConstraint(cur)) {
        reason = `Breaks at ${cur.code}: its start is set by a constraint (${constraintText(cur)}), not logic.`;
      } else {
        reason = `Breaks at ${cur.code}: no critical predecessor. Its date is driven by a lag, calendar, constraint or out-of-sequence logic, so check it in P6.`;
      }
      break;
    }
    cands.sort((a, b) => (a.totalFloatHr ?? Infinity) - (b.totalFloatHr ?? Infinity) || (finishOf(b) ?? 0) - (finishOf(a) ?? 0));
    cur = cands[0];
    chain.push(cur);
    seen.add(cur);
  }
  chain.reverse();
  return { chain, continuous, basis, reason };
}

// ---------------------------------------------------------------- DCMA 14

export function runDcma(s: Schedule, baseline?: Schedule | null): Check[] {
  const acts = [...s.activities.values()].filter((a) => !isSummary(a));
  const scope = acts.filter((a) => !isComplete(a));
  const rels = s.relationships.filter((r) => !isComplete(r.succ) && !isSummary(r.succ) && !isSummary(r.pred));
  const dd = s.dataDate;
  const fin = finishActivity(s);
  const noPred = acts.filter((a) => !a.preds.length && startOf(a) != null);
  const first = noPred.length ? noPred.reduce((m, a) => (startOf(a)! < startOf(m)! ? a : m)) : null;
  const checks: Check[] = [];
  let f: Finding[];

  // 1 Logic
  f = [];
  for (const a of scope) {
    const issues: string[] = [];
    if (!a.preds.length && a !== first) issues.push("no predecessor");
    if (!a.succs.length && a !== fin) issues.push("no successor");
    if (issues.length) f.push(actF(a, issues.join(", ")));
  }
  checks.push(maxPct("1", "Logic", "Incomplete activities missing a predecessor or successor (the project start and finish are exempt).", 5, f, scope.length));

  // 2 Leads
  f = rels.filter((r) => r.lagHr < 0).map((r) => relF(r, `${r.type} lag ${fmtDays(lagDays(r))} d`));
  checks.push(zeroPct("2", "Leads", "Relationships with negative lag. Leads hide logic and are easy to challenge in a delay claim.", f, rels.length));

  // 3 Lags
  f = rels.filter((r) => r.lagHr > 0).map((r) => relF(r, `${r.type} lag +${fmtDays(lagDays(r))} d`));
  checks.push(maxPct("3", "Lags", "Relationships with positive lag.", 5, f, rels.length));

  // 4 Relationship types
  const fs = rels.filter((r) => r.type === "FS").length;
  const pct = rels.length ? (100 * fs) / rels.length : 0;
  checks.push({
    number: "4",
    title: "Relationship types",
    description: "Share of finish-to-start relationships.",
    threshold: "≥ 90% FS",
    result: rels.length ? `${pct.toFixed(1)}% FS (${fs} of ${rels.length})` : "N/A",
    passed: rels.length ? pct >= 90 : null,
    findings: rels.filter((r) => r.type !== "FS").map((r) => relF(r, relLabel(r))),
  });

  // 5 Hard constraints
  f = scope.filter(hasHardConstraint).map((a) => actF(a, constraintText(a)));
  checks.push(maxPct("5", "Hard constraints", "Must Start/Finish On, Start/Finish On or Before, Mandatory Start/Finish.", 5, f, scope.length));

  // 6 High float
  f = scope.filter((a) => (tfDays(a) ?? -Infinity) > HIGH_DAYS).map((a) => actF(a, `TF ${fmtDays(tfDays(a))} d`));
  checks.push(maxPct("6", "High float", `Total float above ${HIGH_DAYS} working days, which usually means missing logic.`, 5, f, scope.length));

  // 7 Negative float
  f = scope.filter((a) => a.totalFloatHr != null && a.totalFloatHr < -0.01).map((a) => actF(a, `TF ${fmtDays(tfDays(a))} d`));
  checks.push(zeroPct("7", "Negative float", "Activities forecast to miss a constraint or contract date.", f, scope.length));

  // 8 High duration
  const durPop = scope.filter((a) => !isMilestone(a));
  f = durPop.filter((a) => origDurDays(a) > HIGH_DAYS).map((a) => actF(a, `Original duration ${fmtDays(origDurDays(a))} d`));
  checks.push(maxPct("8", "High duration", `Original duration above ${HIGH_DAYS} working days. Break it down so progress can be measured.`, 5, f, durPop.length));

  // 9 Invalid dates
  f = [];
  if (dd != null) {
    for (const a of acts) {
      const issues: string[] = [];
      if (a.actualStart != null && a.actualStart > dd) issues.push(`actual start ${fmtDate(a.actualStart)} is after the data date`);
      if (a.actualFinish != null && a.actualFinish > dd) issues.push(`actual finish ${fmtDate(a.actualFinish)} is after the data date`);
      if (isNotStarted(a) && a.earlyStart != null && a.earlyStart < dd) issues.push(`forecast start ${fmtDate(a.earlyStart)} is before the data date`);
      if (!isComplete(a) && a.earlyFinish != null && a.earlyFinish < dd) issues.push(`forecast finish ${fmtDate(a.earlyFinish)} is before the data date`);
      if (issues.length) f.push(actF(a, issues.join("; ")));
    }
  }
  checks.push({
    number: "9",
    title: "Invalid dates",
    description: "Actual dates after the data date, or forecast dates before it.",
    threshold: "0%",
    result: dd != null ? ratio(f.length, acts.length) : "N/A (no data date)",
    passed: dd != null && acts.length ? f.length === 0 : null,
    findings: f,
  });

  // 10 Resources
  if (s.resourceLoaded) {
    const pop = scope.filter((a) => !isMilestone(a) && a.origDurHr > 0);
    checks.push(zeroPct("10", "Resources", "Incomplete activities with duration but no resources (only checked when the schedule is resource-loaded).",
      pop.filter((a) => a.resourceCount === 0).map((a) => actF(a, "no resource assignment")), pop.length));
  } else {
    checks.push({ number: "10", title: "Resources", description: "Incomplete activities with duration but no resources.", threshold: "0%",
      result: "N/A (schedule is not resource-loaded)", passed: null, findings: [] });
  }

  // 11 Missed tasks / 14 BEI
  const baseFin = new Map<string, number | null>();
  let basis: string;
  if (baseline) {
    for (const [code, b] of baseline.activities) baseFin.set(code, finishOf(b));
    basis = `Baseline: ${baseline.source}`;
  } else {
    for (const a of acts) baseFin.set(a.code, a.plannedFinish);
    basis = "Baseline: the planned dates stored in this file (load a baseline XER for a true baseline).";
  }
  const due = acts.filter((a) => dd != null && (baseFin.get(a.code) ?? Infinity) <= dd);
  f = [];
  for (const a of due) {
    const bf = baseFin.get(a.code)!;
    if (!isComplete(a)) f.push(actF(a, `baseline finish ${fmtDate(bf)}, not finished`));
    else if (a.actualFinish != null && dayOnly(a.actualFinish) > dayOnly(bf)) f.push(actF(a, `baseline finish ${fmtDate(bf)}, actual ${fmtDate(a.actualFinish)}`));
  }
  checks.push(maxPct("11", "Missed tasks", "Activities due by the data date (per baseline) that finished late or not at all.", 5, f, due.length, basis));

  // 12 Critical path continuity
  const cp = criticalPath(s);
  checks.push({
    number: "12",
    title: "Critical path continuity",
    description: "The critical path should run unbroken from the data date to the project finish.",
    threshold: "Continuous",
    result: `${cp.continuous ? "Continuous" : "Broken"} (${cp.chain.length} activities)`,
    passed: cp.chain.length ? cp.continuous : null,
    findings: [],
    note: `Basis: ${cp.basis}. ${cp.reason} This traces the existing path. DCMA's full test (add delay, reschedule, check the finish moves) needs P6.`,
  });

  // 13 CPLI
  const fFin = fin ? finishOf(fin) : null;
  if (dd != null && fin && fFin != null && fFin > dd) {
    const cpl = (((fFin - dd) / DAY_MS) * fin.daysPerWeek) / 7;
    const tf = tfDays(fin) ?? 0;
    const cpli = (cpl + tf) / cpl;
    checks.push({
      number: "13",
      title: "CPLI",
      description: "Critical Path Length Index = (remaining critical path length + float at finish) / remaining length. Below 1 means the finish date is at risk.",
      threshold: "≥ 0.95",
      result: `${cpli.toFixed(2)} (length ${fmtDays(cpl)} d, float ${fmtDays(tf)} d)`,
      passed: cpli >= 0.95,
      findings: [],
      note: `Length is approximated from calendar days × ${fmtDays(fin.daysPerWeek)} working days per week.`,
    });
  } else {
    checks.push({ number: "13", title: "CPLI", description: "Critical Path Length Index.", threshold: "≥ 0.95", result: "N/A", passed: null, findings: [] });
  }

  // 14 BEI
  const completed = acts.filter(isComplete).length;
  checks.push({
    number: "14",
    title: "BEI",
    description: "Baseline Execution Index = activities completed / activities due by the data date.",
    threshold: "≥ 0.95",
    result: due.length ? `${(completed / due.length).toFixed(2)} (${completed} completed / ${due.length} due)` : "N/A (nothing due yet)",
    passed: due.length ? completed / due.length >= 0.95 : null,
    findings: [],
    note: basis,
  });
  return checks;
}

// ---------------------------------------------------------------- extra checks

export function runExtraChecks(s: Schedule): Check[] {
  const acts = [...s.activities.values()].filter((a) => !isSummary(a));
  const scope = acts.filter((a) => !isComplete(a) && !isMilestone(a));
  const checks: Check[] = [];

  let f: Finding[] = [];
  for (const a of scope) {
    const issues: string[] = [];
    if (a.preds.length && a.preds.every((r) => r.type === "FF" || r.type === "SF")) issues.push("start not driven (only FF/SF predecessors)");
    if (a.succs.length && a.succs.every((r) => r.type === "SS" || r.type === "SF")) issues.push("finish drives nothing (only SS/SF successors)");
    if (issues.length) f.push(actF(a, issues.join("; ")));
  }
  checks.push({ number: "E1", title: "Open ends (dangling)", description: "Activities whose start or finish is not tied into the logic, so a delay to them may not move anything.",
    threshold: "0", result: String(f.length), passed: f.length === 0, findings: f });

  f = [];
  for (const r of s.relationships) {
    const { pred: a, succ: b } = r;
    if (b.actualStart == null) continue;
    if (r.type === "FS" && (a.actualFinish == null || a.actualFinish > b.actualStart)) {
      f.push(relF(r, `${b.code} started ${fmtDate(b.actualStart)} before ${a.code} finished (${a.actualFinish != null ? fmtDate(a.actualFinish) : "not finished"})`));
    } else if (r.type === "SS" && (a.actualStart == null || a.actualStart > b.actualStart)) {
      f.push(relF(r, `${b.code} started ${fmtDate(b.actualStart)} before ${a.code} started (${a.actualStart != null ? fmtDate(a.actualStart) : "not started"})`));
    }
  }
  checks.push({ number: "E2", title: "Out-of-sequence progress", description: "Work that started before its predecessor allowed it. In P6 the result depends on Retained Logic vs Progress Override, which affects delay results.",
    threshold: "0", result: String(f.length), passed: f.length === 0, findings: f });

  f = acts.filter((a) => !isComplete(a) && a.constraints.length).map((a) => actF(a, constraintText(a)));
  checks.push({ number: "E3", title: "All constraints", description: "Every constraint on incomplete work, hard and soft. Review each one before a delay analysis.",
    threshold: "Review", result: String(f.length), passed: null, findings: f });

  const cals = [...new Set(scope.map((a) => a.calendar))].sort();
  checks.push({ number: "E4", title: "Calendars in use", description: "Mixed calendars change float values and are a common source of disputes.",
    threshold: "Review", result: `${cals.length}: ${cals.join(", ")}`, passed: null,
    findings: cals.length > 1 ? scope.map((a) => actF(a, `${a.calendar} (${fmtDays(a.hoursPerDay)} h/day)`)) : [] });
  return checks;
}
