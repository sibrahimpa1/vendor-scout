// Demo search: makes up vendors for a location. Every name is invented and every phone number
// is in the 555-01xx range, which is reserved for fiction, so nothing here points at a real business.
// With a places API key the real search in lib/providers/places.ts takes this step over.

import { countWord } from "../question-sets";
import { between, hashString, mulberry32, pick, shuffle, weighted, type Rng } from "../rng";
import type { Hours, Persona, QuestionSet, Run, Truth, Vendor } from "../types";

const SURNAMES = ["Hollis", "Tate", "Barlow", "Greer", "Whitfield", "Odom", "Pruitt", "Lanier", "Mercer", "Dunn", "Vickers", "Calloway", "Sutton", "Braswell", "Kemp", "Royal"];
const PREFIXES = ["Tri-County", "Interstate", "Crossroads", "ClearView", "Roadway", "Big Rig", "Fleetline", "Summit", "Patriot", "Precision", "Heartland", "Keystone", "Liberty", "All-Star"];
const INSTALLER_SUFFIX = ["Truck Glass", "Auto Glass", "Fleet Glass", "Glass & Mirror", "Mobile Glass", "Windshield Repair", "Auto Glass & Calibration"];
const SUPPLIER_SUFFIX = ["Glass Distributors", "Auto Glass Supply", "Glass Warehouse", "Wholesale Glass", "Parts & Glass"];
const STREETS = ["Industrial Blvd", "Commerce Dr", "Riverside Dr", "Mill Rd", "Depot St", "Old Highway 41", "Airport Rd", "Warehouse Row", "Frontage Rd", "Trade Center Pkwy", "Foundry St", "Pine Ave"];
const FIRST = ["Dale", "Tammy", "Marcus", "Rhonda", "Curtis", "Shelby", "Wade", "Latoya", "Earl", "Brenda", "Travis", "Renee", "Hank", "Denise", "Cody", "Marisol"];
const ROLES = ["owner", "shop manager", "service manager", "fleet accounts"];

/** Opening hours as the listing shows them, and as numbers for the scheduler. */
const HOURS: readonly (readonly [string, Hours])[] = [
  ["Mon to Fri, 8:00 to 5:00", { from: 8, to: 17, sat: false }],
  ["Mon to Fri, 7:30 to 5:30", { from: 7.5, to: 17.5, sat: false }],
  ["Mon to Sat, 8:00 to 5:00", { from: 8, to: 17, sat: true }],
  ["Mon to Fri, 8:00 to 4:30", { from: 8, to: 16.5, sat: false }],
  ["Mon to Fri, 9:00 to 5:00", { from: 9, to: 17, sat: false }],
];

/** How vendors behave on the phone, by share of a typical run. */
const PERSONAS: readonly (readonly [Persona, number])[] = [
  ["answers", 26],
  ["gatekeeper", 12],
  ["ivr", 8],
  ["voicemail", 14],
  ["call_back_later", 10],
  ["no_answer", 8],
  ["partial", 8],
  ["not_a_fit", 6],
  ["declines", 3],
  ["wrong_number", 2],
  ["wants_human", 3],
];

const money = (n: number) => `$${n.toLocaleString("en-US")}`;

