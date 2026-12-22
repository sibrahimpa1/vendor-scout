// Small formatters shared by the pages.

export const money = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/** A running cost: cents matter while it is small. */
export const cost = (n: number) => (n < 20 ? `$${n.toFixed(2)}` : money(n));

/** "2:07" for a call length in seconds. */
export function clockLen(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "4 min", "1 h 10 min". */
export function span(ms: number): string {
  const min = Math.max(0, Math.round(ms / 60_000));
  if (min < 1) return "under a minute";
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function ago(at: number, now: number): string {
  const ms = now - at;
  if (ms < 45_000) return "just now";
  return `${span(ms)} ago`;
}

export function inTime(at: number, now: number): string {
  const ms = at - now;
  if (ms <= 0) return "now";
  return `in ${span(ms)}`;
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
