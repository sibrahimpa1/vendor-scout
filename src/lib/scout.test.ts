import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";
import { addToCalls, advance, callHeld, createRun, emptyState, isLive, isTerminal, launchRun, recall, retryGapMs, runToEnd, setReview, DEFAULT_SETTINGS } from "./engine";
import { METROS } from "./geo";
import { countWord, fill, getSet, jobLine } from "./question-sets";
import { blockReason, inWindow, shopWindow } from "./rules";
import { readSaved } from "./saved";
import { assess, board, lastSeen, leadDays, lowBy, nextSteps, priceStats, quote } from "./scout";
import { buildSeed } from "./seed";
import type { Answer, AppState, Run, Vendor } from "./types";

// Tuesday 15 December 2026, 10:02 Eastern (15:02 UTC).
const TUE_10_ET = Date.UTC(2026, 11, 15, 15, 2);
const macon = METROS.find((m) => m.city === "Macon")!;
const savannah = METROS.find((m) => m.city === "Savannah")!;
const installer = getSet("installer");
const supplier = getSet("supplier");

const say = (display: string, value: Answer["value"], confidence = 0.95): Answer => ({ display, value, confidence, quote: display, callId: "c1", turn: 0 });

/** A draft run and one of its vendors, given answers by hand. */
function fixture(setId = "installer", patch: Partial<Parameters<typeof createRun>[1]> = {}) {
  const s = emptyState(TUE_10_ET);
  const run = createRun(s, { location: macon, radiusMi: 40, setId, ...patch });
  const vendors = s.vendors.filter((v) => v.runId === run.id);
  return { s, run, vendors };
}

const GOOD: Record<string, Answer> = {
  commercial: say("Yes", true),
  mobile: say("Yes, within 40 mi", true),
  price: say("$500", 500),
  availability: say("2 working days", 2),
  adas: say("In house", "In house"),
  warranty: say("12 months", "12 months"),
  terms: say("Net 30 after credit app", "Net 30 after credit app"),
  contact: say("Dale Hollis, owner · dale@x.example", "Dale Hollis, owner · dale@x.example"),
};

function answered(v: Vendor, answers: Record<string, Answer>): Vendor {
  v.status = "completed";
  v.answers = { ...answers };
  return v;
}

const none = { median: null, count: 0 };

