import { useEffect, useMemo, useState } from "react";
import { analyse, type Analysis } from "./analysis";
import { Footer, Header, Zigzag } from "./components/Brand";
import { DropZone, type LoadedFile } from "./components/DropZone";
import { Results } from "./components/Results";
import { decodeXer, ENCODINGS, fmtDate, listProjects, loadSchedule, parseXer, type ProjectInfo, type Schedule, type XerFile } from "./engine";
import { exportExcel } from "./export/excel";

type Slot = "current" | "previous" | "baseline";
const SLOTS: { id: Slot; label: string; title: string; hint: string; required?: boolean }[] = [
  { id: "current", label: "Current / update", title: "Drop the .XER to check", hint: "or click to browse", required: true },
  { id: "previous", label: "Previous update · optional", title: "Drop the previous update", hint: "adds a change log" },
  { id: "baseline", label: "Baseline · optional", title: "Drop the baseline", hint: "for missed tasks and BEI" },
];

interface Parsed {
  xer: XerFile | null;
  error: string | null;
}

function parse(file: LoadedFile | null, encoding: string): Parsed {
  if (!file) return { xer: null, error: null };
  try {
    return { xer: parseXer(decodeXer(file.bytes, encoding)), error: null };
  } catch (e) {
    return { xer: null, error: (e as Error).message };
  }
}

/** Pick the same project (by short name) in the other files, falling back to the largest. */
function pick(xer: XerFile | null, source: string, shortName?: string): Schedule | null {
  if (!xer) return null;
  const match = shortName ? listProjects(xer).find((p) => p.shortName === shortName) : undefined;
  return loadSchedule(xer, source, match?.projId);
}

export default function App() {
  const [files, setFiles] = useState<Record<Slot, LoadedFile | null>>({ current: null, previous: null, baseline: null });
  const [encoding, setEncoding] = useState("auto");
  const [projId, setProjId] = useState<string>("");
  const [printAll, setPrintAll] = useState(false);
  const [exporting, setExporting] = useState(false);

  const parsed = useMemo(
    () => ({
      current: parse(files.current, encoding),
      previous: parse(files.previous, encoding),
      baseline: parse(files.baseline, encoding),
    }),
    [files, encoding],
  );

  const projects: ProjectInfo[] = useMemo(() => (parsed.current.xer ? listProjects(parsed.current.xer) : []), [parsed.current.xer]);

  const { analysis, error } = useMemo((): { analysis: Analysis | null; error: string | null } => {
    const cx = parsed.current.xer;
    if (!cx || !files.current) return { analysis: null, error: null };
    try {
      const current = loadSchedule(cx, files.current.name, projId || undefined);
      const previous = pick(parsed.previous.xer, files.previous?.name ?? "", current.shortName);
      const baseline = pick(parsed.baseline.xer, files.baseline?.name ?? "", current.shortName);
      return { analysis: analyse(current, previous, baseline), error: null };
    } catch (e) {
      return { analysis: null, error: (e as Error).message };
    }
  }, [parsed, files, projId]);

  useEffect(() => {
    if (!printAll) return;
    const done = () => setPrintAll(false);
    window.addEventListener("afterprint", done, { once: true });
    const t = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", done);
    };
  }, [printAll]);

  const setFile = (slot: Slot) => (f: LoadedFile | null) => {
    if (slot === "current") setProjId("");
    setFiles((prev) => ({ ...prev, [slot]: f }));
  };

  const loadSample = async () => {
    const get = async (name: string): Promise<LoadedFile> => ({
      name,
      bytes: await (await fetch(`${import.meta.env.BASE_URL}samples/${name}`)).arrayBuffer(),
    });
    const [current, previous, baseline] = await Promise.all([get("update_02.xer"), get("update_01.xer"), get("baseline.xer")]);
    setProjId("");
    setFiles({ current, previous, baseline });
  };

  const onExcel = async () => {
    if (!analysis) return;
    setExporting(true);
    try {
      await exportExcel(analysis);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="app">
      <Header />
      <main className="main">
        <section className="no-print">
          <div className="drops">
            {SLOTS.map((s) => (
              <DropZone
                key={s.id}
                label={s.label}
                title={s.title}
                hint={s.hint}
                required={s.required}
                file={files[s.id]}
                error={parsed[s.id].error ?? (s.id === "current" ? error : null)}
                onFile={setFile(s.id)}
              />
            ))}
          </div>

          <div className="options">
            <label className="mono-label muted">
              Text encoding
              <select value={encoding} onChange={(e) => setEncoding(e.target.value)}>
                {ENCODINGS.map((e) => <option key={e.value} value={e.value}>{e.label}</option>)}
              </select>
            </label>
            {projects.length > 1 && (
              <label className="mono-label muted">
                Project
                <select value={projId || analysis?.current.projId || ""} onChange={(e) => setProjId(e.target.value)}>
                  {projects.map((p) => (
                    <option key={p.projId} value={p.projId}>{p.shortName} ({p.activities})</option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <Zigzag />
          <div className="center">
            {!files.current && (
              <>
                <p className="mono-label muted">Waiting for the current update…</p>
                <button className="btn ghost" onClick={loadSample}>Try the sample project</button>
              </>
            )}
            <p className="privacy">Everything runs in your browser — no file ever leaves this device.</p>
          </div>
        </section>

        {analysis && (
          <section style={{ marginTop: 28 }}>
            <div className="result-head">
              <div>
                <p className="mono-label maroon" style={{ margin: 0 }}>Schedule health report</p>
                <h2>{analysis.current.name || analysis.current.shortName}</h2>
                <p className="files">
                  {analysis.current.shortName} · {analysis.current.source}
                  {analysis.previous && ` · vs ${analysis.previous.source}`}
                  {analysis.baseline && ` · baseline ${analysis.baseline.source}`}
                </p>
                <p className="files print-only">Generated {fmtDate(Date.now())} with Plaነer Schedule Health Check</p>
              </div>
              <div className="toolbar no-print">
                <button className="btn" onClick={onExcel} disabled={exporting}>{exporting ? "Exporting…" : "Export Excel"}</button>
                <button className="btn ghost" onClick={() => setPrintAll(true)}>Print / PDF</button>
              </div>
            </div>
            <Results a={analysis} printAll={printAll} />
            <p className="note" style={{ marginTop: 24 }}>
              DCMA thresholds follow the DCMA 14-Point Assessment. Results are a screening aid. Confirm every finding in P6 before relying on it.
            </p>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}
