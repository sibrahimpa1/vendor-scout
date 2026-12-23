// The proposal behind this demo: phases, hours, what is needed, and a cost model.
// Every number on the Plan page comes from here, so there is one place to change them.

export const AUTHOR = "Senka Ibrahimpašić";
export const HOURLY_RATE = 35;
export const PRICES_CHECKED = "December 2026";

export interface Phase {
  when: string;
  title: string;
  hours: number;
  goal: string;
  items: string[];
  done: string;
}

export const PHASES: Phase[] = [
  {
    when: "Days 1 to 2",
    title: "Agree the calls",
    hours: 10,
    goal: "Decide exactly who is called and what is asked, and start the things that take days to approve.",
    items: [
      "Which vendors: installers, glass suppliers, mobile technicians, and which to leave out",
      "The question list, and what counts as a usable answer for each",
      "Accounts in your company's name, and the phone number registration so calls are not marked as spam",
      "The opening line, the voice, and the disclosure and recording wording for your counsel to confirm",
    ],
    done: "A one-page call script you have approved.",
  },
  {
    when: "Week 1",
    title: "Search and the first real calls",
    hours: 34,
    goal: "One vendor search and one real phone call, from the search to the hang-up.",
    items: [
      "Database and sign-in for your team",
      "Vendor search on Google Places: merge duplicates, drop listings without a phone, score the match, bring along what earlier searches learned",
      "The approval screen: nobody is called until a person ticks the list",
      "The voice agent with the approved script, calling our own test numbers",
      "Every call stored with its transcript and recording",
    ],
    done: "You search a city, approve three test numbers, and listen to the agent call them.",
  },
  {
    when: "Week 2",
    title: "Many vendors, and callbacks",
    hours: 36,
    goal: "The agent works a whole list by itself, including the vendors that do not pick up.",
    items: [
      "Several calls at once, inside calling hours in the vendor's own timezone and each shop's opening hours",
      "Voicemail detected, a message left with the callback number and a reference",
      "The callback number answered by the agent, and the caller matched to the right run",
      "Callbacks booked for the time the vendor asked, retries with a cap, and hand-off to a person",
      "Each transcript turned into table values, each with the vendor's words and a confidence mark",
      "Each vendor checked against what the job needs, and the calls stopped once enough of them qualify",
      "Do-not-call list enforced before every dial",
    ],
    done: "A run of 20 test and friendly numbers finishes with a filled table and no manual step.",
  },
  {
    when: "Week 3",
    title: "Review, pilot and handover",
    hours: 30,
    goal: "Real vendors in one market, and your team using the table.",
    items: [
      "The ranked shortlist and the review table: approve, correct, flag, export to a spreadsheet",
      "Pilot in one market with 25 to 40 real vendors, in two or three batches",
      "Script and question changes from what the real calls show",
      "Alerts for failed calls and a cost view per run",
      "A short runbook, and a walkthrough with your team",
    ],
    done: "A reviewed table from real vendors, and the numbers: reach rate, cost per vendor, time saved.",
  },
];

export const BUILD_HOURS = PHASES.reduce((n, p) => n + p.hours, 0);
export const BUILD_COST = BUILD_HOURS * HOURLY_RATE;
/** The scope is clear. Real phone calls always surprise a little, so the estimate is a range. */
export const BUILD_RANGE = { low: 100, high: 125 };

export interface Tool {
  name: string;
  job: string;
  price: string;
  note?: string;
}

/** List prices read from each vendor's own pricing page. */
export const TOOLS: Tool[] = [
  { name: "ElevenLabs Agents", job: "The voice on the phone: listens, speaks, follows the script, detects voicemail", price: "$0.08 per call minute, plus the model used during the call, billed by token: about 2 cents a minute by my estimate. Plans from $22 a month with 275 minutes included", note: "Sits behind one adapter, so Vapi or Retell can replace it without touching the rest." },
  { name: "Twilio", job: "The phone number, outgoing and incoming calls, recordings", price: "$1.15 a month for the number, $0.014 a minute out, $0.0085 a minute in, $0.0075 per voicemail check" },
  { name: "Google Places API", job: "Finds businesses near the location with phone, hours and rating", price: "1,000 searches a month free, then $35 per 1,000", note: "One run is one to three searches." },
  { name: "Claude API", job: "Turns each transcript into table values, with the vendor's words for each", price: "2 to 3 cents per call" },
  { name: "Supabase (Postgres)", job: "Runs, vendors, calls, transcripts, the do-not-call list, user accounts", price: "The free plan covers the pilot. Pro is $25 a month, and the free plan pauses a project after a week without use" },
  { name: "Vercel and GitHub", job: "Hosts the dashboard and the code, in your accounts", price: "$20 a month for one developer seat on Vercel Pro, with $20 of usage included" },
];

