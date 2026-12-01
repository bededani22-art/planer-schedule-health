/** Dates are kept as UTC timestamps of the wall-clock time P6 wrote, so time zones never shift them. */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DAY_MS = 86_400_000;

export function parseDate(value: string | undefined): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec((value ?? "").trim());
  if (!m) return null;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
}

export function parseNum(value: string | undefined): number | null {
  const v = (value ?? "").trim();
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function fmtDate(t: number | null | undefined): string {
  if (t == null) return "—";
  const d = new Date(t);
  return `${String(d.getUTCDate()).padStart(2, "0")}-${MONTHS[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
}

export function fmtDays(v: number | null | undefined): string {
  if (v == null) return "—";
  if (Math.abs(v - Math.round(v)) < 0.05) return String(Math.round(v));
  return v.toFixed(1);
}

export const dayOnly = (t: number) => Math.floor(t / DAY_MS);

export const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