describe("what the job needs", () => {
  it("qualifies a vendor that meets everything, and says why another is out", () => {
    const { run, vendors } = fixture();
    expect(assess(answered(vendors[0], GOOD), run, installer, none).verdict).toBe("qualified");
    const shopOnly = assess(answered(vendors[1], { ...GOOD, mobile: say("No, in shop only", false) }), run, installer, none);
    expect(shopOnly.verdict).toBe("out");
    expect(shopOnly.reason).toBe("On site: No, in shop only");
    const noCal = assess(answered(vendors[2], { ...GOOD, adas: say("Not offered", "Not offered") }), run, installer, none);
    expect(noCal.verdict).toBe("out");
  });

  it("leaves a vendor open when the price is a range, missing, or not a number", () => {
    const { run, vendors } = fixture();
    const range = assess(answered(vendors[0], { ...GOOD, price: say("$470 to $520", 495, 0.56) }), run, installer, none);
    expect(range.verdict).toBe("open");
    expect(range.reason).toContain("Not a firm price");
    const { price: _price, ...rest } = GOOD;
    void _price;
    expect(assess(answered(vendors[1], rest), run, installer, none).verdict).toBe("open");
    expect(assess(answered(vendors[2], { ...GOOD, price: say("TBD", null, 1) }), run, installer, none).verdict).toBe("open");
  });

  it("checks only the requirements switched on, and the locked one always", () => {
    const { run, vendors } = fixture("installer", { needs: [] });
    expect(run.needs).toEqual(["commercial"]);
    const v = answered(vendors[0], { ...GOOD, mobile: say("No, in shop only", false), adas: say("Not offered", "Not offered") });
    expect(assess(v, run, installer, none).verdict).toBe("qualified");
    expect(assess(answered(vendors[1], { ...GOOD, commercial: say("No, cars only", false) }), run, installer, none).verdict).toBe("out");
    // Net terms are off by default and rule a card-only shop out once switched on.
    const strict = fixture("installer", { needs: ["mobile", "adas", "terms", "made-up"] });
    expect(strict.run.needs).toEqual(["commercial", "mobile", "adas", "terms"]);
    expect(assess(answered(strict.vendors[0], { ...GOOD, terms: say("Card on completion", "Card on completion") }), strict.run, installer, none).verdict).toBe("out");
  });

  it("applies the price and timing limits, counting a day for calibration sent out", () => {
    const { run, vendors } = fixture("installer", { maxPrice: 480, maxDays: 2 });
    const dear = assess(answered(vendors[0], GOOD), run, installer, none);
    expect(dear.verdict).toBe("out");
    expect(dear.reason).toContain("$500 is over the $480 limit");
    const late = answered(vendors[1], { ...GOOD, price: say("$450", 450), adas: say("Sent out to a partner", "Sent out to a partner") });
    expect(leadDays(late, installer)).toEqual({ days: 3, calibration: true });
    expect(assess(late, run, installer, none).verdict).toBe("out");
    expect(assess(answered(vendors[2], { ...GOOD, price: say("$450", 450) }), run, installer, none).verdict).toBe("qualified");
  });

  it("accepts a supplier that can get the full quantity in, and not one that cannot", () => {
    const { run, vendors } = fixture("supplier");
    const base = { price: say("$300", 300), delivery: say("Free same-day, metro area", "x"), brand: say("PGW, aftermarket", "x"), contact: say("A", "A") };
    const shelf = answered(vendors[0], { ...base, stock: say("Yes, 8 on hand", true), lead: say("In stock", 0) });
    const later = answered(vendors[1], { ...base, stock: say("No, 2 on hand", false), lead: say("3 working days", 3) });
    const never = answered(vendors[2], { stock: say("Does not carry it", false) });
    const pickup = answered(vendors[3], { ...base, stock: say("Yes, 6 on hand", true), lead: say("In stock", 0), delivery: say("Pickup only", "Pickup only") });
    expect(assess(shelf, run, supplier, none).verdict).toBe("qualified");
    expect(assess(later, run, supplier, none).verdict).toBe("qualified");
    expect(assess(never, run, supplier, none).verdict).toBe("out");
    expect(assess(pickup, run, supplier, none).reason).toBe("Delivery: Pickup only");
  });
});

describe("pricing and ranking", () => {
  it("prices the whole job: unit price times quantity, plus a delivery fee", () => {
    const { run, vendors } = fixture("supplier", { qty: 8 });
    const v = answered(vendors[0], { price: say("$250", 250), delivery: say("Next-day, $25 per stop", "x") });
    expect(quote(v, run)).toEqual({ unit: 250, extra: 25, total: 2025, firm: true });
    expect(quote(answered(vendors[1], { price: say("TBD", null) }), run)).toBeNull();
  });

  it("marks a firm price a quarter under the median, until a person approves the row", () => {
    const { run, vendors } = fixture();
    const prices = [600, 620, 640, 660, 440];
    prices.forEach((p, i) => answered(vendors[i], { ...GOOD, price: say(`$${p}`, p) }));
    const stats = priceStats(vendors);
    expect(stats).toEqual({ median: 620, count: 5 });
    expect(lowBy(vendors[4], stats)).toBeCloseTo(1 - 440 / 620);
    expect(lowBy(vendors[0], stats)).toBeNull();
    expect(assess(vendors[4], run, installer, stats).verdict).toBe("open");
    vendors[4].review = "approved";
    expect(assess(vendors[4], run, installer, stats).verdict).toBe("qualified");
    // Three quotes are too few to call one of them an outlier.
    expect(lowBy(vendors[4], priceStats(vendors.slice(2, 5)))).toBeNull();
  });

  it("ranks only vendors that qualify, and the order follows what matters most", () => {
    const { run, vendors } = fixture();
    const cheapSlow = answered(vendors[0], { ...GOOD, price: say("$450", 450), availability: say("6 working days", 6) });
    const dearFast = answered(vendors[1], { ...GOOD, price: say("$520", 520), availability: say("1 working day", 1) });
    answered(vendors[2], { ...GOOD, mobile: say("No, in shop only", false), price: say("$300", 300) });
    answered(vendors[3], { ...GOOD, price: say("About $400", 400, 0.5) });
    const by = (priority: Run["priority"]) => board(vendors, { ...run, priority }, installer);
    expect(by("price").shortlist.map((r) => r.vendor.id)).toEqual([cheapSlow.id, dearFast.id]);
    expect(by("speed").shortlist.map((r) => r.vendor.id)).toEqual([dearFast.id, cheapSlow.id]);
    const b = by("price");
    expect(b.counts).toEqual({ qualified: 2, open: 1, out: 1 });
    expect(b.rows.map((r) => r.a.verdict)).toEqual(["qualified", "qualified", "open", "out"]);
    expect(b.rows.filter((r) => r.rank != null)).toHaveLength(2);
    expect(b.shortlist[0].reasons[0]).toBe("Lowest total: $2,700 for 6");
    expect(b.shortlist[1].reasons[0]).toBe("$3,120 for 6, $420 over the lowest");
    for (const r of b.shortlist) expect(r.score).toBeGreaterThanOrEqual(0);
  });

  it("gives one qualified vendor the top score and never more than three on the shortlist", () => {
    const { run, vendors } = fixture();
    answered(vendors[0], GOOD);
    expect(board(vendors, run, installer).shortlist[0].rank).toBe(1);
    vendors.slice(1, 6).forEach((v, i) => answered(v, { ...GOOD, price: say(`$${510 + i * 10}`, 510 + i * 10) }));
    expect(board(vendors, run, installer).shortlist).toHaveLength(3);
  });
});

