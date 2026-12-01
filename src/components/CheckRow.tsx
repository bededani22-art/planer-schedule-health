import type { Check } from "../engine";
import { DataTable } from "./DataTable";

export function Badge({ passed }: { passed: boolean | null }) {
  if (passed === true) return <span className="badge pass">PASS</span>;
  if (passed === false) return <span className="badge fail">FAIL</span>;
  return <span className="badge info">INFO</span>;
}

export function CheckRow({ check, printAll }: { check: Check; printAll?: boolean }) {
  return (
    <details className={`check ${check.passed === false ? "flag" : ""}`} open={printAll || undefined}>
      <summary>
        <Badge passed={check.passed} />
        <span className="num">{check.number}</span>
        <span className="ttl">{check.title}</span>
        <span className="res">{check.result}</span>
        <span className="thr">{check.threshold}</span>
      </summary>
      <div className="body">
        <p className="desc">{check.description}</p>
        {check.note && <p className="note">{check.note}</p>}
        {check.findings.length > 0 && (
          <DataTable columns={["Activity", "Name", "Detail"]} rows={check.findings.map((f) => [f.code, f.name, f.detail])} printAll={printAll} />
        )}
      </div>
    </details>
  );
}
