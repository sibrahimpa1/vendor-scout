import { describe, expect, it } from "vitest";
import { LIVE_SET_ID, liveFit, toAnswer, toOutcome } from "./live-call";
import { getSet } from "./question-sets";

const set = getSet(LIVE_SET_ID);
const field = (id: string) => set.fields.find((f) => f.id === id)!;

describe("answers the voice agent reports", () => {
  it("reads yes and no, dollars and days into table values", () => {
    expect(toAnswer(field("commercial"), { value: "yes", display: "Yes", quote: "Yeah, we do trucks.", sure: true }, 3)).toMatchObject({ value: true, display: "Yes", confidence: 0.92, turn: 3 });
    expect(toAnswer(field("mobile"), { value: "No", display: "No, in shop only", quote: "Shop only.", sure: true }, 0)?.value).toBe(false);
    expect(toAnswer(field("price"), { value: "$1,250", display: "$1,250", quote: "Twelve fifty, so 1,250 each.", sure: true }, 0)).toMatchObject({ value: 1250, confidence: 0.92 });
    expect(toAnswer(field("availability"), { value: 2, display: "2 working days", quote: "Thursday.", sure: true }, 0)?.value).toBe(2);
  });

  it("marks for a check what the vendor was not sure of, and a price that is not in the vendor's words", () => {
    expect(toAnswer(field("price"), { value: "500", display: "$480 to $520", quote: "Between 480 and 520.", sure: false }, 0)?.confidence).toBeLessThan(0.7);
    expect(toAnswer(field("price"), { value: "450", display: "$450", quote: "It's 540 a truck.", sure: true }, 0)?.confidence).toBeLessThan(0.7);
    // Spoken as words: nothing to compare the number with, so the agent's own judgement stands.
    expect(toAnswer(field("price"), { value: "540", display: "$540", quote: "Five forty installed.", sure: true }, 0)?.confidence).toBeGreaterThan(0.7);
    expect(toAnswer(field("commercial"), { value: "maybe", display: "Sometimes", quote: "Depends.", sure: true }, 0)).toMatchObject({ value: null, confidence: 0.55 });
    expect(toAnswer(field("price"), { value: "call me", display: "TBD", quote: "", sure: true }, 0)).toMatchObject({ value: null, confidence: 0.55 });
  });

  it("drops what it cannot use and keeps long text inside bounds", () => {
    expect(toAnswer(field("warranty"), null, 0)).toBeNull();
    expect(toAnswer(field("warranty"), "lifetime", 0)).toBeNull();
    expect(toAnswer(field("warranty"), { value: "", display: "  ", quote: "x" }, 0)).toBeNull();
    const long = toAnswer(field("warranty"), { value: "x".repeat(500), display: "y".repeat(500), quote: "z".repeat(900), sure: true }, 0)!;
    expect(long.display.length).toBe(90);
    expect(long.quote.length).toBe(260);
    expect(toAnswer(field("contact"), { value: {}, display: "Dale\n  Carter", quote: [], sure: "yes" }, 0)).toMatchObject({ display: "Dale Carter", quote: "" });
  });

  it("accepts only the ways a call can end", () => {
    expect(toOutcome({ outcome: "callback_requested", note: "Ask for Dale at 2 pm" })).toEqual({ outcome: "callback_requested", note: "Ask for Dale at 2 pm" });
    expect(toOutcome({ outcome: "voicemail", note: "" })).toBeNull();
    expect(toOutcome({ outcome: "<script>", note: "x" })).toBeNull();
    expect(toOutcome(undefined)).toBeNull();
    expect(toOutcome({ outcome: "completed" })).toEqual({ outcome: "completed", note: "" });
  });
});

describe("the fit shown beside a live call", () => {
  const a = (id: string, raw: object) => toAnswer(field(id), raw, 0)!;
  const full = {
    commercial: a("commercial", { value: "yes", display: "Yes", quote: "Yes.", sure: true }),
    mobile: a("mobile", { value: "yes", display: "Yes, within 50 mi", quote: "We come out.", sure: true }),
    price: a("price", { value: "500", display: "$500", quote: "500 each.", sure: true }),
    availability: a("availability", { value: "2", display: "2 working days", quote: "Two days.", sure: true }),
    adas: a("adas", { value: "In house", display: "In house", quote: "We do it here.", sure: true }),
  };

  it("uses the same checks as a run: qualified, open and out", () => {
    expect(liveFit(full)).toMatchObject({ a: { verdict: "qualified" }, quote: { total: 3000, firm: true }, days: 2 });
    expect(liveFit({ ...full, price: a("price", { value: "500", display: "$480 to $520", quote: "480 to 520.", sure: false }) }).a.verdict).toBe("open");
    expect(liveFit({ commercial: a("commercial", { value: "no", display: "No, cars only", quote: "Cars only.", sure: true }) }).a.verdict).toBe("out");
    expect(liveFit({}).a.verdict).toBe("open");
  });
});
