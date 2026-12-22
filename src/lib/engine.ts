// The run engine: a queue of vendors, a fixed number of phone lines, and the rules for what
// happens after each call (retry, callback, hand-off, done). It is a set of plain functions over
// one state object, with no timers and no network, so the same code runs in the browser demo
// and in the tests. In a live build the "start a call" step becomes a request to the voice platform
// and "a call ended" becomes its webhook; the scheduling around them stays as it is here.

import { getSet, jobLine } from "./question-sets";
import { blockReason, formatWhen, nextWindowOpen } from "./rules";
import { buildScript } from "./sim/scripts";
import { generateVendors } from "./sim/vendors";
import type { Activity, AppState, Call, Callback, Run, RunLocation, Settings, Vendor, VendorStatus } from "./types";

export const STATE_VERSION = 3;

export const DEFAULT_SETTINGS: Settings = {
  company: process.env.NEXT_PUBLIC_COMPANY_NAME || "Commercial Auto Glass Co.",
  agentName: "Riley",
  callbackNumber: "(478) 555-0100",
  windowStart: 8,
  windowEnd: 17,
  weekdaysOnly: true,
  maxAttempts: 3,
  retryGapMin: 45,
  lines: 3,
  discloseAi: true,
  recordingNotice: true,
  leaveVoicemail: true,
};

export function emptyState(clock: number): AppState {
  return { version: STATE_VERSION, seq: 1, clock, speed: 6, paused: false, settings: { ...DEFAULT_SETTINGS }, runs: [], vendors: [], calls: [], callbacks: [], dnc: [], activity: [] };
}

/** Statuses after which the agent does nothing more for a vendor. */
export const TERMINAL: VendorStatus[] = ["found", "skipped", "completed", "partial", "not_a_fit", "declined", "unreachable", "wrong_number", "handoff"];
export const isTerminal = (s: VendorStatus) => TERMINAL.includes(s);
/** Vendors with an answer worth reviewing. */
export const hasResult = (v: Vendor) => v.status === "completed" || v.status === "partial" || v.status === "not_a_fit";
export const isLive = (c: Call) => c.endedAt == null;

const id = (s: AppState, prefix: string) => `${prefix}${s.seq++}`;

function log(s: AppState, a: Omit<Activity, "id" | "at">) {
  s.activity.unshift({ ...a, id: id(s, "a"), at: s.clock });
  if (s.activity.length > 200) s.activity.length = 200;
}

export interface NewRun {
  location: RunLocation;
  radiusMi: number;
  setId: string;
}

/** Search step: creates a draft run with the vendors found. Nothing is called yet. */
export function createRun(s: AppState, input: NewRun): Run {
  const set = getSet(input.setId);
  const run: Run = {
    id: id(s, "r"),
    name: `${set.id === "supplier" ? "Supplier stock check" : "Installer quotes"}, ${input.location.city}`,
    location: input.location,
    radiusMi: input.radiusMi,
    setId: set.id,
    job: jobLine(set, input.location.city),
    createdAt: s.clock,
    status: "draft",
    startedAt: null,
    completedAt: null,
    searchStats: { listings: 0, duplicates: 0, noPhone: 0 },
  };
  const found = generateVendors(run, set, () => id(s, "v"));
  run.searchStats = found.stats;
  s.runs.unshift(run);
  s.vendors.push(...found.vendors);
  log(s, { runId: run.id, vendorId: null, callId: null, tone: "accent", text: `Search near ${run.location.city}, ${run.location.state}: ${found.vendors.length} vendors with a phone number, ${found.stats.duplicates} duplicate listings merged.` });
  return run;
}

/** The reviewer approved the list: ticked vendors go into the queue. */
export function launchRun(s: AppState, runId: string) {
  const run = s.runs.find((r) => r.id === runId);
  if (!run || run.status !== "draft") return;
  const vendors = s.vendors.filter((v) => v.runId === runId);
  for (const v of vendors) v.status = v.selected ? "queued" : "skipped";
  run.status = "running";
  run.startedAt = s.clock;
  log(s, { runId, vendorId: null, callId: null, tone: "accent", text: `Run started: ${vendors.filter((v) => v.selected).length} vendors approved for calling.` });
}

