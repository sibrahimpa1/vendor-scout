import { describe, expect, it } from "vitest";
import { advance, createRun, editAnswer, emptyState, isLive, isTerminal, launchRun, nextEventAt, readCorrection, recall, runToEnd, skipAhead } from "./engine";
import { METROS, parseLocation } from "./geo";
import { inWindow, localTime, nextWindowOpen } from "./rules";
import { readSaved } from "./saved";
import { buildSeed, demoStart } from "./seed";
import { getSet } from "./question-sets";
import { board } from "./scout";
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

  it("numbers a second run for the same place, so names stay apart", () => {
    const s = emptyState(TUE_10_ET);
    const names = [0, 1, 2].map(() => createRun(s, { location: macon, radiusMi: 40, setId: "installer" }).name);
    expect(names).toEqual(["Installer quotes, Macon", "Installer quotes, Macon (2)", "Installer quotes, Macon (3)"]);
    expect(createRun(s, { location: macon, radiusMi: 40, setId: "supplier" }).name).toBe("Supplier stock check, Macon");
  });

  it("never queues a number on the do-not-call list, even when it is found again", () => {
    const s = emptyState(TUE_10_ET);
    const first = createRun(s, { location: macon, radiusMi: 40, setId: "installer" });
    const blocked = s.vendors.find((v) => v.runId === first.id)!;
    s.dnc.push({ phone: blocked.phone, name: blocked.name, at: s.clock });
    const again = createRun(s, { location: macon, radiusMi: 40, setId: "installer" });
    const same = s.vendors.find((v) => v.runId === again.id && v.phone === blocked.phone)!;
    expect(same.selected).toBe(false);
    same.selected = true;
    launchRun(s, again.id);
    expect(same.status).toBe("skipped");
    runToEnd(s, again.id);
    expect(s.runs.find((r) => r.id === again.id)!.status).toBe("completed");
    expect(s.calls.some((c) => c.vendorId === same.id)).toBe(false);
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

  it("has two finished runs to review and one run with live calls", () => {
    const s = buildSeed(TUE_10_ET);
    expect(s.runs.map((r) => r.status).sort()).toEqual(["completed", "completed", "running"]);
    expect(s.runs.map((r) => r.setId).sort()).toEqual(["installer", "partner", "supplier"]);
    expect(s.calls.some(isLive)).toBe(true);
    expect(s.vendors.some((v) => v.review === "approved")).toBe(true);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });
});

describe("saved state", () => {
  const good = () => JSON.parse(JSON.stringify(buildSeed(TUE_10_ET)));

  it("reads back what the demo saves, also in the middle of a run", () => {
    expect(readSaved(JSON.stringify(buildSeed(TUE_10_ET)))?.runs.length).toBeGreaterThan(0);
    const { s } = started();
    advance(s, 90_000);
    expect(readSaved(JSON.stringify(s))?.calls.length).toBe(s.calls.length);
  });

  it("starts from the seed when the saved state is not one the pages can draw", () => {
    const broken: [string, (s: ReturnType<typeof good>) => void][] = [
      ["an older version", (s) => void (s.version -= 1)],
      ["a missing list", (s) => void delete s.callbacks],
      ["a list of the wrong kind", (s) => void (s.vendors = [null])],
      ["no settings", (s) => void delete s.settings],
      ["zero lines", (s) => void (s.settings.lines = 0)],
      ["a clock that is not a number", (s) => void (s.clock = "now")],
      ["a vendor from a run that is gone", (s) => void (s.vendors[0].runId = "r-missing")],
      ["a call without its turns", (s) => void delete s.calls[0].turns],
    ];
    for (const [name, damage] of broken) {
      const s = good();
      damage(s);
      expect(readSaved(JSON.stringify(s)), name).toBeNull();
    }
    for (const raw of [null, "", "{", "[]", "null", '{"version":3,"runs":[]}']) expect(readSaved(raw), String(raw)).toBeNull();
  });
});

