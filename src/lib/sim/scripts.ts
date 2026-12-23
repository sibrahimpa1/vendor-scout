// Demo calls: what the agent and a made-up vendor say, turn by turn. The agent's side follows the
// same order a live call would (disclosure, the job, one question per field, a read-back).
// The vendor's side comes from the vendor's hidden persona and answers.

import { fill } from "../question-sets";
import { between, mulberry32, pick } from "../rng";
import { formatWhen, nextWindowOpen, shopWindow } from "../rules";
import type { Call, CallOutcome, QuestionSet, Run, Settings, Turn, Vendor } from "../types";

export interface Script {
  turns: Turn[];
  outcome: CallOutcome;
  summary: string;
  after: Call["after"];
}

interface Args {
  vendor: Vendor;
  run: Run;
  set: QuestionSet;
  settings: Settings;
  /** 1 for the first dial. */
  attempt: number;
  direction: "outbound" | "inbound";
  clock: number;
}

const QUARTER = 15 * 60_000;

/** The company name inside a sentence: "Acme Co." would otherwise end in two periods. */
const co = (s: Settings) => s.company.replace(/\.$/, "");

const sec = (text: string) => Math.max(2, Math.round(text.split(/\s+/).length / 2.7));
const agent = (text: string): Turn => ({ who: "agent", text, sec: sec(text) });
const vendor = (text: string, facts?: Turn["facts"]): Turn => ({ who: "vendor", text, sec: sec(text), facts });
const system = (text: string, s = 3): Turn => ({ who: "system", text, sec: s });

function intro(a: Args, short = false): string {
  const { settings: s, run } = a;
  const who = `this is ${s.agentName}${s.discloseAi ? ", an AI assistant" : ""} calling for ${co(s)}`;
  const rec = s.recordingNotice ? " This call may be recorded." : "";
  if (short) return `Hi, ${who}.${rec}`;
  return `Hi, ${who}.${rec} ${a.set.lead}: ${run.job}. Do you have two minutes for a few questions?`;
}

/** The question-and-answer part. `skip` leaves a field unanswered (the vendor cannot say). */
function qa(a: Args, turns: Turn[], opts: { stopAfterNo?: string; unknown?: string } = {}): { answered: string[]; stopped: boolean } {
  const { vendor: v, set } = a;
  const answered: string[] = [];
  for (const f of set.fields) {
    const t = v.sim.truth[f.id];
    if (!t) continue;
    turns.push(agent(fill(f.question, { qty: a.run.qty, city: a.run.location.city })));
    if (opts.unknown === f.id) {
      turns.push(vendor(`I can't quote that off the top of my head. I'd need ${set.priceNeeds.what} ${set.priceNeeds.why}. Email it over and I'll send a number back.`));
      turns.push(agent(`Understood. Our team will email ${set.priceNeeds.what} today.`));
      continue;
    }
    turns.push(vendor(t.say, [{ field: f.id, value: t.value, display: t.display, confidence: t.confidence }]));
    answered.push(f.id);
    if (opts.stopAfterNo === f.id) return { answered, stopped: true };
  }
  return { answered, stopped: false };
}

function readBack(a: Args, answered: string[]): string {
  const parts = a.set.fields
    .filter((f) => answered.includes(f.id) && f.id !== "contact")
    .map((f) => `${f.label.toLowerCase()}: ${a.vendor.sim.truth[f.id].display.toLowerCase()}`);
  return `Let me read that back. ${parts.join("; ")}. Did I get that right?`;
}

function closeFull(a: Args, turns: Turn[], answered: string[]) {
  turns.push(agent(readBack(a, answered)));
  turns.push(vendor(pick(mulberry32(a.vendor.sim.seed + 9), ["Yep, that's right.", "That's it.", "You got it."])));
  turns.push(agent(`Thank you. Someone from ${co(a.settings)} will follow up by email if we go ahead. Have a good day.`));
}

function summaryOf(a: Args, answered: string[]): string {
  const t = a.vendor.sim.truth;
  const bits: string[] = [];
  if (answered.includes("price")) bits.push(`${t.price.display} per ${a.set.unit}`);
  if (answered.includes("availability")) bits.push(`${a.set.id === "partner" ? "notice" : "start"}: ${t.availability.display.toLowerCase()}`);
  if (answered.includes("stock")) bits.push(`stock: ${t.stock.display.toLowerCase()}`);
  if (answered.includes("lead") && t.lead.value !== 0) bits.push(`rest in ${t.lead.display}`);
  return bits.join(", ");
}