export function setRunPaused(s: AppState, runId: string, paused: boolean) {
  const run = s.runs.find((r) => r.id === runId);
  if (!run || (run.status !== "running" && run.status !== "paused")) return;
  run.status = paused ? "paused" : "running";
}

function startCall(s: AppState, v: Vendor, direction: Call["direction"]): Call {
  const run = s.runs.find((r) => r.id === v.runId)!;
  if (direction === "outbound") v.attempts += 1;
  const script = buildScript({ vendor: v, run, set: getSet(run.setId), settings: s.settings, attempt: Math.max(1, v.attempts), direction, clock: s.clock });
  const ring = direction === "inbound" ? 0 : 4_000;
  const call: Call = {
    id: id(s, "c"),
    runId: v.runId,
    vendorId: v.id,
    direction,
    attempt: Math.max(1, v.attempts),
    startedAt: s.clock,
    turns: script.turns,
    shown: 0,
    nextTurnAt: s.clock + ring,
    endedAt: null,
    outcome: script.outcome,
    summary: script.summary,
    after: script.after,
  };
  s.calls.push(call);
  v.status = "dialing";
  v.nextActionAt = null;
  return call;
}

function openCallback(s: AppState, cb: Omit<Callback, "id" | "createdAt" | "status" | "resultCallId">) {
  s.callbacks.unshift({ ...cb, id: id(s, "k"), createdAt: s.clock, status: "open", resultCallId: null });
}

/** Retry later, or give up when the attempts are used. */
function retryOrGiveUp(s: AppState, v: Vendor, why: string) {
  if (v.attempts >= s.settings.maxAttempts) {
    v.status = "unreachable";
    v.nextActionAt = null;
    v.lastOutcome = `${why} ${v.attempts} attempts used.`;
    v.review = "flagged";
    log(s, { runId: v.runId, vendorId: v.id, callId: null, tone: "bad", text: `${v.name}: unreachable after ${v.attempts} attempts.` });
    return;
  }
  v.status = v.status === "voicemail_left" ? "voicemail_left" : "retry_scheduled";
  v.nextActionAt = nextWindowOpen(s.clock + s.settings.retryGapMin * 60_000, v.tz, s.settings);
  v.lastOutcome = `${why} Attempt ${v.attempts + 1} of ${s.settings.maxAttempts} at ${formatWhen(v.nextActionAt, s.clock, v.tz)}.`;
}