export const NEEDS: { title: string; detail: string }[] = [
  { title: "Accounts in your company's name", detail: "Twilio, ElevenLabs, Google Cloud, Anthropic, Supabase and Vercel, with your billing. You own the numbers, the recordings and the data from day one." },
  { title: "Phone number registration", detail: "Twilio asks for business details before calls show your name instead of a spam warning. It takes several days, so it starts on day one." },
  { title: "The questions and one sample job", detail: "What you ask a vendor today, and what a good answer looks like. Half an hour with whoever makes these calls now." },
  { title: "Vendors you already know", detail: "Who to leave out, who never to call, and any preferred vendors to call first." },
  { title: "A reviewer during the pilot", detail: "One person, 20 to 30 minutes a day in week 3, to check the table and tell me what the agent got wrong." },
  { title: "A yes from your counsel", detail: "On the disclosure and recording wording, and on calling mobile numbers. The agent's guardrails are built in. The legal call is yours." },
];

/** What a call costs to run, in dollars, from the list prices above. */
export const UNIT = {
  voicePerMin: 0.08,
  phoneOutPerMin: 0.014,
  recordingPerMin: 0.0025,
  llmPerMin: 0.02,
  voicemailCheckPerCall: 0.0075,
  extractionPerCall: 0.025,
  numberPerMonth: 1.15,
  hostingPerMonth: 20,
  /** Supabase Pro. The pilot runs on the free plan. */
  databasePerMonth: 25,
  /** ElevenLabs plans: monthly price and the minutes it includes. */
  voicePlans: [
    { name: "Creator", price: 22, minutes: 275 },
    { name: "Pro", price: 99, minutes: 1238 },
    { name: "Scale", price: 299, minutes: 3738 },
  ],
  /** From the demo's own runs: most vendors need more than one call, and many calls are short. */
  callsPerVendor: 1.6,
  minutesPerCall: 1.4,
};

export const PER_MINUTE = UNIT.voicePerMin + UNIT.phoneOutPerMin + UNIT.recordingPerMin + UNIT.llmPerMin;

export interface MonthCost {
  vendors: number;
  calls: number;
  minutes: number;
  voice: number;
  voicePlan: string;
  phone: number;
  llm: number;
  hosting: number;
  total: number;
  perVendor: number;
}

/** `paidDatabase`: after the pilot the database moves to the paid plan, which does not pause. */
export function monthCost(vendors: number, paidDatabase = false): MonthCost {
  const calls = vendors * UNIT.callsPerVendor;
  const minutes = calls * UNIT.minutesPerCall;
  // The cheapest plan once the extra minutes are counted.
  const options = UNIT.voicePlans.map((p) => ({ name: p.name, cost: p.price + Math.max(0, minutes - p.minutes) * UNIT.voicePerMin }));
  const best = options.reduce((a, b) => (b.cost < a.cost ? b : a));
  const phone = minutes * (UNIT.phoneOutPerMin + UNIT.recordingPerMin) + calls * UNIT.voicemailCheckPerCall + UNIT.numberPerMonth;
  const llm = minutes * UNIT.llmPerMin + calls * UNIT.extractionPerCall;
  const hosting = UNIT.hostingPerMonth + (paidDatabase ? UNIT.databasePerMonth : 0);
  const total = best.cost + phone + llm + hosting;
  return { vendors, calls: Math.round(calls), minutes: Math.round(minutes), voice: best.cost, voicePlan: best.name, phone, llm, hosting, total, perVendor: total / vendors };
}

