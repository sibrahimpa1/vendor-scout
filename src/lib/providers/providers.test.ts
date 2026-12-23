import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../engine";
import { BUILD_COST, BUILD_HOURS, HOURLY_RATE, PHASES, monthCost, paybackMonths, runCost, saving } from "../plan";
import { getSet, QUESTION_SETS } from "../question-sets";
import type { Turn } from "../types";
import { findQuote, numberInQuote, toAnswers, type Extracted } from "./extract";
import { cell } from "../csv";
import { stateTz } from "../geo";
import { allowlist, doNotCall, liveAccess } from "./guard";
import { cleanPlaces, searchPlaces } from "./places";
import { readPostCall, refuseCall, startOutboundCall, toE164, verifyWebhook } from "./voice";

// Tuesday 15 December 2026, 10:30 in New York.
const TUE_1030_ET = Date.UTC(2026, 11, 15, 15, 30);
const SUN_1030_ET = Date.UTC(2026, 11, 13, 15, 30);
const NY = "America/New_York";

describe("places", () => {
  it("drops closed and phoneless listings and merges a shared phone", () => {
    const r = cleanPlaces([
      { id: "a", displayName: { text: "Main Glass" }, nationalPhoneNumber: "(478) 555-0101", userRatingCount: 12, businessStatus: "OPERATIONAL" },
      { id: "b", displayName: { text: "Main Glass (old listing)" }, nationalPhoneNumber: "478-555-0101", userRatingCount: 3 },
      { id: "c", displayName: { text: "Closed Glass" }, nationalPhoneNumber: "(478) 555-0102", businessStatus: "CLOSED_PERMANENTLY" },
      { id: "d", displayName: { text: "No Phone Glass" } },
    ]);
    expect(r.vendors.map((v) => v.name)).toEqual(["Main Glass"]);
    expect(r).toMatchObject({ listings: 4, duplicates: 1, noPhone: 1, closed: 1 });
  });

  it("asks only for the fields it uses and follows the next page", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ places: [{ id: "a", nationalPhoneNumber: "(478) 555-0101" }], nextPageToken: "p2" })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ places: [{ id: "b", nationalPhoneNumber: "(478) 555-0103" }] })));
    const r = await searchPlaces({ what: "auto glass installer", city: "Macon", state: "GA" }, { apiKey: "k", fetchImpl });
    expect(r.vendors).toHaveLength(2);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://places.googleapis.com/v1/places:searchText");
    expect(init.headers["X-Goog-FieldMask"]).toContain("places.nationalPhoneNumber");
    expect(JSON.parse(init.body).textQuery).toBe("auto glass installer near Macon, GA");
    expect(JSON.parse(fetchImpl.mock.calls[1][1].body).pageToken).toBe("p2");
  });
});