describe("the job brief", () => {
  it("says the quantity in the job line and in the questions", () => {
    expect(countWord(6)).toBe("six");
    expect(countWord(24)).toBe("24");
    expect(jobLine(installer, "Macon", 1)).toBe("windshield replacement on one 2021 Freightliner Cascadia truck at a customer yard near Macon");
    expect(jobLine(supplier, "Macon", 4)).toBe("four DW02047 windshields for 2021 Freightliner Cascadia, delivered near Macon");
    expect(fill(supplier.fields[0].question, { qty: 4 })).toBe("Do you have four of that windshield in stock today?");
  });

  it("keeps odd input inside bounds", () => {
    const odd = fixture("installer", { qty: 0, target: -3, maxPrice: -5, maxDays: Number.NaN, priority: "fastest" as never }).run;
    expect([odd.qty, odd.target, odd.maxPrice, odd.maxDays, odd.priority]).toEqual([1, 0, null, null, "balanced"]);
    const big = fixture("supplier", { qty: 5000, target: 500, maxPrice: 1e9 }).run;
    expect([big.qty, big.target, big.maxPrice]).toEqual([99, 20, 100_000]);
    expect(fixture("supplier").run.target).toBe(3);
    expect(fixture("installer").run.target).toBe(0);
  });
});

function launched(setId: string, patch: Partial<Parameters<typeof createRun>[1]> = {}, location = macon) {
  const s = emptyState(TUE_10_ET);
  const run = createRun(s, { location, radiusMi: 40, setId, ...patch });
  launchRun(s, run.id);
  return { s, run };
}

