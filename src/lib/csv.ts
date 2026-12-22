// The review table as a CSV file, for a spreadsheet or for import into another system.

import type { AppState, QuestionSet, Run } from "./types";
import { STATUS } from "./view";

export function cell(v: unknown): string {
  let s = v == null ? "" : String(v);
  // A cell that starts with =, +, - or @ would run as a formula in a spreadsheet, also after
  // leading spaces, a tab or a carriage return.
  if (/^[\s]*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(s: AppState, run: Run, set: QuestionSet): string {
  const head = ["Vendor", "Phone", "Address", "Distance (mi)", "Status", ...set.fields.map((f) => f.label), "To check", "Review", "Attempts", "Note"];
  const rows = s.vendors
    .filter((v) => v.runId === run.id && v.status !== "skipped" && v.status !== "found")
    .map((v) => {
      const unsure = set.fields.filter((f) => v.answers[f.id] && v.answers[f.id].confidence < 0.7).map((f) => f.label);
      return [v.name, v.phone, `${v.address}, ${v.city}, ${v.state}`, v.distanceMi, STATUS[v.status].label, ...set.fields.map((f) => v.answers[f.id]?.display ?? ""), unsure.join("; "), v.review, v.attempts, v.note || v.lastOutcome];
    });
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\n") + "\n";
}
