// Shared types for the whole app: the engine, the demo simulator and the pages.

export type FieldType = "bool" | "money" | "days" | "text";

/** One thing the agent has to find out on a call. It becomes one column in the review table. */
export interface FieldDef {
  id: string;
  /** Column title in the review table. */
  label: string;
  type: FieldType;
  /** What the agent says to ask for it. */
  question: string;
  /** One line for the person reviewing: what a good answer looks like. */
  help: string;
}

/** Something the job needs from a vendor. A run switches each one on or off. */
export interface Requirement {
  id: string;
  label: string;
  /** Column-width name for the same thing, e.g. "On site". */
  short: string;
  /** Always on: without it the vendor cannot do the job at all. */
  locked?: boolean;
  defaultOn: boolean;
}

/** What decides the order of the shortlist. */
export type Priority = "balanced" | "price" | "speed";

export interface QuestionSet {
  id: string;
  name: string;
  /** Start of a run's name, before the city, e.g. "Installer quotes". */
  runName: string;
  description: string;
  /** How the agent leads into the job on a call, e.g. "We have a job coming up". */
  lead: string;
  /** What a vendor asks for before it will name a price, e.g. "the VIN", and why. */
  priceNeeds: { what: string; why: string };
  /** One unit of the job, e.g. "windshield". */
  unit: string;
  requirements: Requirement[];
  /** How many vendors that can do the job are enough. 0: call everyone. */
  defaultTarget: number;
  /** What kind of business is searched for, e.g. "auto glass installer". */
  vendorType: string;
  /** Search phrase sent to the places provider, before the location. */
  searchQuery: string;
  /** The job the agent describes on the call. {city}, {qty} and {s} (plural ending) are filled in per run. */
  job: string;
  fields: FieldDef[];
}

/** A value the agent took from a call, with the words it came from. */
export interface Answer {
  value: string | number | boolean | null;
  display: string;
  /** 0 to 1. Under 0.7 the cell is marked for a person to check. */
  confidence: number;
  /** The vendor's own words. */
  quote: string;
  callId: string;
  turn: number;
  /** Set when a person corrected the value in review. */
  edited?: boolean;
}

export type VendorStatus =
  | "found" // in the search results, not approved for calling yet
  | "skipped" // left out by the reviewer before launch
  | "queued"
  | "waiting_window" // outside the calling hours in the vendor's own timezone
  | "dialing"
  | "in_call"
  | "voicemail_left"
  | "callback_scheduled" // the vendor asked to be called at a set time
  | "retry_scheduled"
  | "completed"
  | "partial"
  | "not_a_fit"
  | "declined"
  | "unreachable"
  | "wrong_number"
  | "handoff" // the vendor wants a person
  | "held"; // not called: enough vendors already qualify

export type Persona =
  | "answers"
  | "gatekeeper"
  | "ivr"
  | "voicemail"
  | "call_back_later"
  | "no_answer"
  | "partial"
  | "not_a_fit"
  | "declines"
  | "wrong_number"
  | "wants_human";

/** What a vendor would say for one field. Only the simulator reads it. */
export interface Truth {
  value: string | number | boolean | null;
  display: string;
  say: string;
  confidence: number;
}

/** Hidden behaviour of a demo vendor. Real vendors do not have it. */
export interface VendorSim {
  persona: Persona;
  seed: number;
  truth: Record<string, Truth>;
  /** First name of whoever picks up. */
  greeter: string;
  /** Name and role of the person who can answer. */
  contact: string;
  /** A nearby vendor this one recommends when it is not a fit. */
  referral: string;
  /** After a missed first call this vendor is reached: it rings back after a voicemail, or picks up the next attempt. */
  reachable: boolean;
}

export type ReviewState = "pending" | "approved" | "flagged";

/** When a shop is open, from its listing. Hours are local, 24 h, minutes as a fraction. */
export interface Hours {
  from: number;
  to: number;
  sat: boolean;
}

/** What an earlier run found out about the same vendor. */
export interface Known {
  runId: string;
  runName: string;
  at: number;
  status: VendorStatus;
  line: string;
  /** Left unticked in the new list because of it (wrong number, not a fit for the same job). */
  skip: boolean;
}