describe("stopping at the target", () => {
  it("holds the vendors not reached yet once enough can do the job, and dials none of them after", () => {
    const { s, run } = launched("supplier", { target: 2 }, savannah);
    runToEnd(s, run.id);
    const vendors = s.vendors.filter((v) => v.runId === run.id);
    const held = vendors.filter((v) => v.status === "held");
    expect(run.status).toBe("completed");
    expect(run.stoppedAt).not.toBeNull();
    expect(board(vendors, run, supplier).counts.qualified).toBeGreaterThanOrEqual(2);
    expect(held.length).toBeGreaterThan(0);
    for (const v of held) {
      expect(s.calls.some((c) => c.vendorId === v.id && c.startedAt > run.stoppedAt!)).toBe(false);
      expect(s.callbacks.some((cb) => cb.vendorId === v.id && cb.status === "open")).toBe(false);
    }
    expect(nextSteps(s, run, board(vendors, run, supplier)).some((st) => st.kind === "held")).toBe(true);
    // Everyone is called when there is no target.
    const all = launched("supplier", { target: 0 }, savannah);
    runToEnd(all.s, all.run.id);
    expect(all.s.vendors.some((v) => v.status === "held")).toBe(false);
    expect(all.s.calls.length).toBeGreaterThan(s.calls.length);
  });

  it("calls the held vendors when a person asks, and does not hold them a second time", () => {
    const { s, run } = launched("supplier", { target: 2 }, savannah);
    runToEnd(s, run.id);
    const held = s.vendors.filter((v) => v.runId === run.id && v.status === "held").map((v) => v.id);
    callHeld(s, run.id);
    expect(run.status).toBe("running");
    expect(run.target).toBe(0);
    runToEnd(s, run.id);
    expect(run.status).toBe("completed");
    for (const id of held) expect(s.vendors.find((v) => v.id === id)!.status).not.toBe("held");
    for (const v of s.vendors.filter((x) => x.runId === run.id)) expect(isTerminal(v.status)).toBe(true);
  });

  it("still calls a vendor a person queues after the stop", () => {
    const { s, run } = launched("supplier", { target: 2 }, savannah);
    runToEnd(s, run.id);
    const one = s.vendors.find((v) => v.runId === run.id && v.status === "held")!;
    const before = s.calls.filter((c) => c.vendorId === one.id).length;
    addToCalls(s, one.id);
    expect(one.status).toBe("queued");
    runToEnd(s, run.id);
    expect(s.calls.filter((c) => c.vendorId === one.id).length).toBeGreaterThan(before);
    expect(run.target).toBe(2);
    const done = s.vendors.find((v) => v.runId === run.id && v.status === "unreachable");
    if (done) {
      recall(s, done.id);
      runToEnd(s, run.id);
      expect(done.status).not.toBe("held");
    }
  });
});

describe("referrals", () => {
  it("keeps a recommendation on the shop it names, and calls it only when a person says so", () => {
    const { s, run } = launched("installer");
    runToEnd(s, run.id);
    const vendors = s.vendors.filter((v) => v.runId === run.id);
    const lead = vendors.find((v) => v.referredBy.length)!;
    expect(lead.status).toBe("skipped");
    expect(s.calls.some((c) => c.vendorId === lead.id)).toBe(false);
    const step = nextSteps(s, run, board(vendors, run, installer)).find((st) => st.kind === "referral")!;
    expect(step.vendorId).toBe(lead.id);
    addToCalls(s, lead.id);
    expect(run.status).toBe("running");
    runToEnd(s, run.id);
    expect(lead.status).toBe("completed");
    expect(nextSteps(s, run, board(vendors, run, installer)).some((st) => st.kind === "referral")).toBe(false);
    // Not on a draft, and not a number on the do-not-call list.
    const draft = fixture();
    const out = draft.vendors.find((v) => !v.selected)!;
    addToCalls(draft.s, out.id);
    expect(out.status).toBe("found");
  });
});

describe("shop hours", () => {
  const rules = DEFAULT_SETTINGS;

  it("narrows the calling hours to the hours a shop is open", () => {
    expect(shopWindow(rules, { from: 9, to: 16.5, sat: false })).toMatchObject({ windowStart: 9, windowEnd: 16.5, noSaturday: true, noSunday: true });
    // No overlap: the calling rules alone apply.
    expect(shopWindow({ ...rules, windowStart: 18, windowEnd: 20 }, { from: 8, to: 17, sat: false })).toMatchObject({ windowStart: 18, windowEnd: 20 });
    const sat = Date.UTC(2026, 11, 19, 15, 0);
    const open = shopWindow({ ...rules, weekdaysOnly: false }, { from: 8, to: 17, sat: true });
    const shut = shopWindow({ ...rules, weekdaysOnly: false }, { from: 8, to: 17, sat: false });
    expect(inWindow(sat, "America/New_York", open)).toBe(true);
    expect(inWindow(sat, "America/New_York", shut)).toBe(false);
    expect(inWindow(sat + 24 * 3600_000, "America/New_York", open)).toBe(false);
  });

  it("does not dial a shop before it opens, and dials it once it has", () => {
    // 8:40 Eastern on a Tuesday.
    const at = Date.UTC(2026, 11, 15, 13, 40);
    const v = { phone: "(478) 555-0101", attempts: 0, tz: "America/New_York", open: { from: 9, to: 17, sat: false } };
    expect(blockReason(v, at, rules, [])).toBe("shop_closed");
    expect(blockReason(v, at + 25 * 60_000, rules, [])).toBeNull();
    expect(blockReason({ ...v, open: null }, at, rules, [])).toBeNull();

    const s = emptyState(at);
    const run = createRun(s, { location: macon, radiusMi: 40, setId: "installer" });
    launchRun(s, run.id);
    advance(s, 15 * 60_000);
    const late = s.vendors.filter((x) => x.runId === run.id && x.open.from === 9 && x.selected);
    expect(late.length).toBeGreaterThan(0);
    for (const x of late) {
      expect(s.calls.some((c) => c.vendorId === x.id)).toBe(false);
      expect(x.status).toBe("waiting_window");
    }
    runToEnd(s, run.id);
    for (const c of s.calls) {
      const x = s.vendors.find((y) => y.id === c.vendorId)!;
      if (c.direction === "outbound") expect(inWindow(c.startedAt, x.tz, shopWindow(s.settings, x.open))).toBe(true);
    }
  });
});

