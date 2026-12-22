// What the agent asks. A question set is the script for one kind of sourcing call,
// and its fields are the columns of the review table. Its requirements are what the job
// needs from a vendor: lib/scout.ts checks every answer against them.

import type { QuestionSet } from "./types";

export const QUESTION_SETS: QuestionSet[] = [
  {
    id: "installer",
    name: "Installer availability and quote",
    description: "Find local shops that can take a commercial glass job: who does trucks, who comes on site, at what price and how soon.",
    vendorType: "auto glass installer",
    searchQuery: "commercial truck auto glass replacement",
    unit: "windshield",
    job: "windshield replacement on {qty} 2021 Freightliner Cascadia truck{s} at a customer yard near {city}",
    defaultTarget: 0,
    requirements: [
      { id: "commercial", short: "Trucks", label: "Works on commercial trucks", locked: true, defaultOn: true },
      { id: "mobile", short: "On site", label: "Does the work at the customer's yard", defaultOn: true },
      { id: "adas", short: "Calibration", label: "Handles camera calibration, in house or through a partner", defaultOn: true },
      { id: "terms", short: "Terms", label: "Takes a purchase order on net terms", defaultOn: false },
    ],
    fields: [
      { id: "commercial", label: "Does trucks", type: "bool", question: "Do you work on commercial trucks and heavy equipment glass?", help: "Yes means they take Class 8 trucks, not only cars." },
      { id: "mobile", label: "On-site service", type: "bool", question: "Can you do the work on site at the customer's yard?", help: "Mobile service to the yard, with how far they travel." },
      { id: "price", label: "Price per unit", type: "money", question: "What would you charge per windshield, installed?", help: "Installed price for one windshield. A range is marked for a check." },
      { id: "availability", label: "Earliest start", type: "days", question: "How soon could you start?", help: "Working days until they can start." },
      { id: "adas", label: "Calibration", type: "text", question: "Do you handle camera recalibration after the install, in house or sent out?", help: "In house, sent out to a partner, or not offered." },
      { id: "warranty", label: "Warranty", type: "text", question: "What warranty do you give on the work?", help: "Workmanship and leak warranty." },
      { id: "terms", label: "Payment terms", type: "text", question: "Do you take a purchase order on net terms, or is it payment on completion?", help: "Net terms matter for fleet accounts." },
      { id: "contact", label: "Contact", type: "text", question: "Who should our team send the purchase order to, and what is the best email?", help: "Name, role and email for the follow-up." },
    ],
  },
  {
    id: "supplier",
    name: "Glass supplier stock check",
    description: "Call distributors for one part: who has it in stock, wholesale price, delivery and what account they need.",
    vendorType: "auto glass distributor",
    searchQuery: "auto glass distributor wholesale",
    unit: "windshield",
    job: "{qty} DW02047 windshield{s} for 2021 Freightliner Cascadia, delivered near {city}",
    defaultTarget: 3,
    requirements: [
      { id: "stock", short: "Quantity", label: "Can supply the full quantity", locked: true, defaultOn: true },
      { id: "delivery", short: "Delivery", label: "Delivers to the shop", defaultOn: true },
      { id: "oem", short: "Glass", label: "OEM or OEM-equivalent glass", defaultOn: false },
    ],
    fields: [
      { id: "stock", label: "In stock", type: "bool", question: "Do you have {qty} of that windshield in stock today?", help: "Yes only when the full quantity is on the shelf." },
      { id: "price", label: "Price per unit", type: "money", question: "What is your wholesale price per unit?", help: "Wholesale price for one windshield." },
      { id: "lead", label: "Lead time", type: "days", question: "If it is not all on the shelf, how long to get the rest in?", help: "Working days until the full quantity is available." },
      { id: "delivery", label: "Delivery", type: "text", question: "Do you deliver to a shop in the area, and is there a charge?", help: "Delivery area, timing and fee." },
      { id: "brand", label: "Glass brand", type: "text", question: "Which glass brand would that be?", help: "OEM or aftermarket, and the maker." },
      { id: "account", label: "Account", type: "text", question: "Do we need a wholesale account to order, and what does that take?", help: "What they need before the first order." },
      { id: "contact", label: "Contact", type: "text", question: "Who should we ask for when we place the order, and what is the best email?", help: "Name, role and email for the order." },
    ],
  },
];

export function getSet(id: string): QuestionSet {
  return QUESTION_SETS.find((s) => s.id === id) ?? QUESTION_SETS[0];
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** A count the way it is said on the phone: "six", and digits from thirteen up. */
export const countWord = (n: number) => WORDS[n] ?? String(n);

/** Fills {city}, {qty} and {s} in a job line or a question. */
export function fill(text: string, v: { city?: string; qty: number }): string {
  return text
    .replace("{city}", v.city ?? "")
    .replace("{qty}", countWord(v.qty))
    .replace("{s}", v.qty === 1 ? "" : "s");
}

export function jobLine(set: QuestionSet, city: string, qty: number): string {
  return fill(set.job, { city, qty });
}

/** The requirements a new run starts with: the locked ones and the usual ones. */
export function defaultNeeds(set: QuestionSet): string[] {
  return set.requirements.filter((r) => r.locked || r.defaultOn).map((r) => r.id);
}
