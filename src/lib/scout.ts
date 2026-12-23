// Judging what the calls brought back. Every vendor with answers is checked against what the job
// needs, priced for the whole job, and ranked against the others, and what is left for a person
// to do is listed. Plain functions over the state: the pages and the engine both call them, and
// a live build would run them on the same answers from real calls.

import { money, plural } from "./fmt";
import { getSet } from "./question-sets";
import type { Answer, AppState, Known, Priority, QuestionSet, Run, Vendor } from "./types";

/** Vendors with answers worth reviewing. */
export const hasResult = (v: Vendor) => v.status === "completed" || v.status === "partial" || v.status === "not_a_fit";

/** Under this the agent was not sure of the value. */
export const CLEAR = 0.7;
const clear = (a: Answer | undefined): boolean => !!a && a.confidence >= CLEAR;
const num = (a: Answer | undefined): number | null => (a && typeof a.value === "number" && Number.isFinite(a.value) ? a.value : null);
const pct = (share: number) => `${Math.round(share * 100)}%`;

export type CheckState = "pass" | "fail" | "unknown";

export interface Check {
  id: string;
  /** Short name, e.g. "On site". */
  short: string;
  label: string;
  state: CheckState;
  /** The answer it was judged on, in a few words. */
  detail: string;
}

/** Qualified: can do the job as asked. Open: nothing rules it out, but something is not settled. Out: fails a requirement. */
export type Verdict = "qualified" | "open" | "out";

export interface Assessment {
  verdict: Verdict;
  checks: Check[];
  /** Why it is out, or what is still open. Empty when qualified. */
  reason: string;
}

type Judged = [CheckState, string];
type Rule = (a: Record<string, Answer>) => Judged;

const UNASKED: Judged = ["unknown", "Not answered"];

/** A yes or no question where yes is what the job needs. */
const yes = (id: string): Rule => (a) => {
  const x = a[id];
  if (!x || x.value == null) return x ? ["unknown", x.display] : UNASKED;
  if (!clear(x)) return ["unknown", `Not definite: ${x.display}`];
  return [x.value === true ? "pass" : "fail", x.display];
};

/** A free-text answer: `fail` rules it out, and `must`, when given, has to be there. */
const says = (id: string, fail: RegExp | null, must?: RegExp): Rule => (a) => {
  const x = a[id];
  if (!x || !x.display.trim()) return UNASKED;
  if ((fail && fail.test(x.display)) || (must && !must.test(x.display))) return ["fail", x.display];
  return [clear(x) ? "pass" : "unknown", x.display];
};