describe("retries and voicemail", () => {
  it("waits twice as long before each further try", () => {
    expect(retryGapMs(DEFAULT_SETTINGS, 1)).toBe(45 * 60_000);
    expect(retryGapMs(DEFAULT_SETTINGS, 2)).toBe(90 * 60_000);
    expect(retryGapMs(DEFAULT_SETTINGS, 0)).toBe(45 * 60_000);
  });

  it("leaves one voicemail per vendor at most", () => {
    for (const city of ["Macon", "Savannah", "Dallas", "Phoenix"]) {
      const { s, run } = launched("installer", {}, METROS.find((m) => m.city === city)!);
      runToEnd(s, run.id);
      const left = new Map<string, number>();
      for (const c of s.calls) if (c.outcome === "voicemail") left.set(c.vendorId, (left.get(c.vendorId) ?? 0) + 1);
      expect(left.size).toBeGreaterThan(0);
      for (const n of left.values()) expect(n).toBe(1);
    }
  });
});

describe("what an earlier run found out", () => {
  it("brings the last answer along to a new search, and leaves dead ends unticked", () => {
    const { s, run } = launched("installer");
    runToEnd(s, run.id);
    advance(s, 60_000);
    const again = createRun(s, { location: macon, radiusMi: 75, setId: "installer" });
    const fresh = s.vendors.filter((v) => v.runId === again.id);
    const old = (name: string) => s.vendors.find((v) => v.runId === run.id && v.name === name)!;
    expect(fresh.map((v) => v.name).sort()).toEqual(s.vendors.filter((v) => v.runId === run.id).map((v) => v.name).sort());
    const quoted = fresh.find((v) => old(v.name).status === "completed")!;
    expect(quoted.known?.line).toMatch(/^Quoted \$/);
    expect(quoted.known?.runId).toBe(run.id);
    expect(quoted.selected).toBe(true);
    const notFit = fresh.find((v) => old(v.name).status === "not_a_fit")!;
    expect(notFit.known?.skip).toBe(true);
    expect(notFit.selected).toBe(false);
    // Left out and never called: nothing is known, unless another vendor recommended it.
    const leftOut = fresh.filter((v) => old(v.name).status === "skipped");
    expect(leftOut.find((v) => !old(v.name).referredBy.length)!.known).toBeNull();
    const lead = leftOut.find((v) => old(v.name).referredBy.length)!;
    expect(lead.known?.line).toMatch(/^Recommended by .+, not called yet$/);
    expect(lead.selected).toBe(true);
    expect(lastSeen(s, lead, "supplier", again.id)).toBeNull();
    // A different question set does not rule a vendor out for this one.
    expect(lastSeen(s, notFit, "supplier", again.id)?.skip).toBe(false);
    expect(lastSeen(s, { name: notFit.name, phone: "(478) 555-0199" }, "installer", again.id)).toBeNull();
  });
});