describe("edge cases found in review", () => {
  it("does not offer a wait to skip while a vendor is due this moment", () => {
    const { s, runId } = started();
    // Let the first run reach a point where every vendor waits for a later retry.
    for (let i = 0; i < 400 && nextEventAt(s) == null; i++) advance(s, 5_000);
    expect(nextEventAt(s)).toBeGreaterThan(s.clock);
    const second = createRun(s, { location: la, radiusMi: 40, setId: "installer" });
    launchRun(s, second.id);
    expect(nextEventAt(s)).toBeNull();
    expect(runId).not.toBe(second.id);
  });

  it("still makes a booked callback when the attempt cap is one, and leaves nothing open", () => {
    let booked = 0;
    for (const location of METROS.slice(0, 6)) {
      const s = emptyState(TUE_10_ET);
      s.settings.maxAttempts = 1;
      const run = createRun(s, { location, radiusMi: 40, setId: "installer" });
      launchRun(s, run.id);
      runToEnd(s, run.id);
      expect(s.runs[0].status).toBe("completed");
      for (const cb of s.callbacks.filter((c) => c.kind === "scheduled")) {
        booked += 1;
        expect(cb.status, cb.note).not.toBe("open");
        expect(s.calls.filter((c) => c.vendorId === cb.vendorId).length).toBeGreaterThan(1);
      }
      expect(s.callbacks.filter((c) => c.status === "open" && c.kind !== "handoff")).toEqual([]);
    }
    expect(booked).toBeGreaterThan(0);
  });

  it("reads a typed correction by the type of the column", () => {
    expect(readCorrection("money", "$470 to $490")).toBe(470);
    expect(readCorrection("money", "$1,250")).toBe(1250);
    expect(readCorrection("money", "TBD, call back")).toBeNull();
    expect(readCorrection("days", "tomorrow")).toBeNull();
    expect(readCorrection("days", "3 working days")).toBe(3);
    expect(readCorrection("bool", "Yes")).toBe(true);
    expect(readCorrection("bool", "no, in shop only")).toBe(false);
    expect(readCorrection("bool", "maybe")).toBeNull();
    expect(readCorrection("text", " Net 30 ")).toBe("Net 30");
  });

  it("never ranks a correction without a number as the lowest price or the soonest start", () => {
    const { s, runId } = started();
    runToEnd(s, runId);
    const run = s.runs.find((r) => r.id === runId)!;
    const ranked = () => board(s.vendors.filter((v) => v.runId === runId), run, getSet(run.setId));
    const row = (id: string) => ranked().rows.find((r) => r.vendor.id === id)!;
    expect(ranked().shortlist.length).toBeGreaterThan(1);
    const cheapest = ranked().shortlist[0].vendor;
    editAnswer(s, cheapest.id, "price", "TBD, call back");
    expect(cheapest.answers.price.value).toBeNull();
    expect(row(cheapest.id).rank).toBeNull();
    expect(row(cheapest.id).a.verdict).toBe("open");
    const first = ranked().shortlist[0].vendor;
    expect(first.id).not.toBe(cheapest.id);
    editAnswer(s, first.id, "availability", "tomorrow");
    expect(row(first.id).rank).toBeNull();
    // A blank correction and an unknown column change nothing.
    const before = JSON.stringify(first.answers);
    editAnswer(s, first.id, "price", "   ");
    editAnswer(s, first.id, "no-such-column", "5");
    expect(JSON.stringify(first.answers)).toBe(before);
  });

  it("starts a vendor from a clean row on Call again", () => {
    let seen = 0;
    for (const location of METROS.slice(0, 8)) {
      const s = emptyState(TUE_10_ET);
      const run = createRun(s, { location, radiusMi: 40, setId: "installer" });
      launchRun(s, run.id);
      runToEnd(s, run.id);
      for (const v of s.vendors.filter((x) => x.status === "handoff" || x.status === "partial")) {
        seen += 1;
        recall(s, v.id);
        expect(v.note).toBe("");
        expect(v.review).toBe("pending");
        runToEnd(s, run.id);
        expect(s.callbacks.filter((c) => c.vendorId === v.id && c.status === "open")).toEqual([]);
        const labels = s.calls.filter((c) => c.vendorId === v.id && c.direction === "outbound").map((c) => c.attempt);
        expect(labels).toEqual(labels.map((_, i) => i + 1));
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it("reads city names and timezones the way people type them", () => {
    expect(parseLocation("winston-salem nc")?.city).toBe("Winston-Salem");
    expect(parseLocation("o'fallon, mo")?.city).toBe("O'Fallon");
    expect(parseLocation("mcallen tx")?.city).toBe("McAllen");
    expect(parseLocation("Macon, GA.")?.city).toBe("Macon");
    expect(parseLocation("el paso, tx")?.tz).toBe("America/Denver");
    expect(parseLocation("Pensacola FL")?.tz).toBe("America/Chicago");
    expect(parseLocation("Knoxville, TN")?.tz).toBe("America/New_York");
    expect(parseLocation("Nashville, TN")?.tz).toBe("America/Chicago");
    expect(parseLocation("San Juan, PR")).toBeNull();
    expect(parseLocation("GA")).toBeNull();
  });

  it("never starts the demo clock in the future", () => {
    const cases = [
      Date.UTC(2026, 11, 19, 17, 0), // Saturday noon Eastern
      Date.UTC(2026, 11, 20, 23, 0), // Sunday evening
      Date.UTC(2026, 11, 21, 11, 0), // Monday 6:00 Eastern, before the window
      Date.UTC(2026, 11, 22, 20, 0), // Tuesday afternoon
    ];
    for (const now of cases) {
      const at = demoStart(now);
      expect(at).toBeLessThanOrEqual(now);
      expect(now - at).toBeLessThan(4 * 24 * 3600_000);
      expect(Math.floor(localTime(at, "America/New_York").hour)).toBe(8);
      expect(buildSeed(now).clock).toBeLessThanOrEqual(now + 12 * 3600_000);
    }
  });
});