describe("call guards", () => {
  const v = { phone: "(478) 555-0101", attempts: 0, tz: NY };

  it("reads US numbers only", () => {
    expect(toE164("(478) 555-0101")).toBe("+14785550101");
    expect(toE164("1 478 555 0101")).toBe("+14785550101");
    expect(toE164("+44 20 7946 0000")).toBeNull();
  });

  it("allows a call inside hours to a listed number", () => {
    expect(refuseCall(v, TUE_1030_ET, DEFAULT_SETTINGS, [], ["+1 478 555 0101"])).toBeNull();
  });

  it("refuses a number that is not on the test list, and everyone when the list is empty", () => {
    expect(refuseCall(v, TUE_1030_ET, DEFAULT_SETTINGS, [], ["(478) 555-0199"])).toBe("not_on_allowlist");
    expect(refuseCall(v, TUE_1030_ET, DEFAULT_SETTINGS, [], [])).toBe("not_on_allowlist");
  });

  it("refuses do-not-call however the number is written", () => {
    expect(refuseCall(v, TUE_1030_ET, DEFAULT_SETTINGS, [{ phone: "478.555.0101" }], null)).toBe("do_not_call");
  });

  it("refuses outside hours and after the last attempt", () => {
    expect(refuseCall(v, SUN_1030_ET, DEFAULT_SETTINGS, [], null)).toBe("outside_window");
    expect(refuseCall({ ...v, attempts: DEFAULT_SETTINGS.maxAttempts }, TUE_1030_ET, DEFAULT_SETTINGS, [], null)).toBe("max_attempts");
  });

  it("keeps live routes closed without a key, with a short key and with a wrong one", () => {
    const req = (k?: string) => new Request("https://x.test/api", { headers: k ? { "x-admin-key": k } : {} });
    const key = "k".repeat(32);
    expect(liveAccess(req("anything"), {})).toBe(false);
    expect(liveAccess(req(""), { LIVE_ADMIN_KEY: "" })).toBe(false);
    expect(liveAccess(req("short"), { LIVE_ADMIN_KEY: "short" })).toBe(false);
    expect(liveAccess(req(), { LIVE_ADMIN_KEY: key })).toBe(false);
    expect(liveAccess(req(key + "x"), { LIVE_ADMIN_KEY: key })).toBe(false);
    expect(liveAccess(req(key), { LIVE_ADMIN_KEY: key })).toBe(true);
  });

  it("reads the test list and the do-not-call list from the server only", () => {
    expect(allowlist({ LIVE_CALL_ALLOWLIST: " +14785550101, ,(478) 555-0102 " })).toEqual(["+14785550101", "(478) 555-0102"]);
    expect(refuseCall(v, TUE_1030_ET, DEFAULT_SETTINGS, doNotCall({ LIVE_DO_NOT_CALL: "478-555-0101" }), null)).toBe("do_not_call");
    expect(doNotCall({})).toEqual([]);
  });

  it("takes the timezone from the state, never from free text", () => {
    expect(stateTz("ga")).toBe("America/New_York");
    expect(stateTz("CA")).toBe("America/Los_Angeles");
    expect(stateTz("Etc/GMT+12")).toBeNull();
    expect(stateTz("")).toBeNull();
  });
});

