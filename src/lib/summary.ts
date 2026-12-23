// A finished run in the words an owner needs: who can do the job, the best three, what is still
// open and what is left for a person. The same text goes into the email the reviewer can copy.

import { cost, money, plural } from "./fmt";
import { nextSteps, type Row, type Step } from "./scout";
import type { AppState, QuestionSet, Run, Vendor } from "./types";
import { STATUS, type RunStats } from "./view";

export interface Summary {
  headline: string;
  /** How many were found, called and reached. */
  facts: string;
  picks: Row[];
  /** Nothing rules them out, but something is not settled. */
  open: { vendor: Vendor; why: string }[];
  /** Ruled out, grouped by the requirement they fail. */
  out: { short: string; rows: { vendor: Vendor; why: string }[] }[];
  /** Called, but there was no conversation to take answers from. */
  unreached: { vendor: Vendor; why: string }[];
  steps: Step[];
  effort: string;
  email: { subject: string; body: string };
}

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

export function summarize(s: AppState, run: Run, set: QuestionSet, st: RunStats): Summary {
  const b = st.board;
  const mine = s.vendors.filter((v) => v.runId === run.id);
  const called = mine.filter((v) => v.attempts > 0);
  const done = run.status === "completed";
  const q = b.counts.qualified;

  const headline = q
    ? `${done ? "" : "So far, "}${plural(q, "vendor")} can do the job as asked`
    : b.counts.open
      ? `${done ? "Nobody" : "So far, nobody"} is confirmed: ${plural(b.counts.open, "vendor")} still to settle`
      : done
        ? "No vendor that was called can do the job as asked"
        : "No answers yet";
  const facts = `${called.length} of ${plural(mine.length, "vendor")} found within ${run.radiusMi} mi of ${run.location.city} ${called.length === 1 ? "was" : "were"} called. ${st.reached} picked up and ${st.results} gave answers.`;

  const open = b.rows.filter((r) => r.a.verdict === "open").map((r) => ({ vendor: r.vendor, why: r.a.reason }));
  const out: Summary["out"] = [];
  for (const r of b.rows) {
    const failed = r.a.checks.find((c) => c.state === "fail");
    if (r.a.verdict !== "out" || !failed) continue;
    const group = out.find((g) => g.short === failed.short) ?? out[out.push({ short: failed.short, rows: [] }) - 1];
    group.rows.push({ vendor: r.vendor, why: failed.detail });
  }
  const answered = new Set(b.rows.map((r) => r.vendor.id));
  const unreached = called.filter((v) => !answered.has(v.id)).map((v) => ({ vendor: v, why: STATUS[v.status].label }));
  const steps = nextSteps(s, run, b);
  const effort = `${plural(st.calls, "call")}, ${Math.round(st.minutes)} min on the line, about ${cost(st.cost)}`;

  const pick = (r: Row) => {
    const t = r.quote!;
    const each = `${money(t.unit)} each${t.extra ? `, plus ${money(t.extra)} delivery` : ""}`;
    const contact = r.vendor.answers.contact?.display;
    return [`${r.rank}. ${r.vendor.name}: ${money(t.total)} for ${plural(run.qty, set.unit)} (${each}).`, ...r.reasons.slice(1).map(sentence), contact ? `Contact: ${contact}.` : ""].filter(Boolean).join(" ");
  };
  const block = (title: string, lines: string[]) => (lines.length ? [``, title, ...lines] : []);
  const body = [
    `Job: ${sentence(run.job.charAt(0).toUpperCase() + run.job.slice(1))}`,
    `${sentence(headline)} ${facts}`,
    ...block("Best three", b.shortlist.map(pick)),
    ...block(`Still to settle (${open.length})`, open.map((o) => `- ${o.vendor.name}: ${o.why}`)),
    ...block(`Ruled out (${b.counts.out})`, out.map((g) => `- ${g.short}: ${g.rows.map((x) => `${x.vendor.name} (${x.why})`).join("; ")}`)),
    ...block(`No conversation (${unreached.length})`, unreached.map((u) => `- ${u.vendor.name}: ${u.why}`)),
    ...block("Left for a person", steps.map((x) => `- ${x.text}`)),
    ``,
    `The agent made ${effort}.`,
  ].join("\n");

  return { headline, facts, picks: b.shortlist, open, out, unreached, steps, effort, email: { subject: `${run.name}: ${headline.charAt(0).toLowerCase() + headline.slice(1)}`, body } };
}
