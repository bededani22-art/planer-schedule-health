import type { Check } from "../engine";

/** 14 segments around a medallion-style ring, one per DCMA check. */
export function HealthRing({ checks }: { checks: Check[] }) {
  const n = checks.length;
  const scored = checks.filter((c) => c.passed !== null);
  const passed = scored.filter((c) => c.passed).length;
  const r = 44;
  const cx = 60;
  const gap = 4; // degrees between segments
  const arc = (i: number) => {
    const a0 = ((360 / n) * i + gap / 2 - 90) * (Math.PI / 180);
    const a1 = ((360 / n) * (i + 1) - gap / 2 - 90) * (Math.PI / 180);
    return `M ${cx + r * Math.cos(a0)} ${cx + r * Math.sin(a0)} A ${r} ${r} 0 0 1 ${cx + r * Math.cos(a1)} ${cx + r * Math.sin(a1)}`;
  };
  const color = (c: Check) => (c.passed === true ? "var(--success)" : c.passed === false ? "var(--maroon)" : "var(--border)");

  return (
    <div className="panel ring-panel">
      <svg width="150" height="150" viewBox="0 0 120 120" role="img" aria-label={`${passed} of ${scored.length} DCMA checks passed`}>
        <circle cx={cx} cy={cx} r="56" fill="var(--panel)" stroke="var(--ink)" strokeWidth="1.2" />
        {checks.map((c, i) => (
          <path key={c.number} d={arc(i)} stroke={color(c)} strokeWidth="10" fill="none">
            <title>{`${c.number}. ${c.title}: ${c.passed === null ? "N/A" : c.passed ? "pass" : "fail"}`}</title>
          </path>
        ))}
        <circle cx={cx} cy={cx} r="32" fill="var(--panel)" stroke="var(--ink)" strokeWidth="1.2" />
        <text x={cx} y={cx + 2} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="20" fontWeight="700" fill="var(--ink)">
          {passed}/{scored.length}
        </text>
        <text x={cx} y={cx + 15} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="6" letterSpacing="1.2" fill="var(--muted-foreground)">
          DCMA PASSED
        </text>
      </svg>
      <div className="ring-legend">
        <span><i style={{ background: "var(--success)" }} />Pass</span>
        <span><i style={{ background: "var(--maroon)" }} />Fail</span>
        <span><i style={{ background: "var(--border)" }} />N/A</span>
      </div>
    </div>
  );
}