describe("voice platform", () => {
  it("sends the documented outbound call and reads the ids back", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: true, message: "ok", conversation_id: "conv_1", callSid: "CA1" })));
    const r = await startOutboundCall({ to: "(478) 555-0101", variables: { vendor_name: "Main Glass" } }, { apiKey: "k", agentId: "agent_1", phoneNumberId: "pn_1", fetchImpl });
    expect(r).toEqual({ conversationId: "conv_1", callSid: "CA1" });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.elevenlabs.io/v1/convai/twilio/outbound-call");
    expect(JSON.parse(init.body)).toEqual({
      agent_id: "agent_1",
      agent_phone_number_id: "pn_1",
      to_number: "+14785550101",
      conversation_initiation_client_data: { dynamic_variables: { vendor_name: "Main Glass" } },
    });
  });

  it("fails loudly when the platform says the call did not start", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ success: false, message: "No capacity" })));
    await expect(startOutboundCall({ to: "4785550101", variables: {} }, { apiKey: "k", agentId: "a", phoneNumberId: "p", fetchImpl })).rejects.toThrow("No capacity");
  });

  it("accepts only a fresh, correctly signed webhook", () => {
    const secret = "whsec_test";
    const body = JSON.stringify({ type: "post_call_transcription" });
    const now = 1_800_000_000_000;
    const t = Math.floor(now / 1000);
    const sig = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
    expect(verifyWebhook(body, `t=${t},v0=${sig}`, secret, now)).toBe(true);
    expect(verifyWebhook(body + " ", `t=${t},v0=${sig}`, secret, now)).toBe(false);
    expect(verifyWebhook(body, `t=${t},v0=${sig}`, "other", now)).toBe(false);
    expect(verifyWebhook(body, `t=${t},v0=${sig}`, secret, now + 31 * 60_000)).toBe(false);
    // A timestamp from the future is refused past a few minutes of clock drift.
    expect(verifyWebhook(body, `t=${t},v0=${sig}`, secret, now - 4 * 60_000)).toBe(true);
    expect(verifyWebhook(body, `t=${t},v0=${sig}`, secret, now - 6 * 60_000)).toBe(false);
    expect(verifyWebhook(body, null, secret, now)).toBe(false);
    expect(verifyWebhook(body, `t=${t},v0=zz`, secret, now)).toBe(false);
    expect(verifyWebhook(body, `t=${t},v0=${sig}junk`, secret, now)).toBe(false);
    expect(verifyWebhook(body, `t=${t},v0=${sig}`, "", now)).toBe(false);
  });

  it("reads a finished call into the demo's shapes", () => {
    const call = readPostCall({
      type: "post_call_transcription",
      data: {
        agent_id: "agent_1",
        conversation_id: "conv_1",
        status: "done",
        transcript: [
          { role: "agent", message: "Do you work on heavy trucks?", time_in_call_secs: 4 },
          { role: "user", message: " Yes, about half of what we do. ", time_in_call_secs: 9 },
          { role: "agent", message: null, time_in_call_secs: 12 },
        ],
        metadata: { call_duration_secs: 96, start_time_unix_secs: 1_800_000_000 },
        conversation_initiation_client_data: { dynamic_variables: { reference: "R-110", attempt: 2 } },
      },
    });
    expect(call).toMatchObject({ conversationId: "conv_1", agentId: "agent_1", seconds: 96, variables: { reference: "R-110", attempt: "2" } });
    expect(call!.turns).toEqual([
      { who: "agent", text: "Do you work on heavy trucks?", sec: 4 },
      { who: "vendor", text: "Yes, about half of what we do.", sec: 9 },
    ]);
    expect(readPostCall({ type: "call_initiation_failure", data: { conversation_id: "conv_2" } })).toBeNull();
  });
});

describe("extraction", () => {
  const set = getSet(QUESTION_SETS[0].id);
  const money = set.fields.find((f) => f.type === "money")!;
  const yesNo = set.fields.find((f) => f.type === "bool")!;
  const turns: Turn[] = [
    { who: "agent", text: "What would the price be per truck, about $900?", sec: 5 },
    { who: "vendor", text: "Somewhere between $464 and $514, I'd have to check the glass.", sec: 8 },
    { who: "vendor", text: "Yes, heavy trucks are about half of what we do.", sec: 4 },
  ];
  const base = { outcome: "answered" as const, callbackAt: null, summary: "" };
  const row = (field: string, o: Partial<Extracted["answers"][number]>) => ({ field, found: true, display: "", number: null, yes: null, quote: "", definite: true, ...o });

  it("finds a quote in the vendor's words only", () => {
    expect(findQuote(turns, "between $464 and $514")).toBe(1);
    expect(findQuote(turns, "HEAVY trucks are about half")).toBe(2);
    expect(findQuote(turns, "about $900")).toBe(-1);
  });

  it("matches whole words, so a short quote cannot ride on a longer word", () => {
    const t: Turn[] = [{ who: "vendor", text: "We closed yesterday for the holiday.", sec: 3 }];
    expect(findQuote(t, "yes")).toBe(-1);
    expect(findQuote(t, "closed yesterday")).toBe(0);
    expect(findQuote([{ who: "vendor", text: "Yes.", sec: 1 }], "Yes")).toBe(0);
  });

  it("looks for the number itself in the quote", () => {
    expect(numberInQuote(465, "That one runs 465 with the install.")).toBe(true);
    expect(numberInQuote(1250, "It's $1,250 a unit")).toBe(true);
    expect(numberInQuote(3, "We're about three working days out")).toBe(true);
    expect(numberInQuote(46, "That one runs 465")).toBe(false);
    expect(numberInQuote(199, "Sure, we can do that")).toBe(false);
  });

  it("does not show a price as certain when the quote does not contain it", () => {
    const answers = toAnswers({ ...base, answers: [row(money.id, { display: "$199", number: 199, quote: "Yes, heavy trucks are about half of what we do" })] }, set, turns, "c");
    expect(answers[money.id].confidence).toBe(0.5);
  });

  it("marks a hedge for checking and distrusts a quote that is not in the call", () => {
    const answers = toAnswers(
      {
        ...base,
        answers: [
          row(money.id, { display: "$464 to $514", number: 464, quote: "between $464 and $514", definite: false }),
          row(yesNo.id, { display: "Yes", yes: true, quote: "We do trucks every single day" }),
          row("not_a_question", { display: "x", quote: "x" }),
        ],
      },
      set,
      turns,
      "call_1",
    );
    expect(answers[money.id]).toMatchObject({ value: 464, display: "$464 to $514", confidence: 0.55, turn: 1, callId: "call_1" });
    expect(answers[yesNo.id]).toMatchObject({ value: true, confidence: 0.3 });
    expect(Object.keys(answers)).toHaveLength(2);
  });

  it("leaves unanswered questions out of the table", () => {
    expect(toAnswers({ ...base, answers: [row(money.id, { found: false })] }, set, turns, "c")).toEqual({});
  });
});

