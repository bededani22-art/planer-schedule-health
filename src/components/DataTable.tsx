import { useMemo, useState } from "react";

const PAGE = 200;

interface Props {
  columns: string[];
  rows: string[][];
  /** column indexes to show in monospace (activity IDs, numbers) */
  mono?: number[];
  /** show everything without the search box / row limit (used for printing) */
  printAll?: boolean;
}

export function DataTable({ columns, rows, mono = [0], printAll }: Props) {
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? rows.filter((r) => r.some((v) => v.toLowerCase().includes(s))) : rows;
  }, [rows, q]);

  if (!rows.length) return <p className="none">None found.</p>;
  const shown = printAll ? filtered : filtered.slice(0, limit);

  return (
    <>
      {rows.length > 8 && !printAll && (
        <div className="table-tools">
          <input placeholder="Filter rows…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter rows" />
          <span className="mono-label muted">
            {filtered.length} of {rows.length}
          </span>
        </div>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>{columns.map((c) => <th key={c}>{c}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i}>
                {r.map((v, j) => (
                  <td key={j} className={mono.includes(j) ? "code" : undefined}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown.length < filtered.length && (
        <div className="center" style={{ marginTop: 8 }}>
          <button className="btn ghost" onClick={() => setLimit((l) => l + PAGE * 5)}>
            Show more ({filtered.length - shown.length} hidden)
          </button>
        </div>
      )}
    </>
  );
}