describe("the whole run, many times over", () => {
  it("ends every run with nothing stuck, the lines respected and every qualified vendor ranked", () => {
    const cities = ["Macon", "Savannah", "Dallas", "Phoenix", "Los Angeles", "Chicago", "Denver", "Atlanta"];
    let runs = 0;
    for (const city of cities) {
      const location = METROS.find((m) => m.city === city);
      if (!location) continue;
      for (const setId of ["installer", "supplier"]) {
        for (const target of [0, 1, 3]) {
          const s = emptyState(TUE_10_ET);
          const run = createRun(s, { location, radiusMi: 40, setId, target, qty: 1 + ((runs * 5) % 12), priority: (["balanced", "price", "speed"] as const)[runs % 3] });
          launchRun(s, run.id);
          let most = 0;
          for (let i = 0; i < 4000 && run.status === "running"; i++) {
            runToEnd(s, run.id, 1);
            most = Math.max(most, s.calls.filter((c) => isLive(c) && c.direction === "outbound").length);
          }
          runs += 1;
          const vendors = s.vendors.filter((v) => v.runId === run.id);
          expect(run.status).toBe("completed");
          expect(most).toBeLessThanOrEqual(s.settings.lines);
          for (const v of vendors) expect(isTerminal(v.status)).toBe(true);
          for (const d of s.dnc) expect(s.calls.filter((c) => c.vendorId === vendors.find((v) => v.phone === d.phone)?.id && c.startedAt > d.at)).toHaveLength(0);
          const b = board(vendors, run, getSet(setId));
          expect(b.counts.qualified + b.counts.open + b.counts.out).toBe(b.rows.length);
          const ranks = b.rows.filter((r) => r.a.verdict === "qualified").map((r) => r.rank);
          expect(ranks).toEqual(ranks.map((_, i) => i + 1));
          if (target === 0) expect(vendors.some((v) => v.status === "held")).toBe(false);
          else if (run.stoppedAt == null) expect(b.counts.qualified).toBeLessThan(target);
        }
      }
    }
    expect(runs).toBeGreaterThanOrEqual(12);
  });
});

describe("the seeded demo", () => {
  const s: AppState = buildSeed(Date.UTC(2026, 11, 22, 20, 0));
  const done = s.runs.find((r) => r.status === "completed")!;

  it("opens with a finished run that has a shortlist and work left for a person", () => {
    const vendors = s.vendors.filter((v) => v.runId === done.id);
    const b = board(vendors, done, getSet(done.setId));
    expect(b.shortlist.length).toBeGreaterThanOrEqual(2);
    expect(b.shortlist.slice(0, 2).every((r) => r.vendor.review === "approved")).toBe(true);
    expect(b.counts.open).toBeGreaterThan(0);
    expect(b.counts.out).toBeGreaterThan(0);
    const kinds = nextSteps(s, done, b).map((st) => st.kind);
    expect(kinds).toContain("referral");
    expect(kinds).toContain("order");
  });

  it("exports the verdict, the total and the rank, ranked vendors first", () => {
    const lines = toCsv(s, done, getSet(done.setId)).trim().split("\n");
    expect(lines[0].startsWith("Rank,Vendor,Phone,Address,Distance (mi),Status,Verdict,Why,Total for 6,")).toBe(true);
    expect(lines[1].startsWith("1,")).toBe(true);
    expect(lines[2].startsWith("2,")).toBe(true);
    expect(lines.some((l) => l.includes("Ruled out"))).toBe(true);
  });

  it("is not read back from a state saved before the job brief existed", () => {
    expect(readSaved(JSON.stringify(s))).not.toBeNull();
    const old = JSON.parse(JSON.stringify(s));
    delete old.runs[0].qty;
    expect(readSaved(JSON.stringify(old))).toBeNull();
    const bare = JSON.parse(JSON.stringify(s));
    delete bare.vendors[0].open;
    expect(readSaved(JSON.stringify(bare))).toBeNull();
  });

  it("takes an approval back out of the ranking's low-price check", () => {
    const vendors = s.vendors.filter((v) => v.runId === done.id);
    const low = board(vendors, done, getSet(done.setId)).rows.find((r) => r.low);
    if (!low) return;
    setReview(s, low.vendor.id, "approved");
    expect(board(vendors, done, getSet(done.setId)).rows.find((r) => r.vendor.id === low.vendor.id)!.low).toBe(false);
  });
});

