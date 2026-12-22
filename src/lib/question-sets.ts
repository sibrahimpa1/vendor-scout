// What the agent asks. A question set is the script for one kind of sourcing call,
// and its fields are the columns of the review table.

import type { QuestionSet } from "./types";

export const QUESTION_SETS: QuestionSet[] = [
  {
    id: "installer",
    name: "Installer availability and quote",
    description: "Find local shops that can take a commercial glass job: who does trucks, who comes on site, at what price and how soon.",
    vendorType: "auto glass installer",
    searchQuery: "commercial truck auto glass replacement",
    job: "windshield replacement on six 2021 Freightliner Cascadia trucks at a customer yard near {city}",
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
    job: "six DW02047 windshields for 2021 Freightliner Cascadia, delivered near {city}",
    fields: [
      { id: "stock", label: "In stock", type: "bool", question: "Do you have six of that windshield in stock today?", help: "Yes only when all six are on the shelf." },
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

export function jobLine(set: QuestionSet, city: string): string {
  return set.job.replace("{city}", city);
}