/** A call ended: write down what follows from it. */
function finalize(s: AppState, call: Call) {
  const v = s.vendors.find((x) => x.id === call.vendorId)!;
  call.endedAt = s.clock;
  const base = { runId: v.runId, vendorId: v.id, callId: call.id };
  // Whatever way the vendor was reached, an open callback for it is now answered.
  const answered = call.outcome === "completed" || call.outcome === "partial" || call.outcome === "not_a_fit" || call.outcome === "declined" || call.outcome === "handoff";
  for (const cb of s.callbacks) {
    if (cb.vendorId !== v.id || cb.status !== "open" || cb.kind === "handoff") continue;
    if (cb.resultCallId === call.id || answered) {
      cb.status = "done";
      cb.resultCallId = call.id;
    }
  }

  switch (call.outcome) {
    case "completed":
      v.status = "completed";
      v.lastOutcome = call.summary;
      log(s, { ...base, tone: "good", text: `${v.name}: ${call.direction === "inbound" ? "called back, " : ""}${call.summary}` });
      break;
    case "partial":
      v.status = "partial";
      v.review = "flagged";
      v.note = "Price pending: email the VIN to get a quote.";
      v.lastOutcome = call.summary;
      log(s, { ...base, tone: "warn", text: `${v.name}: ${call.summary}` });
      break;
    case "not_a_fit":
      v.status = "not_a_fit";
      v.lastOutcome = call.summary;
      v.note = `Recommends ${v.sim.referral}.`;
      log(s, { ...base, tone: "neutral", text: `${v.name}: ${call.summary}` });
      break;
    case "declined":
      v.status = "declined";
      v.lastOutcome = call.summary;
      if (!s.dnc.some((d) => d.phone === v.phone)) s.dnc.unshift({ phone: v.phone, name: v.name, at: s.clock });
      log(s, { ...base, tone: "bad", text: `${v.name}: asked not to be called again. Added to the do-not-call list.` });
      break;
    case "wrong_number":
      v.status = "wrong_number";
      v.lastOutcome = call.summary;
      v.review = "flagged";
      log(s, { ...base, tone: "bad", text: `${v.name}: ${call.summary}` });
      break;
    case "handoff":
      v.status = "handoff";
      v.review = "flagged";
      v.lastOutcome = call.summary;
      v.note = call.after.callbackNote ?? "";
      openCallback(s, { runId: v.runId, vendorId: v.id, kind: "handoff", note: call.after.callbackNote ?? "Wants to speak to a person.", dueAt: call.after.callbackAt ?? null, fromCallId: call.id, simInboundAt: null });
      log(s, { ...base, tone: "warn", text: `${v.name}: wants a person. Hand-off created.` });
      break;
    case "callback_requested": {
      const at = call.after.callbackAt ?? s.clock + 30 * 60_000;
      v.status = "callback_scheduled";
      v.nextActionAt = at;
      v.lastOutcome = call.summary;
      v.note = call.after.callbackNote ?? "";
      openCallback(s, { runId: v.runId, vendorId: v.id, kind: "scheduled", note: call.after.callbackNote ?? "", dueAt: at, fromCallId: call.id, simInboundAt: null });
      log(s, { ...base, tone: "accent", text: `${v.name}: callback booked for ${formatWhen(at, s.clock, v.tz)}.` });
      break;
    }
    case "voicemail":
      v.status = "voicemail_left";
      // One open "waiting for their call" per vendor, however many voicemails were left.
      if (!s.callbacks.some((cb) => cb.vendorId === v.id && cb.kind === "awaiting_inbound" && cb.status === "open"))
        openCallback(s, { runId: v.runId, vendorId: v.id, kind: "awaiting_inbound", note: `Voicemail left with reference ${v.ref}.`, dueAt: null, fromCallId: call.id, simInboundAt: call.after.inboundAt ?? null });
      retryOrGiveUp(s, v, `Voicemail left, ref ${v.ref}.`);
      log(s, { ...base, tone: "neutral", text: `${v.name}: voicemail left with reference ${v.ref}.` });
      break;
    case "no_answer":
      v.status = "retry_scheduled";
      retryOrGiveUp(s, v, "No answer.");
      if ((v.status as VendorStatus) !== "unreachable") log(s, { ...base, tone: "neutral", text: `${v.name}: no answer. ${v.lastOutcome.replace("No answer. ", "")}` });
      break;
  }
  // A vendor that gave up after voicemails has no one left to wait for.
  if ((v.status as VendorStatus) === "unreachable") for (const cb of s.callbacks) if (cb.vendorId === v.id && cb.status === "open" && cb.kind === "awaiting_inbound") cb.status = "missed";
}

function progressCalls(s: AppState) {
  for (const call of s.calls) {
    if (call.endedAt != null) continue;
    const v = s.vendors.find((x) => x.id === call.vendorId)!;
    while (call.endedAt == null && s.clock >= call.nextTurnAt) {
      if (call.shown >= call.turns.length) {
        finalize(s, call);
        break;
      }
      const turn = call.turns[call.shown];
      if (turn.who !== "system") v.status = "in_call";
      for (const f of turn.facts ?? []) v.answers[f.field] = { value: f.value, display: f.display, confidence: f.confidence, quote: turn.text, callId: call.id, turn: call.shown };
      call.shown += 1;
      call.nextTurnAt += turn.sec * 1000;
    }
  }
}