export interface Vendor {
  id: string;
  runId: string;
  name: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  tz: string;
  distanceMi: number;
  /** Compass bearing from the search centre, for the map. */
  bearing: number;
  rating: number;
  reviews: number;
  hours: string;
  open: Hours;
  /** Where the listing came from. */
  source: string;
  /** 0 to 100: how well the listing matches the search. */
  match: number;
  matchNote: string;
  selected: boolean;
  status: VendorStatus;
  attempts: number;
  /** When the scheduler touches this vendor next (retry, callback, window opening). */
  nextActionAt: number | null;
  answers: Record<string, Answer>;
  review: ReviewState;
  /** Note from the agent or the reviewer. */
  note: string;
  /** One line on the last call, e.g. "Voicemail left, ref MAC-104". */
  lastOutcome: string;
  /** Reference the agent leaves on voicemail so a callback can be matched. */
  ref: string;
  known: Known | null;
  /** Other vendors on this run that recommended this one on a call. */
  referredBy: string[];
  sim: VendorSim;
}

export interface Turn {
  who: "agent" | "vendor" | "system";
  text: string;
  /** Seconds this turn takes on the line. */
  sec: number;
  facts?: { field: string; value: Answer["value"]; display: string; confidence: number }[];
}

export type CallOutcome =
  | "completed"
  | "partial"
  | "voicemail"
  | "no_answer"
  | "callback_requested"
  | "not_a_fit"
  | "declined"
  | "wrong_number"
  | "handoff";

export interface Call {
  id: string;
  runId: string;
  vendorId: string;
  direction: "outbound" | "inbound";
  attempt: number;
  startedAt: number;
  turns: Turn[];
  /** How many turns have happened so far. */
  shown: number;
  nextTurnAt: number;
  endedAt: number | null;
  outcome: CallOutcome;
  summary: string;
  /** What follows the call, decided by the script. */
  after: {
    /** When the vendor asked to be called again, or when a person should call (handoff). */
    callbackAt?: number;
    callbackNote?: string;
    /** Demo only: when the vendor rings back after a voicemail. Null: never. */
    inboundAt?: number | null;
  };
}

export type CallbackKind = "scheduled" | "awaiting_inbound" | "handoff";

export interface Callback {
  id: string;
  runId: string;
  vendorId: string;
  kind: CallbackKind;
  note: string;
  createdAt: number;
  /** When the agent calls (scheduled) or a person should (handoff). */
  dueAt: number | null;
  status: "open" | "done" | "missed" | "cancelled";
  fromCallId: string;
  resultCallId: string | null;
  /** Demo only: when the vendor rings back. */
  simInboundAt: number | null;
}

export interface RunLocation {
  city: string;
  state: string;
  tz: string;
  areaCode: string;
}

export interface Run {
  id: string;
  name: string;
  location: RunLocation;
  radiusMi: number;
  setId: string;
  job: string;
  /** How many units the job is for. */
  qty: number;
  /** Ids of the requirements switched on for this run. */
  needs: string[];
  /** Ceiling per unit, or null for none. */
  maxPrice: number | null;
  /** Latest acceptable start or delivery, in working days, or null for none. */
  maxDays: number | null;
  /** Stop calling once this many vendors qualify. 0: call everyone. */
  target: number;
  priority: Priority;
  /** When the target was reached and the vendors still waiting were held. Null: not reached. */
  stoppedAt: number | null;
  createdAt: number;
  status: "draft" | "running" | "paused" | "completed";
  startedAt: number | null;
  completedAt: number | null;
  /** Listings merged or dropped by the search step, for the summary line. */
  searchStats: { listings: number; duplicates: number; noPhone: number; /** Real listings beyond the radius. */ outside?: number };
  /** The vendors are real listings. The demo never dials them, so the run stays at the approval step. */
  live?: boolean;
}

export interface Settings {
  company: string;
  agentName: string;
  callbackNumber: string;
  /** Local hour in the vendor's timezone, 24 h. */
  windowStart: number;
  windowEnd: number;
  weekdaysOnly: boolean;
  maxAttempts: number;
  retryGapMin: number;
  /** Outbound calls at the same time. */
  lines: number;
  discloseAi: boolean;
  recordingNotice: boolean;
  leaveVoicemail: boolean;
}

export interface Activity {
  id: string;
  at: number;
  runId: string;
  vendorId: string | null;
  callId: string | null;
  tone: "good" | "warn" | "bad" | "neutral" | "accent";
  text: string;
}

export interface AppState {
  version: number;
  seq: number;
  /** Demo clock, epoch ms. Real time while a call is on the line, and waits between calls are skipped. */
  clock: number;
  /** Demo seconds per real second while a call is on the line. 1 is real time. */
  speed: number;
  paused: boolean;
  settings: Settings;
  runs: Run[];
  vendors: Vendor[];
  calls: Call[];
  callbacks: Callback[];
  /** Numbers that asked not to be called again. Checked before every dial. */
  dnc: { phone: string; name: string; at: number }[];
  activity: Activity[];
}