/** A full conversation where the person on the line answers everything. */
function fullCall(a: Args, turns: Turn[], unknown?: string): Script {
  const { answered } = qa(a, turns, { unknown });
  if (unknown) {
    turns.push(agent(`Thanks. I have the rest. Someone from ${co(a.settings)} will send ${a.set.priceNeeds.what} over. Have a good day.`));
    return { turns, outcome: "partial", summary: `Answered ${answered.length} of ${a.set.fields.length}. Price is missing: wants ${a.set.priceNeeds.what} by email before quoting.`, after: {} };
  }
  closeFull(a, turns, answered);
  return { turns, outcome: "completed", summary: `All ${answered.length} answers collected. ${summaryOf(a, answered)}.`, after: {} };
}

/** When the vendor asks for a later call: the next quarter hour inside calling hours and the shop's own hours. */
function callbackTime(a: Args, inMin: number): number {
  const raw = Math.ceil((a.clock + inMin * 60_000) / QUARTER) * QUARTER;
  const open = nextWindowOpen(raw, a.vendor.tz, shopWindow(a.settings, a.vendor.open));
  // Pushed to the next opening: give the shop half an hour to get in.
  return open === raw ? raw : open + 30 * 60_000;
}

export function buildScript(a: Args): Script {
  const { vendor: v, settings: s, attempt, direction } = a;
  const rng = mulberry32(v.sim.seed + attempt * 101 + (direction === "inbound" ? 7 : 0));
  const contactFirst = v.sim.contact.split(" ")[0];
  const turns: Turn[] = [];

  // The vendor rings back after a voicemail: the reference matches the call to its run.
  if (direction === "inbound") {
    turns.push(system(`Incoming call to ${s.callbackNumber}. Caller ID matches ${v.name}.`, 2));
    turns.push(vendor(`Hi, this is ${v.sim.greeter} at ${v.name}. I had a voicemail from this number, reference ${v.ref}.`));
    turns.push(agent(`Thanks for calling back, ${v.sim.greeter}. I'm ${s.agentName}${s.discloseAi ? ", an AI assistant" : ""} with ${co(s)}.${s.recordingNotice ? " This call may be recorded." : ""} I have it here: ${a.run.job}. Can I ask a few quick questions?`));
    turns.push(vendor("Sure, go ahead."));
    return fullCall(a, turns);
  }

  const persona = v.sim.persona;
  const greet = () => turns.push(vendor(pick(rng, [`${v.name}, this is ${v.sim.greeter}.`, `Thanks for calling ${v.name}. ${v.sim.greeter} speaking.`, `${v.name}.`])));

  // Later attempts on a vendor that asked for a call back: ask for the person by name.
  if (persona === "call_back_later" && attempt > 1) {
    greet();
    turns.push(agent(`${intro(a, true)} I called earlier and was asked to try ${contactFirst} around now. Is ${contactFirst} available?`));
    turns.push(vendor("Yeah, hold on."));
    turns.push(system("On hold", 14));
    turns.push(vendor(`This is ${contactFirst}.`));
    turns.push(agent(`Thanks for taking the call, ${contactFirst}. ${a.set.lead}: ${a.run.job}. A few quick questions.`));
    turns.push(vendor("Go ahead."));
    return fullCall(a, turns);
  }

  // Nobody picked up the first time: a reachable vendor picks up the next attempt.
  const reachedLater = attempt > 1 && (persona === "no_answer" || persona === "voicemail") && v.sim.reachable;

  if (persona === "wrong_number") {
    if (rng() < 0.5) {
      turns.push(system("The number is disconnected or no longer in service.", 6));
      return { turns, outcome: "wrong_number", summary: "Number is disconnected. The listing is out of date.", after: {} };
    }
    turns.push(vendor("Hello?"));
    turns.push(agent(intro(a, true) + ` Is this ${v.name}?`));
    turns.push(vendor("No, you've got the wrong number. This is a private line."));
    turns.push(agent("Sorry to bother you. I'll correct our records. Goodbye."));
    return { turns, outcome: "wrong_number", summary: "Wrong number: a private line. The listing is out of date.", after: {} };
  }

  if ((persona === "no_answer" || persona === "voicemail") && !reachedLater) {
    if (persona === "no_answer" || !s.leaveVoicemail) {
      turns.push(system(persona === "no_answer" ? "No answer after 30 seconds." : "Voicemail reached. No message left (voicemail is off in the calling rules).", 30));
      return { turns, outcome: "no_answer", summary: "No answer.", after: {} };
    }
    // One message is enough: a second voicemail on the same job reads as pestering.
    if (attempt > 1) {
      turns.push(system("Voicemail again. No second message left: the first one has the reference.", 22));
      return { turns, outcome: "no_answer", summary: "Voicemail again. No second message left.", after: {} };
    }
    turns.push(system("Rang 5 times. Voicemail greeting detected.", 24));
    turns.push(agent(`Hello, this is ${s.agentName}${s.discloseAi ? ", an AI assistant" : ""} calling for ${co(s)} about ${a.set.id === "partner" ? "subcontract work" : "a job"}: ${a.run.job}. We'd like your availability and pricing. Please call us back at ${s.callbackNumber} and mention reference ${v.ref}. Again, ${s.callbackNumber}, reference ${v.ref}. Thank you.`));
    // Some vendors ring back, between ten and forty minutes after the first message.
    const inboundAt = attempt === 1 && v.sim.reachable ? a.clock + between(rng, 10, 40) * 60_000 : null;
    return { turns, outcome: "voicemail", summary: `Voicemail left with reference ${v.ref}.`, after: { inboundAt } };
  }

  if (persona === "ivr") {
    turns.push(system('Automated menu: "For retail customers, press 1. For commercial and fleet accounts, press 2."', 7));
    turns.push(system("The agent pressed 2.", 2));
    turns.push(vendor(`Commercial desk, this is ${contactFirst}.`));
  } else {
    greet();
  }

  turns.push(agent(intro(a)));

  if (persona === "declines") {
    turns.push(vendor("No. We're not interested, and please take us off your list."));
    turns.push(agent("Understood. I've marked this number so we don't call again. Sorry for the interruption."));
    return { turns, outcome: "declined", summary: "Asked not to be called again. Number added to the do-not-call list.", after: {} };
  }

  if (persona === "wants_human") {
    turns.push(vendor("Is this a robot? I'd rather talk to a real person about pricing."));
    const at = callbackTime(a, between(rng, 40, 120));
    const when = formatWhen(at, a.clock, v.tz);
    turns.push(agent(`${s.discloseAi ? "I am an AI assistant, yes." : "I understand."} I can have someone from the team call you. Would ${when} work?`));
    turns.push(vendor(`That's fine. Ask for ${contactFirst}.`));
    turns.push(agent(`Done. Someone from ${co(s)} will call ${contactFirst} at ${when}. Thank you.`));
    return { turns, outcome: "handoff", summary: `Wants to speak to a person. Asked for a call to ${contactFirst} at ${when}.`, after: { callbackAt: at, callbackNote: `A person should call ${contactFirst} at ${when}. They would not give pricing to the assistant.` } };
  }

  if (persona === "call_back_later") {
    const at = callbackTime(a, between(rng, 20, 55));
    const when = formatWhen(at, a.clock, v.tz);
    turns.push(vendor(`${contactFirst} handles the commercial quotes and is out on a job right now. Can you try back around ${when}?`));
    turns.push(agent(`No problem. I'll call back at ${when} and ask for ${contactFirst}. Thank you.`));
    turns.push(vendor("Sounds good."));
    return { turns, outcome: "callback_requested", summary: `Asked to call back at ${when} and ask for ${contactFirst}.`, after: { callbackAt: at, callbackNote: `Ask for ${contactFirst}, who handles commercial quotes.` } };
  }

  if (persona === "gatekeeper") {
    turns.push(vendor(`You'll want ${contactFirst} for that. Let me transfer you.`));
    turns.push(system("Transferred. On hold.", 16));
    turns.push(vendor(`This is ${contactFirst}.`));
    turns.push(agent(`Hi ${contactFirst}. ${intro(a, true).replace(/^Hi, t/, "T")} ${a.set.lead}: ${a.run.job}. A few quick questions.`));
    turns.push(vendor("Okay, shoot."));
    return fullCall(a, turns);
  }

  turns.push(vendor(pick(rng, ["Sure, go ahead.", "Yeah, I've got a minute.", "Okay, what do you need?"])));

  if (persona === "not_a_fit") {
    const first = a.set.fields[0].id;
    qa(a, turns, { stopAfterNo: first });
    turns.push(agent("Understood, thank you. Is there anyone nearby you'd recommend for this?"));
    turns.push(vendor(`Try ${v.sim.referral}. They do that kind of work.`));
    turns.push(agent("I appreciate it. Have a good day."));
    return { turns, outcome: "not_a_fit", summary: `Not a fit: ${v.sim.truth[first].display.toLowerCase()}. Recommends ${v.sim.referral}.`, after: {} };
  }

  return fullCall(a, turns, persona === "partial" ? "price" : undefined);
}