/** Vendors ring back after a voicemail. Inbound calls do not take an outbound line. */
function receiveInbound(s: AppState) {
  for (const cb of s.callbacks) {
    if (cb.kind !== "awaiting_inbound" || cb.status !== "open" || cb.simInboundAt == null || cb.simInboundAt > s.clock) continue;
    const v = s.vendors.find((x) => x.id === cb.vendorId);
    const run = s.runs.find((r) => r.id === cb.runId);
    if (!v || !run || run.status === "paused" || v.status === "dialing" || v.status === "in_call") continue;
    if (isTerminal(v.status)) {
      cb.simInboundAt = null;
      continue;
    }
    const call = startCall(s, v, "inbound");
    cb.resultCallId = call.id;
    cb.simInboundAt = null;
    log(s, { runId: v.runId, vendorId: v.id, callId: call.id, tone: "accent", text: `${v.name} is calling back (reference ${v.ref}). The agent picked up.` });
  }
}

const WAITING: VendorStatus[] = ["queued", "waiting_window", "retry_scheduled", "callback_scheduled", "voicemail_left"];

function schedule(s: AppState) {
  let free = s.settings.lines - s.calls.filter((c) => isLive(c) && c.direction === "outbound").length;
  for (const run of s.runs) {
    if (run.status !== "running") continue;
    const vendors = s.vendors.filter((v) => v.runId === run.id);
    // Booked callbacks first, then retries, then the fresh queue, each by how long it has waited.
    const order = (v: Vendor) => (v.status === "callback_scheduled" ? 0 : v.status === "queued" || v.status === "waiting_window" ? 2 : 1);
    const due = vendors.filter((v) => WAITING.includes(v.status) && (v.nextActionAt == null || v.nextActionAt <= s.clock)).sort((a, b) => order(a) - order(b) || (a.nextActionAt ?? 0) - (b.nextActionAt ?? 0));
    for (const v of due) {
      const why = blockReason(v, s.clock, s.settings, s.dnc);
      if (why === "do_not_call") {
        v.status = "declined";
        v.lastOutcome = "On the do-not-call list. Not dialled.";
        continue;
      }
      if (why === "max_attempts") {
        retryOrGiveUp(s, v, "No answer.");
        continue;
      }
      if (why === "outside_window") {
        const open = nextWindowOpen(s.clock, v.tz, s.settings);
        if (v.status === "queued") v.status = "waiting_window";
        if (v.nextActionAt !== open) {
          v.nextActionAt = open;
          v.lastOutcome = `Outside calling hours for ${v.city}. Next window: ${formatWhen(open, s.clock, v.tz)}.`;
        }
        continue;
      }
      if (free <= 0) break;
      const call = startCall(s, v, "outbound");
      for (const cb of s.callbacks) if (cb.vendorId === v.id && cb.kind === "scheduled" && cb.status === "open") cb.resultCallId = call.id;
      free -= 1;
    }
    if (vendors.every((v) => isTerminal(v.status)) && !s.calls.some((c) => c.runId === run.id && isLive(c))) {
      run.status = "completed";
      run.completedAt = s.clock;
      const done = vendors.filter(hasResult).length;
      log(s, { runId: run.id, vendorId: null, callId: null, tone: "good", text: `Run finished: ${done} of ${vendors.filter((v) => v.status !== "skipped").length} vendors gave answers. The table is ready for review.` });
    }
  }
}

/** True while something will still happen without a person doing anything. */
export function hasWork(s: AppState): boolean {
  return s.calls.some(isLive) || s.runs.some((r) => r.status === "running");
}