function truthFor(setId: string, rng: Rng, contact: string, email: string, qty: number): Record<string, Truth> {
  const t: Record<string, Truth> = {};
  const sure = () => 0.9 + rng() * 0.08;
  const contactTruth: Truth = { value: `${contact} · ${email}`, display: `${contact} · ${email}`, say: `Send it to ${contact.split(",")[0]}. Email is ${email.replace("@", " at ")}.`, confidence: sure() };

  if (setId === "supplier") {
    const inStock = rng() < 0.55;
    const onHand = inStock ? qty + between(rng, 0, 5) : between(rng, 0, Math.max(0, Math.min(4, qty - 1)));
    t.stock = inStock
      ? { value: true, display: `Yes, ${onHand} on hand`, say: pick(rng, [`Let me check. Yes, I've got ${countWord(onHand)} of those on the shelf.`, `Yep, we have those. I'm showing ${countWord(onHand)}.`]), confidence: sure() }
      : { value: false, display: onHand ? `No, ${onHand} on hand` : "No, none on hand", say: onHand ? `I'm showing ${countWord(onHand)} here, not ${countWord(qty)}.` : "No, I'm out of that one right now.", confidence: sure() };
    const price = between(rng, 19, 33) * 10 + pick(rng, [0, 5, 9]);
    const hedged = rng() < 0.2;
    t.price = hedged
      ? { value: price, display: `About ${money(price)}`, say: `It's around ${price}, give or take. I'd have to confirm with the account pricing.`, confidence: 0.58 }
      : { value: price, display: money(price), say: `${price} each on a wholesale account.`, confidence: sure() };
    const lead = inStock ? 0 : between(rng, 1, 5);
    t.lead = inStock
      ? { value: 0, display: "In stock", say: "No wait, it's all here.", confidence: sure() }
      : { value: lead, display: lead === 1 ? "1 working day" : `${lead} working days`, say: lead === 1 ? "I can have the rest here tomorrow from the regional warehouse." : `The rest would be about ${lead} working days from the regional warehouse.`, confidence: sure() };
    const delivery = pick(rng, [
      ["Free same-day, metro area", "We run a truck twice a day in the metro area, no charge."],
      ["Next-day, $25 per stop", "Next day, and it's twenty-five dollars a stop."],
      ["Pickup only", "No delivery on that, it's will-call at the counter."],
      ["Free over $500", "Delivery's free on anything over five hundred dollars."],
    ] as const);
    t.delivery = { value: delivery[0], display: delivery[0], say: delivery[1], confidence: sure() };
    const brand = pick(rng, [
      ["PGW, aftermarket", "That'd be PGW."],
      ["Fuyao, aftermarket", "Fuyao on that part."],
      ["Pilkington, OEM equivalent", "Pilkington. It's the OEM-equivalent glass."],
      ["XYG, aftermarket", "It's XYG, aftermarket."],
    ] as const);
    t.brand = { value: brand[0], display: brand[0], say: brand[1], confidence: sure() };
    const account = pick(rng, [
      ["Wholesale account, resale certificate", "You'd need a wholesale account. We just need a resale certificate and a credit app."],
      ["Card at the counter, no account", "No account needed. A card over the phone is fine."],
      ["Account, 1 day to approve", "Yes, an account. It takes about a day to approve."],
    ] as const);
    t.account = { value: account[0], display: account[0], say: account[1], confidence: sure() };
    t.contact = contactTruth;
    return t;
  }

  if (setId === "partner") {
    t.commercial = { value: true, display: "Yes", say: pick(rng, ["Yes, fleet trucks are most of what we do.", "We do. Freightliner, Volvo, Mack, box trucks.", "Yeah, we do fleet work every week."]), confidence: sure() };
    const crews = between(rng, 1, 3);
    t.mobile =
      rng() < 0.88
        ? { value: true, display: `Yes, ${crews} mobile crew${crews === 1 ? "" : "s"}`, say: crews === 1 ? "Yes, one mobile truck." : `Yes, we run ${countWord(crews)} mobile trucks.`, confidence: sure() }
        : { value: false, display: "No, in shop only", say: "No, everything comes to our bay. We don't run mobile.", confidence: sure() };
    const reach = pick(rng, [25, 30, 40, 50, 60]);
    t.area = { value: `Within ${reach} mi`, display: `Within ${reach} mi`, say: `We go about ${reach} miles out.`, confidence: sure() };
    const labor = between(rng, 12, 22) * 10 + pick(rng, [0, 5]);
    t.price =
      rng() < 0.2
        ? { value: labor, display: `${money(labor - 15)} to ${money(labor + 15)}`, say: `Labor would be somewhere between ${labor - 15} and ${labor + 15} a truck. Depends on the cab.`, confidence: 0.56 }
        : { value: labor, display: money(labor), say: pick(rng, [`${labor} a truck for labor when you bring the glass.`, `Labor only, I'd do ${labor} an install.`]), confidence: sure() };
    const notice = weighted(rng, [[1, 4], [2, 4], [3, 2], [5, 1]] as const);
    t.availability = { value: notice, display: notice === 1 ? "1 working day" : `${notice} working days`, say: notice === 1 ? "A day's notice is enough." : `We'd need about ${notice} working days of notice.`, confidence: sure() };
    const room = pick(rng, [
      ["Up to 4 a week", "We could take three or four a week."],
      ["Up to 8 a week", "Eight a week is no problem."],
      ["10 or more a week", "Ten a week, more if you give us a heads-up."],
    ] as const);
    t.capacity = { value: room[0], display: room[0], say: room[1], confidence: sure() };
    const cover = weighted(rng, [
      [["$1M general liability, certificate on request", "We carry a million in general liability. I can send the certificate."], 5],
      [["$2M general liability, certificate same day", "Two million general liability. I can email the certificate today."], 3],
      [["Insured, no certificate available", "We're insured, but I don't have a certificate I can send you."], 1.2],
    ] as const);
    t.insurance = { value: cover[0], display: cover[0], say: cover[1], confidence: sure() };
    t.w9 =
      rng() < 0.9
        ? { value: true, display: "Yes", say: "Sure, I can send a W-9.", confidence: sure() }
        : { value: false, display: "No, not before a contract", say: "Not until there's a contract in place.", confidence: sure() };
    const backing = pick(rng, [
      ["Lifetime on workmanship and leaks", "Lifetime on workmanship and leaks."],
      ["12 months", "Twelve months on the install."],
      ["90 days", "Ninety days."],
    ] as const);
    t.warranty = { value: backing[0], display: backing[0], say: backing[1], confidence: sure() };
    t.contact = contactTruth;
    return t;
  }

  const commercial = true;
  t.commercial = { value: commercial, display: "Yes", say: pick(rng, ["Yeah, we do trucks. Freightliner, Kenworth, Pete, all of them.", "Yes, heavy trucks are about half of what we do.", "We do. Class 8, buses, equipment cabs."]), confidence: sure() };
  const mobile = rng() < 0.85;
  const radius = pick(rng, [25, 30, 40, 50, 60]);
  t.mobile = mobile
    ? { value: true, display: `Yes, within ${radius} mi`, say: `Sure, we'll come out. We cover about ${radius} miles.`, confidence: sure() }
    : { value: false, display: "No, in shop only", say: "No, on trucks we need them in the bay. Shop only.", confidence: sure() };
  const price = between(rng, 42, 76) * 10 + pick(rng, [0, 5, 9]);
  const hedged = rng() < 0.22;
  t.price = hedged
    ? { value: price, display: `${money(price - 25)} to ${money(price + 25)}`, say: `Probably somewhere between ${price - 25} and ${price + 25} apiece. Depends on whether it's the heated glass.`, confidence: 0.56 }
    : { value: price, display: money(price), say: pick(rng, [`${price} each, installed.`, qty > 1 ? `For ${countWord(qty)} of them I can do ${price} a truck, installed.` : `I can do ${price}, installed.`, `That one runs ${price} with the install.`]), confidence: sure() };
  const days = weighted(rng, [[1, 3], [2, 4], [3, 3], [4, 2], [6, 1]] as const);
  t.availability = { value: days, display: days === 1 ? "Next working day" : `${days} working days`, say: days === 1 ? "I could have a crew out there tomorrow." : `We're about ${days} working days out right now.`, confidence: sure() };
  // Most truck glass shops calibrate or have someone who does; a few leave it to the dealer.
  const adas = weighted(rng, [
    [["In house", "We do the recalibration ourselves, static and dynamic."], 5],
    [["Sent out to a partner", "We send calibration out to a shop down the road. Adds a day."], 4],
    [["Not offered", "We don't do calibration. The dealer would have to do that."], 1.5],
  ] as const);
  t.adas = { value: adas[0], display: adas[0], say: adas[1], confidence: sure() };
  const warranty = pick(rng, [
    ["Lifetime on workmanship and leaks", "Lifetime on workmanship and leaks, as long as they own the truck."],
    ["12 months", "Twelve months on the install."],
    ["90 days", "Ninety days."],
  ] as const);
  t.warranty = { value: warranty[0], display: warranty[0], say: warranty[1], confidence: sure() };
  const terms = pick(rng, [
    ["Net 30 after credit app", "We can do net 30 once there's a credit app on file."],
    ["Card on completion", "Card when the job's done. We don't do terms."],
    ["Net 15 with PO", "Net 15 with a PO is fine."],
  ] as const);
  t.terms = { value: terms[0], display: terms[0], say: terms[1], confidence: sure() };
  t.contact = contactTruth;
  return t;
}

