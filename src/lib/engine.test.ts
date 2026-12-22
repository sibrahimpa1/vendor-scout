import { describe, expect, it } from "vitest";
import { advance, createRun, emptyState, isLive, isTerminal, launchRun, recall, runToEnd, skipAhead } from "./engine";
import { METROS, parseLocation } from "./geo";
import { inWindow, localTime, nextWindowOpen } from "./rules";
import { buildSeed, demoStart } from "./seed";
import type { AppState } from "./types";

// Tuesday 15 December 2026, 10:02 Eastern (15:02 UTC).
const TUE_10_ET = Date.UTC(2026, 11, 15, 15, 2);
const macon = METROS.find((m) => m.city === "Macon")!;
const la = METROS.find((m) => m.city === "Los Angeles")!;
const window = { windowStart: 8, windowEnd: 17, weekdaysOnly: true };

function started(location = macon, setId = "installer"): { s: AppState; runId: string } {
  const s = emptyState(TUE_10_ET);
  const run = createRun(s, { location, radiusMi: 40, setId });
  launchRun(s, run.id);
  return { s, runId: run.id };
}

describe("search", () => {
  it("only makes up vendors with fictional 555-01xx numbers, each one different", () => {
    const { s } = started();
    const phones = s.vendors.map((v) => v.phone);
    expect(phones.length).toBeGreaterThan(8);
    expect(new Set(phones).size).toBe(phones.length);
    for (const p of phones) expect(p).toMatch(/^\(478\) 555-01\d\d$/);
  });

  it("reads a typed location", () => {
    expect(parseLocation("tulsa, ok")).toMatchObject({ city: "Tulsa", state: "OK", tz: "America/Chicago" });
    expect(parseLocation("Macon GA")?.areaCode).toBe("478");
    expect(parseLocation("Nowhere")).toBeNull();
    expect(parseLocation("Paris, ZZ")).toBeNull();
  });
});

describe("calling rules", () => {
  it("opens the window by the vendor's own clock", () => {
    // 10:02 Eastern is 7:02 in Los Angeles: too early there, fine in Georgia.
    expect(inWindow(TUE_10_ET, "America/New_York", window)).toBe(true);
    expect(inWindow(TUE_10_ET, "America/Los_Angeles", window)).toBe(false);
    const open = nextWindowOpen(TUE_10_ET, "America/Los_Angeles", window);
    expect(localTime(open, "America/Los_Angeles").hour).toBe(8);
  });

  it("skips the weekend", () => {
    const sat = Date.UTC(2026, 11, 19, 16, 0);
    expect(inWindow(sat, "America/New_York", window)).toBe(false);
    const open = nextWindowOpen(sat, "America/New_York", window);
    expect(localTime(open, "America/New_York")).toEqual({ hour: 8, weekday: 1 });
  });

  it("does not dial a West Coast vendor before 8:00 local time", () => {
    const { s, runId } = started(la);
    advance(s, 60_000);
    expect(s.calls.length).toBe(0);
    expect(s.vendors.filter((v) => v.runId === runId && v.selected).every((v) => v.status === "waiting_window")).toBe(true);
    expect(skipAhead(s)).toBe(true);
    advance(s, 10_000);
    expect(s.calls.length).toBeGreaterThan(0);
    for (const c of s.calls) expect(inWindow(c.startedAt, la.tz, s.settings)).toBe(true);
  });
});

describe("a run", () => {
  it("never has more outbound calls on the line than there are lines", () => {
    const { s } = started();
    for (let i = 0; i < 600; i++) {
      advance(s, 2_000);
      expect(s.calls.filter((c) => isLive(c) && c.direction === "outbound").length).toBeLessThanOrEqual(s.settings.lines);
    }
  });

  it("finishes with every approved vendor in a final state", () => {
    const { s, runId } = started();
    runToEnd(s, runId);
    const run = s.runs.find((r) => r.id === runId)!;
    expect(run.status).toBe("completed");
    const vendors = s.vendors.filter((v) => v.runId === runId);
    expect(vendors.every((v) => isTerminal(v.status))).toBe(true);
    expect(vendors.filter((v) => v.status === "completed").length).toBeGreaterThanOrEqual(4);
    expect(s.calls.every((c) => c.endedAt != null && c.shown === c.turns.length)).toBe(true);
  });

  it("stops after the allowed attempts and starts every call inside calling hours", () => {
    const { s, runId } = started();
    runToEnd(s, runId);
    for (const v of s.vendors) {
      const outbound = s.calls.filter((c) => c.vendorId === v.id && c.direction === "outbound");
      expect(outbound.length).toBeLessThanOrEqual(s.settings.maxAttempts);
      for (const c of outbound) expect(inWindow(c.startedAt, v.tz, s.settings)).toBe(true);
    }
  });

  it("keeps every answer tied to the words it came from", () => {
    const { s, runId } = started();
    runToEnd(s, runId);
    const answers = s.vendors.flatMap((v) => Object.values(v.answers));
    expect(answers.length).toBeGreaterThan(20);
    for (const a of answers) {
      const call = s.calls.find((c) => c.id === a.callId)!;
      expect(call.turns[a.turn].text).toBe(a.quote);
      expect(call.turns[a.turn].who).toBe("vendor");
    }
  });
});

