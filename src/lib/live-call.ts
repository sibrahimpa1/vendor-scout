// A real conversation with the voice agent, held in the browser. The agent reports each answer
// through a tool call while it talks; these functions turn those calls into the same answers the
// review table holds, and judge them with the same checks a run uses. Everything the agent sends
// is model output, so every value is read defensively.

import { createRun, emptyState } from "./engine";
import { METROS } from "./geo";
import { getSet } from "./question-sets";
import { assess, leadDays, quote, type Assessment, type Quote } from "./scout";
import type { Answer, CallOutcome, FieldDef, QuestionSet, Run, Vendor } from "./types";

/** The question set the agent's script follows. Its prompt in ElevenLabs asks the same questions. */
export const LIVE_SET_ID = "installer";

const SURE = 0.92;
const UNSURE = 0.55;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/** True when the vendor's words hold other numbers but not this one: the agent may have misheard. */
function numberMissing(n: number, said: string): boolean {
  const found = said.replace(/,/g, "").match(/\d+(\.\d+)?/g);
  return !!found && !found.some((x) => Number(x) === n);
}

/** One record_answer call from the agent as a table answer, or null when it cannot be used. */
export function toAnswer(field: FieldDef, raw: unknown, turn: number): Answer | null {
  if (typeof raw !== "object" || raw === null) return null;
  const p = raw as Record<string, unknown>;
  const display = text(p.display, 90);
  const said = text(p.quote, 260);
  const given = typeof p.value === "number" ? String(p.value) : text(p.value, 90);
  if (!display && !given) return null;

  let value: Answer["value"];
  let confidence = p.sure === false ? UNSURE : SURE;
  if (field.type === "bool") {
    value = /^(yes|true|y)\b/i.test(given) ? true : /^(no|false|n)\b/i.test(given) ? false : null;
    if (value === null) confidence = UNSURE;
  } else if (field.type === "money" || field.type === "days") {
    const n = Number(given.replace(/[^0-9.]/g, ""));
    value = given.replace(/[^0-9]/g, "") && Number.isFinite(n) ? n : null;
    // A price is only firm when the number is in the vendor's own words.
    if (value === null || (field.type === "money" && numberMissing(value, said))) confidence = UNSURE;
  } else {
    value = display || given;
  }
  return { value, display: display || given, confidence, quote: said, callId: "", turn };
}

const OUTCOMES: CallOutcome[] = ["completed", "partial", "not_a_fit", "callback_requested", "handoff", "declined"];

/** One record_outcome call from the agent. */
export function toOutcome(raw: unknown): { outcome: CallOutcome; note: string } | null {
  if (typeof raw !== "object" || raw === null) return null;
  const p = raw as Record<string, unknown>;
  const outcome = OUTCOMES.find((o) => o === p.outcome);
  return outcome ? { outcome, note: text(p.note, 240) } : null;
}

export interface LiveFit {
  run: Run;
  set: QuestionSet;
  a: Assessment;
  quote: Quote | null;
  days: number | null;
}

let template: { run: Run; vendor: Vendor } | null = null;

/** The answers so far, checked against the job the agent describes: the same checks a run uses. */
export function liveFit(answers: Record<string, Answer>): LiveFit {
  if (!template) {
    const s = emptyState(0);
    const run = createRun(s, { location: METROS.find((m) => m.city === "Macon") ?? METROS[0], radiusMi: 40, setId: LIVE_SET_ID });
    template = { run, vendor: s.vendors.find((v) => v.runId === run.id)! };
  }
  const set = getSet(LIVE_SET_ID);
  const vendor: Vendor = { ...template.vendor, name: "Your shop", answers, status: "completed", review: "pending", referredBy: [] };
  return { run: template.run, set, a: assess(vendor, template.run, set, { median: null, count: 0 }), quote: quote(vendor, template.run), days: leadDays(vendor, set)?.days ?? null };
}
