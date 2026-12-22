// What the pages show, worked out from the state: labels and colours for each status,
// run totals, and the cost estimate.

import { hasResult, isLive, isTerminal } from "./engine";
import type { AppState, Call, CallOutcome, Run, Vendor, VendorStatus } from "./types";

export type Tone = "neutral" | "good" | "warn" | "bad" | "accent";

export const STATUS: Record<VendorStatus, { label: string; tone: Tone; live?: boolean }> = {
  found: { label: "Found", tone: "neutral" },
  skipped: { label: "Left out", tone: "neutral" },
  queued: { label: "In queue", tone: "neutral" },
  waiting_window: { label: "Waiting for calling hours", tone: "neutral" },
  dialing: { label: "Ringing", tone: "accent", live: true },
  in_call: { label: "On the line", tone: "accent", live: true },
  voicemail_left: { label: "Voicemail left", tone: "warn" },
  callback_scheduled: { label: "Callback booked", tone: "accent" },
  retry_scheduled: { label: "Retry planned", tone: "warn" },
  completed: { label: "Answered", tone: "good" },
  partial: { label: "Partly answered", tone: "warn" },
  not_a_fit: { label: "Not a fit", tone: "neutral" },
  declined: { label: "Do not call", tone: "bad" },
  unreachable: { label: "Unreachable", tone: "bad" },
  wrong_number: { label: "Wrong number", tone: "bad" },
  handoff: { label: "Wants a person", tone: "warn" },
};

export const OUTCOME: Record<CallOutcome, { label: string; tone: Tone }> = {
  completed: { label: "All answers", tone: "good" },
  partial: { label: "Some answers", tone: "warn" },
  voicemail: { label: "Voicemail left", tone: "warn" },
  no_answer: { label: "No answer", tone: "neutral" },
  callback_requested: { label: "Asked for a callback", tone: "accent" },
  not_a_fit: { label: "Not a fit", tone: "neutral" },
  declined: { label: "Asked not to be called", tone: "bad" },
  wrong_number: { label: "Wrong number", tone: "bad" },
  handoff: { label: "Wants a person", tone: "warn" },
};

/** Seconds a call has been on the line so far. */
export function callSeconds(c: Call, clock: number): number {
  return Math.max(0, Math.round(((c.endedAt ?? clock) - c.startedAt) / 1000));
}

/**
 * Running cost per minute on the line, all in: the voice platform (speech to text, the model, the
 * voice), the phone carrier and the extraction afterwards. An estimate for planning, shown as such.
 */
export const COST_PER_MIN = 0.12;

export interface RunStats {
  approved: number;
  /** Vendors where a person picked up and talked. */
  reached: number;
  /** Vendors with every answer. */
  answered: number;
  /** Vendors with a result to review (complete, partial or not a fit). */
  results: number;
  waiting: number;
  live: number;
  dead: number;
  done: number;
  calls: number;
  minutes: number;
  cost: number;
  needsCheck: number;
  approvedRows: number;
}

/** A cell a person should look at: the agent was not sure, or the answer is missing. */
export function needsCheck(v: Vendor, fieldIds: string[]): boolean {
  if (v.review === "approved") return false;
  if (v.status === "partial" || v.review === "flagged") return true;
  if (v.status !== "completed") return false;
  return fieldIds.some((f) => (v.answers[f]?.confidence ?? 0) < 0.7);
}

export function runStats(s: AppState, run: Run, fieldIds: string[]): RunStats {
  const vendors = s.vendors.filter((v) => v.runId === run.id);
  const calls = s.calls.filter((c) => c.runId === run.id);
  const approved = vendors.filter((v) => v.status !== "skipped" && (v.status !== "found" || v.selected));
  const talked = new Set(calls.filter((c) => c.turns.slice(0, c.shown).some((t) => t.who === "vendor")).map((c) => c.vendorId));
  const rows = vendors.filter(hasResult);
  const minutes = calls.reduce((sum, c) => sum + callSeconds(c, s.clock), 0) / 60;
  return {
    approved: approved.length,
    reached: talked.size,
    answered: vendors.filter((v) => v.status === "completed").length,
    results: rows.length,
    waiting: vendors.filter((v) => !isTerminal(v.status) && !STATUS[v.status].live).length,
    live: calls.filter(isLive).length,
    dead: vendors.filter((v) => v.status === "unreachable" || v.status === "wrong_number" || v.status === "declined").length,
    done: approved.filter((v) => isTerminal(v.status) && v.status !== "found").length,
    calls: calls.length,
    minutes,
    cost: minutes * COST_PER_MIN,
    // Counted over the rows of the review table, so the numbers match its filters.
    needsCheck: rows.filter((v) => needsCheck(v, fieldIds)).length,
    approvedRows: rows.filter((v) => v.review === "approved").length,
  };
}

/** The lowest clear price among vendors that can do the job. */
export function bestPrice(vendors: Vendor[]): Vendor | null {
  const ok = vendors.filter((v) => v.status === "completed" && typeof v.answers.price?.value === "number" && v.answers.price.confidence >= 0.7 && v.answers.stock?.value !== false);
  return ok.sort((a, b) => Number(a.answers.price.value) - Number(b.answers.price.value))[0] ?? null;
}

/** The soonest start (installers) or shortest wait (suppliers). */
export function soonest(vendors: Vendor[]): Vendor | null {
  const key = (v: Vendor) => v.answers.availability ?? v.answers.lead;
  const ok = vendors.filter((v) => v.status === "completed" && typeof key(v)?.value === "number");
  return ok.sort((a, b) => Number(key(a).value) - Number(key(b).value))[0] ?? null;
}
