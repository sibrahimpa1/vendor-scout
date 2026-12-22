// First load of the demo: one finished run to review and one run in progress, so there is
// something on every page. Both are produced by the real engine, not written by hand.

import { advance, createRun, emptyState, launchRun, runToEnd, setReview } from "./engine";
import { METROS } from "./geo";
import { nextWindowOpen } from "./rules";
import type { AppState } from "./types";

const ET = "America/New_York";

/** 8:35 in the morning, Eastern, on the latest working day that has already started. */
export function demoStart(now: number): number {
  // Step back a day at a time until the 8:35 found is behind us: early in the morning and at the
  // weekend the first candidate is still ahead.
  for (let back = 18; back <= 18 + 24 * 4; back += 24) {
    const at = nextWindowOpen(now - back * 3600_000, ET, { windowStart: 8 + 35 / 60, windowEnd: 9, weekdaysOnly: true });
    if (at <= now) return at;
  }
  return now;
}

export function buildSeed(now: number): AppState {
  const s = emptyState(demoStart(now));
  const macon = METROS.find((m) => m.city === "Macon")!;
  const savannah = METROS.find((m) => m.city === "Savannah")!;

  const first = createRun(s, { location: macon, radiusMi: 40, setId: "installer" });
  advance(s, 4 * 60_000);
  launchRun(s, first.id);
  runToEnd(s, first.id);
  // A reviewer has started on the table: the two cheapest clean rows are approved.
  const priced = s.vendors
    .filter((v) => v.runId === first.id && v.status === "completed" && (v.answers.price?.confidence ?? 0) >= 0.7)
    .sort((a, b) => Number(a.answers.price.value) - Number(b.answers.price.value));
  for (const v of priced.slice(0, 2)) setReview(s, v.id, "approved");

  advance(s, 6 * 60_000);
  const second = createRun(s, { location: savannah, radiusMi: 50, setId: "supplier" });
  advance(s, 2 * 60_000);
  launchRun(s, second.id);
  // Let the first calls get going, so the opening screen shows live lines.
  advance(s, 40_000);
  return s;
}