const RULES: Record<string, Rule> = {
  commercial: yes("commercial"),
  mobile: yes("mobile"),
  adas: says("adas", /not offered|^no\b|do(n't| not) (do|offer)/i),
  terms: says("terms", null, /net\s*\d+/i),
  // On the shelf today, or all of it within a number of days the vendor named.
  stock: (a) => {
    const st = a.stock;
    if (!st || st.value == null) return st ? ["unknown", st.display] : UNASKED;
    if (st.value === true) return [clear(st) ? "pass" : "unknown", st.display];
    const lead = num(a.lead);
    return lead != null ? ["pass", `${st.display}, the rest in ${dayText(lead)}`] : ["fail", st.display];
  },
  delivery: says("delivery", /pick.?up only|will.?call|no delivery/i),
  // Insured is not enough: the job needs the certificate on file.
  insurance: says("insurance", /no certificate|not insured|uninsured|^no\b/i),
  w9: yes("w9"),
  oem: says("brand", null, /\boem\b/i),
};

export const dayText = (n: number) => (n <= 0 ? "no wait" : plural(n, "working day"));

/** The column that says how soon: the first one counted in days. */
export const daysField = (set: QuestionSet) => set.fields.find((f) => f.type === "days")?.id ?? "";

/**
 * Working days until the work can start or the full quantity is there. An installer that sends
 * camera calibration out to a partner says it adds a day, so it is counted.
 */
export function leadDays(v: Vendor, set: QuestionSet): { days: number; calibration: boolean } | null {
  const d = num(v.answers[daysField(set)]);
  if (d == null) return null;
  const calibration = /sent out|partner/i.test(v.answers.adas?.display ?? "");
  return { days: d + (calibration ? 1 : 0), calibration };
}

export interface Quote {
  unit: number;
  /** A fee on top, e.g. a delivery charge per stop. */
  extra: number;
  /** For the whole job: unit price times the quantity, plus the fee. */
  total: number;
  /** False when the vendor gave a range or "about". */
  firm: boolean;
}

export function quote(v: Vendor, run: Run): Quote | null {
  const unit = num(v.answers.price);
  if (unit == null) return null;
  const fee = /\$\s?(\d+)\s*(?:per|a)\s*stop/i.exec(v.answers.delivery?.display ?? "");
  const extra = fee ? Number(fee[1]) : 0;
  return { unit, extra, total: unit * run.qty + extra, firm: clear(v.answers.price) };
}

export interface PriceStats {
  /** Median of the firm unit prices, or null with none. */
  median: number | null;
  count: number;
}

export function priceStats(vendors: Vendor[]): PriceStats {
  const prices = vendors
    .filter((v) => v.status === "completed" && clear(v.answers.price))
    .map((v) => num(v.answers.price))
    .filter((n): n is number => n != null)
    .sort((a, b) => a - b);
  if (!prices.length) return { median: null, count: 0 };
  const mid = Math.floor(prices.length / 2);
  return { median: prices.length % 2 ? prices[mid] : (prices[mid - 1] + prices[mid]) / 2, count: prices.length };
}

/** A quarter under the median of at least four firm quotes: often a different glass, or no install. */
const LOW_SHARE = 0.25;
const LOW_MIN_QUOTES = 4;

/** How far under the median a firm price is, when that is far enough to need a second look. */
export function lowBy(v: Vendor, stats: PriceStats): number | null {
  const unit = num(v.answers.price);
  if (unit == null || !clear(v.answers.price) || stats.median == null || stats.count < LOW_MIN_QUOTES) return null;
  const share = 1 - unit / stats.median;
  return share >= LOW_SHARE ? share : null;
}

export function assess(v: Vendor, run: Run, set: QuestionSet, stats: PriceStats): Assessment {
  const checks: Check[] = [];
  for (const r of set.requirements) {
    if (!r.locked && !run.needs.includes(r.id)) continue;
    const [state, detail] = RULES[r.id]?.(v.answers) ?? UNASKED;
    checks.push({ id: r.id, short: r.short, label: r.label, state, detail });
  }

  const p = v.answers.price;
  const unit = num(p);
  const low = lowBy(v, stats);
  let price: Judged;
  if (!p) price = ["unknown", "No price yet"];
  else if (unit == null) price = ["unknown", `No number: ${p.display}`];
  else if (!clear(p)) price = ["unknown", `Not a firm price: ${p.display}`];
  else if (run.maxPrice != null && unit > run.maxPrice) price = ["fail", `${money(unit)} is over the ${money(run.maxPrice)} limit`];
  // A reviewer who approved the row has looked at the low price and accepted it.
  else if (low != null && v.review !== "approved") price = ["unknown", `${money(unit)} is ${pct(low)} under the median of ${stats.count} quotes`];
  else price = ["pass", money(unit)];
  checks.push({ id: "price", short: "Price", label: run.maxPrice != null ? `Firm price of ${money(run.maxPrice)} or less per ${set.unit}` : "Firm price", state: price[0], detail: price[1] });

  const lead = leadDays(v, set);
  let days: Judged;
  if (!lead) days = ["unknown", "No date yet"];
  else {
    const text = dayText(lead.days) + (lead.calibration ? ", with calibration sent out" : "");
    days = run.maxDays != null && lead.days > run.maxDays ? ["fail", `${text}: the limit is ${dayText(run.maxDays)}`] : ["pass", text];
  }
  checks.push({ id: "days", short: "Timing", label: run.maxDays != null ? `Ready within ${dayText(run.maxDays)}` : "Timing known", state: days[0], detail: days[1] });

  const failed = checks.filter((c) => c.state === "fail");
  const unsure = checks.filter((c) => c.state === "unknown");
  const line = (list: Check[]) => list.slice(0, 2).map((c) => `${c.short}: ${c.detail}`).join(" · ") + (list.length > 2 ? ` · and ${list.length - 2} more` : "");
  if (failed.length) return { verdict: "out", checks, reason: line(failed) };
  if (unsure.length) return { verdict: "open", checks, reason: line(unsure) };
  return { verdict: "qualified", checks, reason: "" };
}

/** Price, timing and the rest, in that order, for each way of ranking. */
export const WEIGHTS: Record<Priority, [number, number, number]> = {
  balanced: [0.45, 0.35, 0.2],
  price: [0.65, 0.2, 0.15],
  speed: [0.25, 0.6, 0.15],
};

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/** Everything that is not price or timing, 0 to 100: what backs the work, the listing's rating, how they are paid or deliver. */
function quality(v: Vendor, set: QuestionSet): number {
  const text = (id: string) => v.answers[id]?.display ?? "";
  const rating = clamp((v.rating - 3.5) / 1.5) * 100;
  let main: number;
  let side: number;
  if (set.id === "supplier") {
    main = /\boem\b/i.test(text("brand")) ? 100 : 60;
    side = /same.day/i.test(text("delivery")) ? 100 : /free/i.test(text("delivery")) ? 80 : /next.day/i.test(text("delivery")) ? 55 : 40;
  } else {
    main = /lifetime/i.test(text("warranty")) ? 100 : /12 months|1 year|one year/i.test(text("warranty")) ? 65 : /90 days|3 months/i.test(text("warranty")) ? 35 : 50;
    if (set.id === "partner") side = /\$2M/i.test(text("insurance")) ? 100 : /\$1M/i.test(text("insurance")) ? 75 : 30;
    else side = /net\s*\d+/i.test(text("terms")) ? 100 : 40;
  }
  return Math.min(100, 0.45 * main + 0.35 * rating + 0.2 * side + (v.referredBy.length ? 10 : 0));
}

export interface Row {
  vendor: Vendor;
  a: Assessment;
  quote: Quote | null;
  days: number | null;
  /** A firm price far under the median that nobody has approved yet. */
  low: boolean;
  /** 0 to 100 among the qualified vendors of this run. Null when not qualified. */
  score: number | null;
  /** 1 is the best. Null when not qualified. */
  rank: number | null;
  /** Up to three lines on why it sits where it does. */
  reasons: string[];
}

export interface Board {
  /** Qualified first, best on top, then open, then out. */
  rows: Row[];
  /** The best three qualified vendors. */
  shortlist: Row[];
  stats: PriceStats;
  counts: Record<Verdict, number>;
}

/** Best is 100, worst is 0. With one value, or all the same, everyone gets 100. */
const spread = (value: number, min: number, max: number) => (max === min ? 100 : ((max - value) / (max - min)) * 100);

export function board(all: Vendor[], run: Run, set: QuestionSet): Board {
  const vendors = all.filter(hasResult);
  const stats = priceStats(vendors);
  const rows: Row[] = vendors.map((vendor) => {
    const a = assess(vendor, run, set, stats);
    return { vendor, a, quote: quote(vendor, run), days: leadDays(vendor, set)?.days ?? null, low: lowBy(vendor, stats) != null && vendor.review !== "approved", score: null, rank: null, reasons: [] };
  });

  const good = rows.filter((r) => r.a.verdict === "qualified" && r.quote && r.days != null);
  if (good.length) {
    const totals = good.map((r) => r.quote!.total);
    const days = good.map((r) => r.days!);
    const [minT, maxT, minD, maxD] = [Math.min(...totals), Math.max(...totals), Math.min(...days), Math.max(...days)];
    const [wp, ws, wq] = WEIGHTS[run.priority] ?? WEIGHTS.balanced;
    for (const r of good) {
      const q = r.quote!;
      r.score = Math.round(wp * spread(q.total, minT, maxT) + ws * spread(r.days!, minD, maxD) + wq * quality(r.vendor, set));
      const fee = q.extra ? `, with ${money(q.extra)} delivery` : "";
      const price = q.total === minT ? `Lowest total: ${money(q.total)} for ${run.qty}${fee}` : `${money(q.total)} for ${run.qty}${fee}, ${money(q.total - minT)} over the lowest`;
      const sentOut = leadDays(r.vendor, set)?.calibration ? ", with calibration sent out" : "";
      const when =
        set.id === "supplier"
          ? r.days === 0 ? "Full quantity in stock" : `Full quantity in ${dayText(r.days!)}`
          : set.id === "partner"
            ? r.days === minD ? `Shortest notice: ${dayText(r.days!)}` : `Needs ${dayText(r.days!)} of notice`
            : (r.days === minD ? `Soonest start: ${dayText(r.days!)}` : `Starts in ${dayText(r.days!)}`) + sentOut;
      const third = r.vendor.referredBy.length
        ? `Recommended by ${r.vendor.referredBy[0]}`
        : set.id === "partner"
          ? [r.vendor.answers.capacity?.display, r.vendor.answers.insurance?.display.split(",")[0]].filter(Boolean).join(" · ")
          : set.id === "supplier"
          ? r.vendor.answers.delivery?.display
          : r.vendor.answers.warranty && `Warranty: ${r.vendor.answers.warranty.display.toLowerCase()}`;
      r.reasons = [price, when, third].filter((x): x is string => !!x);
    }
    good.sort((a, b) => b.score! - a.score! || a.quote!.total - b.quote!.total || a.vendor.name.localeCompare(b.vendor.name));
    good.forEach((r, i) => (r.rank = i + 1));
  }

  const tier = (r: Row) => (r.rank != null ? 0 : r.a.verdict === "qualified" || r.a.verdict === "open" ? 1 : 2);
  rows.sort((a, b) => tier(a) - tier(b) || (a.rank ?? 0) - (b.rank ?? 0) || (a.quote?.total ?? 1e12) - (b.quote?.total ?? 1e12) || a.vendor.name.localeCompare(b.vendor.name));
  const count = (v: Verdict) => rows.filter((r) => r.a.verdict === v).length;
  return { rows, shortlist: good.slice(0, 3), stats, counts: { qualified: count("qualified"), open: count("open"), out: count("out") } };
}

export interface Step {
  key: string;
  kind: "handoff" | "vin" | "confirm" | "low" | "referral" | "held" | "order";
  text: string;
  vendorId: string | null;
}

/** What is left for a person on this run, most urgent first. */
export function nextSteps(s: AppState, run: Run, b: Board): Step[] {
  const steps: Step[] = [];
  const mine = s.vendors.filter((v) => v.runId === run.id);
  for (const cb of s.callbacks) {
    if (cb.runId !== run.id || cb.kind !== "handoff" || cb.status !== "open") continue;
    const v = mine.find((x) => x.id === cb.vendorId);
    if (v) steps.push({ key: `h-${cb.id}`, kind: "handoff", vendorId: v.id, text: `Call ${v.name}. They want to talk to a person, not the assistant.` });
  }
  for (const r of b.rows) {
    const v = r.vendor;
    if (r.a.verdict !== "open") continue;
    const p = v.answers.price;
    if (!p) steps.push({ key: `v-${v.id}`, kind: "vin", vendorId: v.id, text: `Email ${getSet(run.setId).priceNeeds.what} to ${v.answers.contact?.display ?? v.name} to get ${v.name}'s price.` });
    else if (r.low) steps.push({ key: `l-${v.id}`, kind: "low", vendorId: v.id, text: `${v.name} quoted ${p.display}, ${pct(lowBy(v, b.stats) ?? 0)} under the median. Check it is the same job, then approve the row.` });
    else if (!r.quote?.firm) steps.push({ key: `c-${v.id}`, kind: "confirm", vendorId: v.id, text: `Get a firm price from ${v.name}. They said: ${p.display}.` });
  }
  for (const v of mine) {
    if (!v.referredBy.length || (v.status !== "skipped" && v.status !== "held") || s.dnc.some((d) => d.phone === v.phone)) continue;
    steps.push({ key: `r-${v.id}`, kind: "referral", vendorId: v.id, text: `${v.referredBy.join(" and ")} recommended ${v.name}, which was not called.` });
  }
  const held = mine.filter((v) => v.status === "held" && !v.referredBy.length).length;
  if (held) steps.push({ key: "held", kind: "held", vendorId: null, text: `${plural(held, "vendor")} not called: the target of ${run.target} that can do the job was reached.` });
  const top = b.shortlist[0];
  if (run.status === "completed" && top && top.vendor.review === "approved")
    steps.push({ key: `o-${top.vendor.id}`, kind: "order", vendorId: top.vendor.id, text: `Send the purchase order to ${top.vendor.answers.contact?.display ?? top.vendor.name}.` });
  return steps;
}

/** What an earlier run found out about the vendor behind this name and number. */
export function lastSeen(s: AppState, like: { name: string; phone: string }, setId: string, notRunId: string): Known | null {
  let best: Known | null = null;
  for (const v of s.vendors) {
    if (v.runId === notRunId || v.phone !== like.phone || v.name !== like.name) continue;
    const run = s.runs.find((r) => r.id === v.runId);
    if (!run) continue;
    const price = v.answers.price;
    const first = Object.values(v.answers)[0];
    const line =
      v.status === "completed" ? (price ? `Quoted ${price.display} per unit` : "Answered every question")
      : v.status === "partial" ? "Answered, but gave no price"
      : v.status === "not_a_fit" ? `Not a fit${first ? `: ${first.display.toLowerCase()}` : ""}`
      : v.status === "wrong_number" ? "Wrong number"
      : v.status === "unreachable" ? `No answer after ${plural(v.attempts, "attempt")}`
      : v.status === "declined" ? "Asked not to be called"
      : v.status === "handoff" ? "Wanted to talk to a person"
      // Never called, but another vendor named it on a call for the same kind of job.
      : v.referredBy.length && run.setId === setId && v.attempts === 0 ? `Recommended by ${v.referredBy.join(" and ")}, not called yet`
      : "";
    if (!line) continue;
    const at = run.completedAt ?? run.startedAt ?? run.createdAt;
    if (best && best.at >= at) continue;
    const skip = v.status === "wrong_number" || v.status === "declined" || (v.status === "not_a_fit" && run.setId === setId);
    best = { runId: run.id, runName: run.name, at, status: v.status, line, skip };
  }
  return best;
}