/** The next moment the scheduler has something to do while no call is on the line. Null: nothing waits. */
export function nextEventAt(s: AppState): number | null {
  if (s.calls.some(isLive)) return null;
  const running = new Set(s.runs.filter((r) => r.status === "running").map((r) => r.id));
  const times: number[] = [];
  for (const v of s.vendors) if (running.has(v.runId) && WAITING.includes(v.status) && v.nextActionAt != null && v.nextActionAt > s.clock) times.push(v.nextActionAt);
  for (const cb of s.callbacks) if (running.has(cb.runId) && cb.status === "open" && cb.simInboundAt != null && cb.simInboundAt > s.clock) times.push(cb.simInboundAt);
  return times.length ? Math.min(...times) : null;
}

/** Move the demo clock forward and do everything that became due. Mutates `s`. */
export function advance(s: AppState, ms: number) {
  if (ms <= 0) return;
  // Small steps, so a long jump still plays calls turn by turn and in order.
  let left = ms;
  while (left > 0) {
    const step = Math.min(left, 1000);
    s.clock += step;
    left -= step;
    progressCalls(s);
    receiveInbound(s);
    schedule(s);
  }
}

/** Jump to the next waiting event (a retry, a booked callback, a vendor ringing back). */
export function skipAhead(s: AppState): boolean {
  const at = nextEventAt(s);
  if (at == null) return false;
  s.clock = at - 1;
  advance(s, 1);
  return true;
}

/** Run everything to the end, for seeding and for tests. */
export function runToEnd(s: AppState, runId: string, maxSteps = 5000) {
  for (let i = 0; i < maxSteps; i++) {
    const run = s.runs.find((r) => r.id === runId);
    if (!run || run.status !== "running") return;
    if (s.calls.some(isLive)) advance(s, 5_000);
    else if (!skipAhead(s)) advance(s, 5_000);
  }
}

// Review actions, taken by a person.

export function setReview(s: AppState, vendorId: string, review: Vendor["review"]) {
  const v = s.vendors.find((x) => x.id === vendorId);
  if (v) v.review = review;
}

export function editAnswer(s: AppState, vendorId: string, field: string, display: string) {
  const v = s.vendors.find((x) => x.id === vendorId);
  if (!v) return;
  const prev = v.answers[field];
  const num = Number(display.replace(/[^0-9.]/g, ""));
  v.answers[field] = { value: prev && typeof prev.value === "number" && !Number.isNaN(num) ? num : display, display, confidence: 1, quote: prev?.quote ?? "", callId: prev?.callId ?? "", turn: prev?.turn ?? 0, edited: true };
}

export function closeCallback(s: AppState, callbackId: string, status: "done" | "cancelled") {
  const cb = s.callbacks.find((x) => x.id === callbackId);
  if (!cb || cb.status !== "open") return;
  cb.status = status;
  if (cb.kind === "scheduled" && status === "cancelled") {
    const v = s.vendors.find((x) => x.id === cb.vendorId);
    if (v && v.status === "callback_scheduled") {
      v.status = "unreachable";
      v.nextActionAt = null;
      v.lastOutcome = "Callback cancelled by a reviewer.";
    }
  }
}

/** Put a vendor back in the queue for one more call, e.g. after a reviewer flags an answer. */
export function recall(s: AppState, vendorId: string) {
  const v = s.vendors.find((x) => x.id === vendorId);
  const run = v && s.runs.find((r) => r.id === v.runId);
  if (!v || !run || s.dnc.some((d) => d.phone === v.phone)) return;
  v.status = "queued";
  v.attempts = Math.min(v.attempts, s.settings.maxAttempts - 1);
  v.nextActionAt = null;
  // The second call reaches someone who can answer.
  if (v.sim.persona !== "answers") v.sim = { ...v.sim, persona: "answers" };
  if (run.status === "completed") {
    run.status = "running";
    run.completedAt = null;
  }
  log(s, { runId: v.runId, vendorId: v.id, callId: null, tone: "accent", text: `${v.name}: queued for another call by a reviewer.` });
}
