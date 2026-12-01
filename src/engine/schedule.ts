/** Turn raw XER tables into a schedule model: activities, relationships, calendars. */
import { fmtDate, fmtDays, parseDate, parseNum } from "./format";
import { table, type XerFile } from "./xer";

export const STATUS: Record<string, string> = {
  TK_NotStart: "Not Started",
  TK_Active: "In Progress",
  TK_Complete: "Completed",
};
const REL_TYPES: Record<string, string> = { PR_FS: "FS", PR_SS: "SS", PR_FF: "FF", PR_SF: "SF" };
export const CONSTRAINTS: Record<string, string> = {
  CS_MSO: "Must Start On",
  CS_MEO: "Must Finish On",
  CS_MSOA: "Start On or After",
  CS_MSOB: "Start On or Before",
  CS_MEOA: "Finish On or After",
  CS_MEOB: "Finish On or Before",
  CS_ALAP: "As Late As Possible",
  CS_MANDSTART: "Mandatory Start",
  CS_MANDFIN: "Mandatory Finish",
};
/** DCMA treats constraints that stop dates moving with logic as "hard". */
export const HARD_CONSTRAINTS = new Set(["CS_MSO", "CS_MEO", "CS_MSOB", "CS_MEOB", "CS_MANDSTART", "CS_MANDFIN"]);

export interface Relationship {
  pred: Activity;
  succ: Activity;
  type: string; // FS / SS / FF / SF
  lagHr: number;
}

export interface Activity {
  taskId: string;
  code: string;
  name: string;
  type: string;
  status: string;
  wbs: string;
  calendar: string;
  hoursPerDay: number;
  daysPerWeek: number;
  origDurHr: number;
  remDurHr: number;
  totalFloatHr: number | null;
  actualStart: number | null;
  actualFinish: number | null;
  earlyStart: number | null;
  earlyFinish: number | null;
  plannedStart: number | null;
  plannedFinish: number | null;
  constraints: { type: string; date: number | null }[];
  drivingPath: boolean;
  resourceCount: number;
  preds: Relationship[];
  succs: Relationship[];
}

export interface Schedule {
  source: string;
  projId: string;
  shortName: string;
  name: string;
  dataDate: number | null;
  activities: Map<string, Activity>;
  relationships: Relationship[];
  externalRelationships: number;
  resourceLoaded: boolean;
}

// ---------------------------------------------------------------- activity helpers

export const isComplete = (a: Activity) => a.status === "TK_Complete";
export const isActive = (a: Activity) => a.status === "TK_Active";
export const isNotStarted = (a: Activity) => !isComplete(a) && !isActive(a);
export const isMilestone = (a: Activity) => a.type === "TT_Mile" || a.type === "TT_FinMile";
/** Level of effort and WBS summary activities are excluded from most checks. */
export const isSummary = (a: Activity) => a.type === "TT_LOE" || a.type === "TT_WBS";
export const startOf = (a: Activity) => a.actualStart ?? a.earlyStart;
export const finishOf = (a: Activity) => a.actualFinish ?? a.earlyFinish;
export const tfDays = (a: Activity) =>
  isComplete(a) || a.totalFloatHr == null ? null : a.totalFloatHr / a.hoursPerDay;
export const origDurDays = (a: Activity) => a.origDurHr / a.hoursPerDay;
export const remDurDays = (a: Activity) => a.remDurHr / a.hoursPerDay;
export const statusText = (a: Activity) => STATUS[a.status] ?? a.status;
export const hasHardConstraint = (a: Activity) => a.constraints.some((c) => HARD_CONSTRAINTS.has(c.type));
export const constraintText = (a: Activity) =>
  a.constraints.map((c) => `${CONSTRAINTS[c.type] ?? c.type} ${fmtDate(c.date)}`).join("; ") || "—";

export const lagDays = (r: Relationship) => r.lagHr / r.succ.hoursPerDay; // P6 default lag calendar = successor
export const relKey = (r: Relationship) => `${r.pred.code}\u0000${r.succ.code}`;
export const relLabel = (r: Relationship) =>
  r.lagHr ? `${r.type} ${r.lagHr > 0 ? "+" : ""}${fmtDays(lagDays(r))}d` : r.type;

export function projectFinish(s: Schedule): number | null {
  let max: number | null = null;
  for (const a of s.activities.values()) {
    const f = finishOf(a);
    if (f != null && !isSummary(a) && (max == null || f > max)) max = f;
  }
  return max;
}

/** The activity that sets the project finish (finish milestones and open ends win ties). */
export function finishActivity(s: Schedule): Activity | null {
  let best: Activity | null = null;
  const rank = (a: Activity) => [finishOf(a)!, a.type === "TT_FinMile" ? 1 : 0, a.succs.length ? 0 : 1];
  for (const a of s.activities.values()) {
    if (isSummary(a) || finishOf(a) == null) continue;
    if (!best) {
      best = a;
      continue;
    }
    const [x, y] = [rank(a), rank(best)];
    if (x[0] > y[0] || (x[0] === y[0] && (x[1] > y[1] || (x[1] === y[1] && x[2] > y[2])))) best = a;
  }
  return best;
}

// ---------------------------------------------------------------- loading

export interface ProjectInfo {
  projId: string;
  shortName: string;
  activities: number;
}