describe("callbacks", () => {
  it("calls back at the time the vendor asked for", () => {
    const { s, runId } = started();
    runToEnd(s, runId);
    const booked = s.callbacks.filter((c) => c.kind === "scheduled");
    expect(booked.length).toBeGreaterThan(0);
    for (const cb of booked) {
      expect(cb.status).toBe("done");
      const call = s.calls.find((c) => c.id === cb.resultCallId)!;
      expect(call.startedAt).toBeGreaterThanOrEqual(cb.dueAt!);
      expect(call.startedAt - cb.dueAt!).toBeLessThan(10 * 60_000);
      expect(call.outcome).toBe("completed");
    }
  });

  it("matches a vendor ringing back to its voicemail and finishes the questions", () => {
    const { s, runId } = started();
    runToEnd(s, runId);
    const inbound = s.calls.filter((c) => c.direction === "inbound");
    expect(inbound.length).toBeGreaterThan(0);
    for (const c of inbound) {
      const v = s.vendors.find((x) => x.id === c.vendorId)!;
      expect(v.status).toBe("completed");
      expect(c.turns.some((t) => t.text.includes(v.ref))).toBe(true);
      expect(s.callbacks.some((cb) => cb.vendorId === v.id && cb.kind === "awaiting_inbound" && cb.status === "done" && cb.resultCallId === c.id)).toBe(true);
    }
  });

  it("creates a hand-off for a person and does not call that vendor again", () => {
    const s = emptyState(TUE_10_ET);
    const run = createRun(s, { location: macon, radiusMi: 40, setId: "installer" });
    s.vendors[0].sim.persona = "wants_human";
    s.vendors.forEach((v, i) => (v.selected = i === 0));
    launchRun(s, run.id);
    runToEnd(s, run.id);
    expect(s.vendors[0].status).toBe("handoff");
    expect(s.calls.length).toBe(1);
    expect(s.callbacks).toHaveLength(1);
    expect(s.callbacks[0]).toMatchObject({ kind: "handoff", status: "open" });
  });
});

describe("do not call", () => {
  it("adds a vendor who asks to be removed, and refuses to queue it again", () => {
    const s = emptyState(TUE_10_ET);
    const run = createRun(s, { location: macon, radiusMi: 40, setId: "installer" });
    s.vendors[0].sim.persona = "declines";
    s.vendors.forEach((v, i) => (v.selected = i === 0));
    launchRun(s, run.id);
    runToEnd(s, run.id);
    const v = s.vendors[0];
    expect(v.status).toBe("declined");
    expect(s.dnc.map((d) => d.phone)).toContain(v.phone);
    recall(s, v.id);
    expect(v.status).toBe("declined");
    expect(s.calls.length).toBe(1);
  });
});

describe("the seeded demo", () => {
  it("starts on a weekday morning, Eastern", () => {
    const t = localTime(demoStart(Date.UTC(2026, 11, 20, 3, 0)), "America/New_York"); // a Sunday
    expect(t.weekday).toBeGreaterThanOrEqual(1);
    expect(t.weekday).toBeLessThanOrEqual(5);
    expect(Math.round(t.hour * 60)).toBe(8 * 60 + 35);
  });

  it("has one finished run to review and one run with live calls", () => {
    const s = buildSeed(TUE_10_ET);
    expect(s.runs.map((r) => r.status).sort()).toEqual(["completed", "running"]);
    expect(s.calls.some(isLive)).toBe(true);
    expect(s.vendors.some((v) => v.review === "approved")).toBe(true);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});
