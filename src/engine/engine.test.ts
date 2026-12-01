import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { compare, criticalPath, decodeXer, loadSchedule, parseXer, runDcma, runExtraChecks } from "./index";

const load = (name: string) => {
  const bytes = readFileSync(resolve(__dirname, "../../public/samples", name));
  return loadSchedule(parseXer(decodeXer(bytes)), name);
};

// The sample project has planted problems (see xer-analyzer/samples/make_samples.py).
describe("sample update 2", () => {
  const base = load("baseline.xer");
  const prev = load("update_01.xer");
  const cur = load("update_02.xer");
  const dcma = Object.fromEntries(runDcma(cur, base).map((c) => [c.number, c]));
  const extra = Object.fromEntries(runExtraChecks(cur).map((c) => [c.number, c]));

  it("reads the project", () => {
    expect(cur.activities.size).toBe(28);
    expect(cur.relationships.length).toBe(34);
  });

  it("matches the Python analyzer's DCMA results", () => {
    expect(dcma["1"].result).toBe("4.8% (1 of 21)");
    expect(dcma["1"].findings[0].code).toBe("A5040");
    expect(dcma["3"].result).toBe("18.5% (5 of 27)");
    expect(dcma["4"].result).toBe("81.5% FS (22 of 27)");
    expect(dcma["5"].findings.map((f) => f.code)).toEqual(["A6020"]);
    expect(dcma["7"].result).toBe("95.2% (20 of 21)");
    expect(dcma["9"].findings.map((f) => f.code).sort()).toEqual(["A2030", "A3000"]);
    expect(dcma["10"].result).toBe("45.0% (9 of 20)");
    expect(dcma["11"].result).toBe("88.9% (8 of 9)");
    expect(dcma["13"].result).toBe("0.89 (length 148.1 d, float -17 d)");
    expect(dcma["14"].result).toBe("0.78 (7 completed / 9 due)");
  });

  it("finds out-of-sequence progress", () => {
    expect(extra.E2.findings.map((f) => f.code)).toEqual(["A2040 → A5040"]);
  });

  it("traces a continuous critical path to the in-progress work", () => {
    const cp = criticalPath(cur);
    expect(cp.continuous).toBe(true);
    expect(cp.chain).toHaveLength(14);
    expect(cp.chain[0].code).toBe("A2030");
  });

  it("finds the changes since update 1", () => {
    const c = compare(prev, cur);
    const n = Object.fromEntries(c.sections.map((s) => [s.title, s.rows.length]));
    expect(c.finishMovementDays).toBe(21);
    expect(n["Activities added"]).toBe(1);
    expect(n["Activities deleted"]).toBe(1);
    expect(n["Logic changes"]).toBe(6);
    expect(n["Actual dates changed after they were recorded"]).toBe(1);
    expect(n["Critical path changes"]).toBe(7);
  });
});

describe("sample update 1", () => {
  it("catches the lead", () => {
    const dcma = runDcma(load("update_01.xer"));
    expect(dcma[1].result).toBe("3.2% (1 of 31)");
  });
});