/** Reference left on voicemail: three letters of the city and a number, e.g. MAC-104. */
function refFor(city: string, n: number) {
  return `${city.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase()}-${100 + n}`;
}

export interface SearchResult {
  vendors: Vendor[];
  stats: Run["searchStats"];
}

/**
 * Vendors for a run. `ids` hands out vendor ids so the caller's counter stays in one place.
 * The first ten personas are fixed, so every run shows one of each kind of call
 * (a clean answer, a voicemail with a call back, "try later", a hand-off...); the rest are drawn by weight.
 * The same city and question set always give the same names and numbers, whatever the radius, so a
 * second search in a city meets the vendors of the first one again.
 */
export function generateVendors(run: Run, set: QuestionSet, nextId: () => string, count = 14): SearchResult {
  const rng = mulberry32(hashString(`${run.location.city}|${run.location.state}|${set.id}`));
  const suffixes = set.id === "supplier" ? SUPPLIER_SUFFIX : INSTALLER_SUFFIX;
  const names = new Set<string>();
  const firstNames = shuffle(rng, FIRST);
  const numbers = shuffle(rng, Array.from({ length: 100 }, (_, i) => i));
  const opening: Persona[] = ["answers", "voicemail", "call_back_later", "gatekeeper", "partial", "ivr", "no_answer", "not_a_fit", "wants_human", "declines"];

  const vendors: Vendor[] = [];
  for (let i = 0; i < count; i++) {
    let name = "";
    while (!name || names.has(name)) {
      const style = rng();
      const base = style < 0.3 ? run.location.city : style < 0.6 ? pick(rng, SURNAMES) + (rng() < 0.4 ? " & Sons" : "") : pick(rng, PREFIXES);
      name = `${base} ${pick(rng, suffixes)}`;
    }
    names.add(name);
    const persona = i < opening.length ? opening[i] : weighted(rng, PERSONAS);
    const first = firstNames[i % firstNames.length];
    const contactFirst = firstNames[(i + 5) % firstNames.length];
    const role = pick(rng, ROLES);
    const slug = name.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "");
    const email = `${contactFirst.toLowerCase()}@${slug}.example`;
    const contact = `${contactFirst} ${pick(rng, SURNAMES)}, ${role}`;
    const distance = Math.round((1.5 + rng() * (run.radiusMi - 2)) * 10) / 10;
    const rating = Math.round((3.6 + rng() * 1.4) * 10) / 10;
    const reviews = between(rng, 9, 420);
    // Match: listings that name trucks or fleets score higher than plain "auto glass".
    const keyword = /Truck|Fleet|Big Rig|Distributors|Wholesale|Supply|Warehouse/.test(name);
    const match = Math.max(35, Math.min(98, Math.round((keyword ? 78 : 58) + (rating - 4) * 14 - (distance / run.radiusMi) * 12 + rng() * 8)));
    const truth = truthFor(set.id, rng, contact, email, run.qty);
    const [hours, open] = pick(rng, HOURS);
    if (persona === "not_a_fit") {
      if (set.id === "supplier") truth.stock = { value: false, display: "Does not carry it", say: "We don't carry heavy truck glass at all, only passenger.", confidence: 0.95 };
      else truth.commercial = { value: false, display: "No, cars only", say: "No, we only do passenger cars and pickups. Nothing with air brakes.", confidence: 0.95 };
    }
    vendors.push({
      id: nextId(),
      runId: run.id,
      name,
      phone: `(${run.location.areaCode}) 555-01${String(numbers[i]).padStart(2, "0")}`,
      address: `${between(rng, 100, 9800)} ${pick(rng, STREETS)}`,
      city: run.location.city,
      state: run.location.state,
      tz: run.location.tz,
      distanceMi: distance,
      bearing: Math.round(rng() * 360),
      rating,
      reviews,
      hours,
      open,
      source: "Demo directory",
      match,
      matchNote: keyword ? "Listing names trucks, fleets or wholesale" : "General auto glass listing",
      selected: true,
      status: "found",
      attempts: 0,
      nextActionAt: null,
      answers: {},
      review: "pending",
      note: "",
      lastOutcome: "",
      ref: refFor(run.location.city, i + 1),
      known: null,
      referredBy: [],
      sim: { persona, seed: hashString(name) + i, truth, greeter: first, contact, referral: "", reachable: persona === "no_answer" ? i >= opening.length && rng() < 0.5 : i < opening.length || rng() < 0.5 },
    });
  }
  // The two weakest listings start unticked, so the reviewer sees the approval step doing something.
  // The first ten stay in: they carry one of each kind of call.
  const weakest = vendors.slice(opening.length).sort((a, b) => a.match - b.match).slice(0, 2);
  for (const v of weakest) v.selected = false;
  // A vendor that is not a fit recommends another shop. It names one of the two the search ranked
  // low, which is how a weak listing can turn out to be a good lead: that one answers when called.
  const best = [...vendors].sort((a, b) => b.match - a.match)[0];
  const lead = weakest.find((v) => !["not_a_fit", "declines", "wrong_number"].includes(v.sim.persona));
  if (lead) lead.sim = { ...lead.sim, persona: "answers", reachable: true };
  for (const v of vendors) v.sim.referral = lead && v.id !== lead.id ? lead.name : v.id === best.id ? vendors.find((x) => x.id !== v.id)!.name : best.name;
  vendors.sort((a, b) => b.match - a.match);
  const duplicates = between(rng, 2, 4);
  const noPhone = between(rng, 1, 2);
  return { vendors, stats: { listings: count + duplicates + noPhone, duplicates, noPhone } };
}