export function listProjects(xer: XerFile): ProjectInfo[] {
  const counts = new Map<string, number>();
  for (const t of table(xer, "TASK")) counts.set(t.proj_id, (counts.get(t.proj_id) ?? 0) + 1);
  return table(xer, "PROJECT").map((p) => ({
    projId: p.proj_id,
    shortName: p.proj_short_name ?? "",
    activities: counts.get(p.proj_id) ?? 0,
  }));
}

export function loadSchedule(xer: XerFile, source: string, projId?: string): Schedule {
  const projects = listProjects(xer);
  const chosen = projId
    ? projects.find((p) => p.projId === projId || p.shortName === projId)
    : [...projects].sort((a, b) => b.activities - a.activities)[0];
  if (!chosen) throw new Error(`Project '${projId}' not found in ${source}.`);
  const pid = chosen.projId;
  const proj = table(xer, "PROJECT").find((p) => p.proj_id === pid)!;

  const calendars = new Map<string, { hpd: number; dpw: number; name: string }>();
  for (const c of table(xer, "CALENDAR")) {
    const hpd = parseNum(c.day_hr_cnt) || 8;
    const hpw = parseNum(c.week_hr_cnt) || hpd * 5;
    calendars.set(c.clndr_id, { hpd, dpw: hpw / hpd, name: c.clndr_name || c.clndr_id });
  }

  const wbsRows = new Map(table(xer, "PROJWBS").filter((w) => w.proj_id === pid).map((w) => [w.wbs_id, w]));
  const projectNode = [...wbsRows.values()].find((w) => w.proj_node_flag === "Y");
  const wbsPath = (id: string) => {
    const names: string[] = [];
    const seen = new Set<string>();
    let node = wbsRows.get(id);
    while (node && node.proj_node_flag !== "Y" && !seen.has(node.wbs_id)) {
      seen.add(node.wbs_id);
      names.push(node.wbs_name || node.wbs_short_name || "");
      node = wbsRows.get(node.parent_wbs_id ?? "");
    }
    return names.reverse().join(" / ");
  };

  const rsrcCounts = new Map<string, number>();
  for (const r of table(xer, "TASKRSRC")) {
    if (r.proj_id === pid) rsrcCounts.set(r.task_id, (rsrcCounts.get(r.task_id) ?? 0) + 1);
  }

  const byId = new Map<string, Activity>();
  const activities = new Map<string, Activity>();
  for (const t of table(xer, "TASK")) {
    if (t.proj_id !== pid) continue;
    const cal = calendars.get(t.clndr_id) ?? { hpd: 8, dpw: 5, name: "Unknown" };
    const status = t.status_code ?? "";
    const constraints: Activity["constraints"] = [];
    if (t.cstr_type?.trim()) constraints.push({ type: t.cstr_type.trim(), date: parseDate(t.cstr_date) });
    if (t.cstr_type2?.trim()) constraints.push({ type: t.cstr_type2.trim(), date: parseDate(t.cstr_date2) });
    const a: Activity = {
      taskId: t.task_id,
      code: t.task_code || t.task_id,
      name: t.task_name ?? "",
      type: t.task_type || "TT_Task",
      status,
      wbs: wbsPath(t.wbs_id ?? ""),
      calendar: cal.name,
      hoursPerDay: cal.hpd,
      daysPerWeek: cal.dpw,
      origDurHr: parseNum(t.target_drtn_hr_cnt) ?? 0,
      remDurHr: parseNum(t.remain_drtn_hr_cnt) ?? 0,
      totalFloatHr: parseNum(t.total_float_hr_cnt),
      actualStart: parseDate(t.act_start_date),
      actualFinish: parseDate(t.act_end_date),
      earlyStart:
        status === "TK_Active"
          ? parseDate(t.restart_date) ?? parseDate(t.early_start_date)
          : parseDate(t.early_start_date),
      earlyFinish: parseDate(t.early_end_date) ?? parseDate(t.reend_date),
      plannedStart: parseDate(t.target_start_date),
      plannedFinish: parseDate(t.target_end_date),
      constraints,
      drivingPath: t.driving_path_flag === "Y",
      resourceCount: rsrcCounts.get(t.task_id) ?? 0,
      preds: [],
      succs: [],
    };
    byId.set(a.taskId, a);
    if (activities.has(a.code)) a.code = `${a.code} [${a.taskId}]`; // duplicate IDs stay distinct
    activities.set(a.code, a);
  }

  const relationships: Relationship[] = [];
  let external = 0;
  for (const r of table(xer, "TASKPRED")) {
    const succ = byId.get(r.task_id);
    const pred = byId.get(r.pred_task_id);
    if (succ && pred) {
      const rel: Relationship = { pred, succ, type: REL_TYPES[r.pred_type] ?? r.pred_type, lagHr: parseNum(r.lag_hr_cnt) ?? 0 };
      relationships.push(rel);
      pred.succs.push(rel);
      succ.preds.push(rel);
    } else if (succ || pred) {
      external++;
    }
  }

  return {
    source,
    projId: pid,
    shortName: proj.proj_short_name ?? "",
    name: projectNode?.wbs_name || proj.proj_short_name || "",
    dataDate: parseDate(proj.last_recalc_date) ?? parseDate(proj.next_data_date),
    activities,
    relationships,
    externalRelationships: external,
    resourceLoaded: rsrcCounts.size > 0,
  };
}