describe("the proposal's numbers", () => {
  it("add up", () => {
    expect(BUILD_HOURS).toBe(PHASES.reduce((n, p) => n + p.hours, 0));
    expect(BUILD_COST).toBe(BUILD_HOURS * HOURLY_RATE);
  });

  it("cost more for more vendors, and nothing for none", () => {
    const pilot = monthCost(300);
    const regular = monthCost(1000, true);
    expect(regular.total).toBeGreaterThan(pilot.total);
    // The paid database is the only difference between a pilot month and a regular one of the same size.
    expect(monthCost(300, true).total - pilot.total).toBe(25);
    expect(pilot.total).toBeGreaterThan(0);
  });
});

describe("what the agent gives back", () => {
  it("counts a person's time by hand against the time left to review", () => {
    const month = saving(1000, monthCost(1000, true).total);
    expect(month.byHand).toBe(100);
    expect(month.hoursBack).toBeCloseTo(100 - 1000 / 60, 5);
    expect(month.perHourBack).toBeCloseTo(month.services / month.hoursBack, 5);
    // One run pays for its minutes and calls only, not for the monthly plans.
    expect(runCost(12)).toBeGreaterThan(1);
    expect(runCost(12)).toBeLessThan(monthCost(12).total);
    expect(runCost(24)).toBeCloseTo(runCost(12) * 2, 5);
  });

  it("covers the build only when an hour is worth more than it costs to give back", () => {
    const month = saving(1000, monthCost(1000, true).total);
    expect(paybackMonths(month, month.perHourBack)).toBeNull();
    expect(paybackMonths(month, 1)).toBeNull();
    const at20 = paybackMonths(month, 20)!;
    expect(at20).toBeCloseTo(BUILD_COST / (month.hoursBack * 20 - month.services), 5);
    expect(paybackMonths(month, 40)!).toBeLessThan(at20);
  });
});

describe("csv cells", () => {
  it("stops a value from running as a formula, also behind spaces, a tab or a carriage return", () => {
    for (const bad of ["=1+1", "+1", "-1", "@SUM(A1)", "  =1+1", "\t=1+1", "\r=1+1"]) expect(cell(bad).replace(/^"/, "")[0]).toBe("'");
    expect(cell("Net 30")).toBe("Net 30");
    expect(cell(425)).toBe("425");
  });

  it("quotes commas, quotes and line breaks", () => {
    expect(cell('Dunn & Sons, "Glass"')).toBe('"Dunn & Sons, ""Glass"""');
    expect(cell("line one\nline two")).toBe('"line one\nline two"');
    expect(cell("a\rb")).toBe('"a\rb"');
    expect(cell(null)).toBe("");
  });
});
