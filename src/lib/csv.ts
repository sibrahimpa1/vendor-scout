// The review table as a CSV file, for a spreadsheet or for import into another system.

import { board } from "./scout";
import type { AppState, QuestionSet, Run } from "./types";
import { STATUS } from "./view";

export function cell(v: unknown): string {
  let s = v == null ? "" : String(v);
  // A cell that starts with =, +, - or @ would run as a formula in a spreadsheet, also after
  // leading spaces, a tab or a carriage return.
  if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const VERDICT = { qualified: "Can do the job", open: "To settle", out: "Ruled out" } as const;

export function toCsv(s: AppState, run: Run, set: QuestionSet): string {
  const vendors = s.vendors.filter((v) => v.runId === run.id && v.status !== "skipped" && v.status !== "found");
  const rows = new Map(board(vendors, run, set).rows.map((r) => [r.vendor.id, r]));
  const head = ["Rank", "Vendor", "Phone", "Address", "Distance (mi)", "Status", "Verdict", "Why", `Total for ${run.qty}`, ...set.fields.map((f) => f.label), "To check", "Review", "Attempts", "Note"];
  // Ranked vendors first, in order; the rest keep the order of the run.
  const sorted = [...vendors].sort((a, b) => (rows.get(a.id)?.rank ?? 1e6) - (rows.get(b.id)?.rank ?? 1e6));
  const lines = sorted.map((v) => {
    const r = rows.get(v.id);
    const unsure = set.fields.filter((f) => v.answers[f.id] && v.answers[f.id].confidence < 0.7).map((f) => f.label);
    return [
      r?.rank ?? "",
      v.name,
      v.phone,
      `${v.address}, ${v.city}, ${v.state}`,
      v.distanceMi,
      STATUS[v.status].label,
      r ? VERDICT[r.a.verdict] : "",
      r ? r.a.reason || r.reasons.join("; ") : "",
      r?.quote ? r.quote.total : "",
      ...set.fields.map((f) => v.answers[f.id]?.display ?? ""),
      unsure.join("; "),
      v.review,
      v.attempts,
      v.note || v.lastOutcome,
    ];
  });
  return [head, ...lines].map((r) => r.map(cell).join(",")).join("\n") + "\n";
}