describe("the partner set", () => {
  const partner = getSet("partner");
  const columbus = METROS.find((m) => m.city === "Columbus" && m.state === "GA")!;
  const OK: Record<string, Answer> = {
    commercial: say("Yes", true),
    mobile: say("Yes, 2 mobile crews", true),
    price: say("$165", 165),
    availability: say("2 working days", 2),
    insurance: say("$1M general liability, certificate on request", "$1M general liability, certificate on request"),
    w9: say("Yes", true),
  };

  it("needs the certificate and the W-9, not just a price", () => {
    const { run, vendors } = fixture("partner", { location: columbus, qty: 8 });
    const check = (answers: Record<string, Answer>) => assess({ ...vendors[0], answers }, run, partner, priceStats([]));
    expect(check(OK).verdict).toBe("qualified");
    expect(check({ ...OK, insurance: say("Insured, no certificate available", "x") })).toMatchObject({ verdict: "out", reason: expect.stringContaining("Insurance") });
    expect(check({ ...OK, w9: say("No, not before a contract", false) })).toMatchObject({ verdict: "out", reason: expect.stringContaining("W-9") });
    expect(check(Object.fromEntries(Object.entries(OK).filter(([id]) => id !== "w9"))).verdict).toBe("open");
  });

  it("prices a month of installs and names the run and the job for a new market", () => {
    const { run, vendors } = fixture("partner", { location: columbus, qty: 8 });
    expect(run.name).toBe("Partner search, Columbus");
    expect(run.job).toBe("windshield installs on fleet trucks around Columbus, about eight a month, with our glass");
    expect(quote({ ...vendors[0], answers: OK }, run)?.total).toBe(165 * 8);
    expect(fill(partner.fields[2].question, { qty: 8, city: "Columbus" })).toBe("How far from Columbus do your crews travel?");
  });

  it("runs to the end with every field of the set answered by someone, and asks for a work order, not a VIN", () => {
    const { s, run } = fixture("partner", { location: columbus, qty: 8 });
    launchRun(s, run.id);
    runToEnd(s, run.id);
    const mine = s.vendors.filter((v) => v.runId === run.id);
    expect(mine.every((v) => isTerminal(v.status))).toBe(true);
    const done = mine.filter((v) => v.status === "completed");
    expect(done.length).toBeGreaterThan(2);
    for (const v of done) expect(Object.keys(v.answers).sort()).toEqual(partner.fields.map((f) => f.id).sort());
    const b = board(mine, run, partner);
    expect(b.shortlist.length).toBeGreaterThan(0);
    expect(b.shortlist[0].reasons.join(" ")).toMatch(/notice/);
    const said = s.calls.filter((c) => c.runId === run.id).flatMap((c) => c.turns.map((t) => t.text)).join(" ");
    expect(said).toContain("We are looking for installers to subcontract fleet work to");
    expect(said).not.toMatch(/VIN|job coming up/);
    expect(mine.filter((v) => v.status === "partial").every((v) => v.note?.includes("a sample work order"))).toBe(true);
  });
});

describe("the summary of a run", () => {
  it("says who can do the job, lists everyone called once, and reads the same in the email", async () => {
    const { summarize } = await import("./summary");
    const { runStats } = await import("./view");
    const s = buildSeed(TUE_10_ET);
    for (const run of s.runs.filter((r) => r.status === "completed")) {
      const set = getSet(run.setId);
      const st = runStats(s, run, set);
      const sum = summarize(s, run, set, st);
      expect(sum.headline).toBe(`${st.qualified} vendors can do the job as asked`);
      expect(sum.picks.length).toBeGreaterThan(0);
      // Every vendor that was dialled is in exactly one place.
      const called = s.vendors.filter((v) => v.runId === run.id && v.attempts > 0).map((v) => v.id).sort();
      const listed = [...st.board.rows.filter((r) => r.a.verdict === "qualified").map((r) => r.vendor.id), ...sum.open.map((o) => o.vendor.id), ...sum.out.flatMap((g) => g.rows.map((x) => x.vendor.id)), ...sum.unreached.map((u) => u.vendor.id)].sort();
      expect(listed).toEqual(called);
      expect(sum.email.subject).toContain(run.name);
      for (const r of sum.picks) expect(sum.email.body).toContain(`${r.rank}. ${r.vendor.name}: `);
      for (const step of sum.steps) expect(sum.email.body).toContain(step.text);
      expect(sum.email.body).not.toMatch(/undefined|null|NaN|\.\./);
    }
  });

  it("does not call a run finished, or a vendor confirmed, before it is", async () => {
    const { summarize } = await import("./summary");
    const { runStats } = await import("./view");
    const { s, run } = fixture();
    launchRun(s, run.id);
    const sum = summarize(s, run, installer, runStats(s, run, installer));
    expect(sum.headline).toBe("No answers yet");
    expect(sum.picks).toEqual([]);
    expect(sum.email.body).not.toContain("Best three");
  });
});