/** What one run costs in services: the minutes and the calls, without the monthly plans. */
export function runCost(vendors: number): number {
  const calls = vendors * UNIT.callsPerVendor;
  return calls * UNIT.minutesPerCall * PER_MINUTE + calls * (UNIT.extractionPerCall + UNIT.voicemailCheckPerCall);
}

/** A person's time per vendor, in minutes. Estimates: the pilot measures the real ones. */
export const HAND = {
  /** Making the calls by hand: dialling, waiting, voicemail, the call back, typing the answer up. */
  callMinutes: 6,
  /** With the agent: reading the row and approving it. */
  reviewMinutes: 1,
  /** A placeholder for what an hour of that person costs. The page lets the reader change it. */
  hourValue: 20,
};

export interface Saving {
  vendors: number;
  /** Hours of a person's time with no agent. */
  byHand: number;
  /** Hours of a person's time with the agent. */
  review: number;
  hoursBack: number;
  services: number;
  /** Services cost for each hour given back. Under what that hour costs, the agent pays for itself. */
  perHourBack: number;
}

export function saving(vendors: number, services: number): Saving {
  const byHand = (vendors * HAND.callMinutes) / 60;
  const review = (vendors * HAND.reviewMinutes) / 60;
  return { vendors, byHand, review, hoursBack: byHand - review, services, perHourBack: services / (byHand - review) };
}

/** Months until the build cost is covered, or null when a month gives nothing back at that hourly value. */
export function paybackMonths(s: Saving, hourValue: number, build = BUILD_COST): number | null {
  const net = s.hoursBack * hourValue - s.services;
  return net > 0 ? build / net : null;
}

export const GUARDRAILS: { title: string; detail: string }[] = [
  { title: "Says it is an AI, first sentence", detail: "The FCC ruled in February 2024 that AI-generated voices count as artificial voices under the TCPA. The agent introduces itself as an AI assistant and says who it calls for." },
  { title: "Recording notice before any question", detail: "Some states require every party to agree to recording. The agent says the call may be recorded, on every call, in every state." },
  { title: "Calling hours in the vendor's timezone", detail: "Checked in code before each dial, not left to the model. Weekdays only by default." },
  { title: "A cap on attempts", detail: "Three by default, spaced out. After that the vendor goes to a person, not back in the queue." },
  { title: "Do not call, permanently", detail: "A vendor who asks not to be called is added to a list that blocks every later run." },
  { title: "A person approves both ends", detail: "Nobody is called until a person approves the list, and no answer is used until a person approves the row." },
  { title: "No commitments on the phone", detail: "The agent collects information. It does not agree prices, place orders or sign anything, and hands off when asked for a person." },
];

export const DEMO_VS_LIVE: { part: string; demo: string; live: string }[] = [
  { part: "Vendor search", demo: "Sample vendors with fictional 555 numbers. Real listings from Google Places are an option, and stop at the approval list", live: "Google Places for every search, with duplicates merged" },
  { part: "Phone calls", demo: "Scripted conversations played in real time, with the waits between calls skipped. On the Talk to it page the real agent talks, in the browser", live: "ElevenLabs agent over a Twilio number. The dial request and the signed webhook are written and tested" },
  { part: "Calling hours, attempts, do-not-call, lines", demo: "Real: the same rules engine, covered by tests", live: "The same code" },
  { part: "Callbacks and voicemail", demo: "Real logic, simulated vendors ringing back", live: "The same logic, real inbound calls" },
  { part: "Answers in the table", demo: "Taken from the scripted call, with the quote", live: "Claude reads the transcript and returns each value with its quote. A quote that is not in the call, or a price that is not in the quote, is marked for checking" },
  { part: "Review, corrections, CSV export", demo: "Real", live: "The same screens" },
  { part: "Data", demo: "Kept in your browser only", live: "Postgres, with sign-in for your team" },
];

export const NEXT_USES: { title: string; detail: string }[] = [
  { title: "Incoming calls and intake", detail: "The same agent answers the shop line, takes the vehicle and glass details, and opens the job." },
  { title: "Job follow-ups", detail: "Confirms appointments the day before and checks satisfaction after." },
  { title: "Invoicing and collections", detail: "Reminder calls on overdue invoices, with promises to pay logged in the same table." },
  { title: "Vendor management", detail: "Re-checks prices and stock with approved vendors every month, and flags changes." },
];
