// Reading the saved demo state back. The browser's storage can hold anything: an older shape
// from before a deploy, a half-written value, something edited by hand. A state the pages cannot
// draw is thrown away and the demo starts from the seed.

import { STATE_VERSION } from "./engine";
import type { AppState } from "./types";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const SETTING_NUMBERS = ["windowStart", "windowEnd", "maxAttempts", "retryGapMin", "lines"] as const;
const SETTING_TEXT = ["company", "agentName", "callbackNumber"] as const;
const LISTS = ["runs", "vendors", "calls", "callbacks", "dnc", "activity"] as const;

/** The saved state when it is whole, or null when it should be replaced by the seed. */
export function readSaved(raw: string | null): AppState | null {
  if (!raw) return null;
  let s: unknown;
  try {
    s = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(s) || s.version !== STATE_VERSION) return null;
  if (!isNumber(s.clock) || !isNumber(s.seq) || !isNumber(s.speed) || s.speed <= 0 || typeof s.paused !== "boolean") return null;
  if (!LISTS.every((k) => Array.isArray(s[k]) && (s[k] as unknown[]).every(isObject))) return null;

  const set = s.settings;
  if (!isObject(set) || !SETTING_NUMBERS.every((k) => isNumber(set[k])) || !SETTING_TEXT.every((k) => typeof set[k] === "string")) return null;
  if ((set.lines as number) < 1 || (set.maxAttempts as number) < 1) return null;

  const state = s as unknown as AppState;
  const runs = new Set(state.runs.map((r) => r.id));
  const vendors = new Set(state.vendors.map((v) => v.id));
  const whole =
    state.runs.every((r) => typeof r.id === "string" && isObject(r.location) && typeof r.status === "string" && isNumber(r.qty) && r.qty >= 1 && isNumber(r.target) && Array.isArray(r.needs) && typeof r.priority === "string") &&
    state.vendors.every((v) => runs.has(v.runId) && isObject(v.answers) && isObject(v.sim) && typeof v.status === "string" && typeof v.tz === "string" && isObject(v.open) && Array.isArray(v.referredBy)) &&
    state.calls.every((c) => runs.has(c.runId) && vendors.has(c.vendorId) && Array.isArray(c.turns) && isNumber(c.shown) && isObject(c.after)) &&
    state.callbacks.every((c) => runs.has(c.runId) && vendors.has(c.vendorId));
  return whole ? state : null;
}
