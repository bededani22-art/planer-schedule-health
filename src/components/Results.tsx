import { useState } from "react";
import type { Analysis } from "../analysis";
import {
  finishActivity,
  finishOf,
  fmtDate,
  fmtDays,
  isActive,
  isComplete,
  isSummary,
  projectFinish,
  remDurDays,
  signed,
  startOf,
  statusText,
  tfDays,
} from "../engine";
import { CheckRow } from "./CheckRow";
import { DataTable } from "./DataTable";
import { HealthRing } from "./HealthRing";

type Tab = "dcma" | "forensic" | "cp" | "changes";

function Card({ k, v, s, tone }: { k: string; v: string; s?: string; tone?: "bad" | "good" }) {
  return (
    <div className="card">
      <div className="k mono-label">{k}</div>
      <div className={`v ${tone ?? ""}`}>{v}</div>
      {s && <div className="s">{s}</div>}
    </div>
  );
}

export function Results({ a, printAll }: { a: Analysis; printAll: boolean }) {
  const [tab, setTab] = useState<Tab>("dcma");
  const s = a.current;
  const fin = finishActivity(s);
  const tf = fin ? tfDays(fin) : null;
  const acts = [...s.activities.values()].filter((x) => !isSummary(x));
  const failed = (list: typeof a.dcma) => list.filter((c) => c.passed === false).length;
  const move = a.comparison?.finishMovementDays;
  const changeCount = a.comparison?.sections.reduce((n, sec) => n + sec.rows.length, 0) ?? 0;

  const tabs: [Tab, string, number | null][] = [
    ["dcma", "DCMA 14-point", failed(a.dcma)],
    ["forensic", "Forensic checks", failed(a.extra)],
    ["cp", "Critical path", null],
  ];
  if (a.comparison) tabs.push(["changes", "Changes vs previous", changeCount]);
  const show = (t: Tab) => printAll || tab === t;

  return (
    <section>
      <div className="overview">
        <HealthRing checks={a.dcma} />
        <div className="cards">
          <Card k="Data date" v={fmtDate(s.dataDate)} />
          <Card k="Forecast finish" v={fmtDate(projectFinish(s))} s={fin ? `${fin.code} · ${fin.name}` : undefined} />
          {move != null && <Card k="Finish movement" v={`${signed(move)} d`} s="calendar days vs previous" tone={move > 0 ? "bad" : move < 0 ? "good" : undefined} />}
          <Card k="Float at finish" v={tf != null ? `${fmtDays(tf)} d` : "—"} tone={tf != null && tf < 0 ? "bad" : undefined} />
          <Card k="Activities" v={String(acts.length)} s={`${acts.filter(isComplete).length} complete · ${acts.filter(isActive).length} in progress`} />
          <Card k="Relationships" v={String(s.relationships.length)} s={s.externalRelationships ? `${s.externalRelationships} external links ignored` : undefined} />
        </div>
      </div>

      <nav className="tabs no-print" role="tablist">
        {tabs.map(([id, label, count]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`tab mono-label ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
            {label}
            {count ? <span className="count">{count}</span> : null}
          </button>
        ))}
      </nav>

      {show("dcma") && (
        <div>
          <h3 className="section-title print-only">DCMA 14-point assessment</h3>
          {a.dcma.map((c) => <CheckRow key={c.number} check={c} printAll={printAll} />)}
        </div>
      )}

      {show("forensic") && (
        <div>
          <h3 className="section-title print-only">Forensic checks</h3>
          {a.extra.map((c) => <CheckRow key={c.number} check={c} printAll={printAll} />)}
        </div>
      )}

      {show("cp") && (
        <div>
          <h3 className="section-title print-only">Critical path</h3>
          <p className="note">
            <strong>{a.cp.continuous ? "Continuous." : "Broken."}</strong> Basis: {a.cp.basis}. {a.cp.reason}
          </p>
          <DataTable
            columns={["Activity", "Name", "Status", "Start", "Finish", "Rem. dur (d)", "TF (d)"]}
            rows={a.cp.chain.map((x) => [x.code, x.name, statusText(x), fmtDate(startOf(x)), fmtDate(finishOf(x)), fmtDays(remDurDays(x)), fmtDays(tfDays(x))])}
            mono={[0, 3, 4, 5, 6]}
            printAll={printAll}
          />
        </div>
      )}

      {a.comparison && show("changes") && (
        <div>
          <h3 className="section-title print-only">Changes vs previous update</h3>
          <p className="note">Previous: {a.comparison.previous.source}</p>
          <DataTable columns={["", "Previous", "Current"]} rows={a.comparison.summary.map((r) => [...r])} mono={[1, 2]} printAll />
          {a.comparison.sections.map((sec) => (
            <details key={sec.title} className={`check ${sec.flag && sec.rows.length ? "flag" : ""}`} open={printAll || (sec.flag && sec.rows.length > 0) || undefined} style={{ marginTop: 8 }}>
              <summary style={{ gridTemplateColumns: "1fr auto" }}>
                <span className="ttl">{sec.title}</span>
                <span className="res">{sec.rows.length}</span>
              </summary>
              <div className="body">
                {sec.intro && <p className="desc">{sec.intro}</p>}
                <DataTable columns={sec.columns} rows={sec.rows} mono={sec.columns[0] === "Predecessor" ? [0, 1] : [0]} printAll={printAll} />
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
