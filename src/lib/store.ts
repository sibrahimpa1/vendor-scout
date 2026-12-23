"use client";

// The demo's state lives in this browser: one object, saved to localStorage, moved forward by a
// timer that calls the engine. Nothing is sent to a server. In a live build the same shapes come
// from the database and the timer is replaced by the voice platform's webhooks.

import { useSyncExternalStore } from "react";
import { addToCalls, advance, callHeld, closeCallback, createRun, editAnswer, hasWork, launchRun, nextEventAt, onDnc, recall, setReview, setRunPaused, skipAhead, type NewRun } from "./engine";
import { readSaved } from "./saved";
import { buildSeed } from "./seed";
import type { AppState, Priority, Settings, Vendor } from "./types";

const KEY = "vendor-scout-state";
/** While no call is on the line the clock runs at least this many times faster, so waits pass in seconds. */
const IDLE_BOOST = 25;
const TICK_MS = 250;

let state: AppState | null = null;
let timer: ReturnType<typeof setInterval> | null = null;
let lastTick = 0;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function save() {
  if (!state) return;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked: the demo still works for this visit.
  }
}

function saveSoon() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    save();
  }, 1500);
}

function load(): AppState {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    // Storage blocked: the demo runs from the seed for this visit.
  }
  return readSaved(raw) ?? buildSeed(Date.now());
}

/** Change the state. Every change goes through here, so it is saved and the pages redraw. */
export function act(fn: (s: AppState) => void) {
  if (!state) return;
  const next = structuredClone(state);
  fn(next);
  state = next;
  saveSoon();
  emit();
}

function tick() {
  const now = performance.now();
  const real = Math.min(now - lastTick, 1000);
  lastTick = now;
  // Only the tab in front runs the clock. A tab in the background follows it through storage.
  if (!state || state.paused || document.hidden || !hasWork(state)) return;
  let ms = real * state.speed;
  const next = nextEventAt(state);
  // Nothing on the line: run fast, and cover a long wait (a retry gap, a night) in a few seconds.
  if (next != null) ms = Math.min(Math.max(ms * IDLE_BOOST, (next - state.clock) / 10), next - state.clock);
  act((s) => advance(s, Math.max(1, ms)));
}

function start() {
  if (timer) return;
  if (!state) state = load();
  lastTick = performance.now();
  timer = setInterval(tick, TICK_MS);
  window.addEventListener("pagehide", save);
  // Leaving the tab: write what is pending now, since its clock stops while it is hidden.
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) save();
  });
  window.addEventListener("storage", follow);
  emit();
}

/**
 * Another tab saved the demo. Take its state when it is further along, so two tabs show the same
 * runs and one tab's save never wipes out a run made in the other.
 */
function follow(e: StorageEvent) {
  if (e.key !== KEY || !state) return;
  const theirs = readSaved(e.newValue);
  if (!theirs || theirs.seq < state.seq || (theirs.seq === state.seq && theirs.clock <= state.clock)) return;
  state = theirs;
  emit();
}

function subscribe(l: () => void) {
  listeners.add(l);
  // The first page to mount starts the clock; it keeps running across navigations.
  if (typeof window !== "undefined") queueMicrotask(start);
  return () => {
    listeners.delete(l);
  };
}

const snapshot = () => state;
const serverSnapshot = () => null;

/** The whole demo state, or null before it has loaded in this browser. */
export function useApp(): AppState | null {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

export const actions = {
  newRun(input: NewRun): string {
    let id = "";
    act((s) => {
      id = createRun(s, input).id;
    });
    return id;
  },
  toggleVendor(vendorId: string, selected: boolean) {
    act((s) => {
      const v = s.vendors.find((x) => x.id === vendorId);
      if (v && v.status === "found" && !(selected && onDnc(s, v.phone))) v.selected = selected;
    });
  },
  launch: (runId: string) => act((s) => launchRun(s, runId)),
  pauseRun: (runId: string, paused: boolean) => act((s) => setRunPaused(s, runId, paused)),
  review: (vendorId: string, review: Vendor["review"]) => act((s) => setReview(s, vendorId, review)),
  editAnswer: (vendorId: string, field: string, display: string) => act((s) => editAnswer(s, vendorId, field, display)),
  note(vendorId: string, note: string) {
    act((s) => {
      const v = s.vendors.find((x) => x.id === vendorId);
      if (v) v.note = note;
    });
  },
  recall: (vendorId: string) => act((s) => recall(s, vendorId)),
  addToCalls: (vendorId: string) => act((s) => addToCalls(s, vendorId)),
  callHeld: (runId: string) => act((s) => callHeld(s, runId)),
  setPriority: (runId: string, priority: Priority) =>
    act((s) => {
      const run = s.runs.find((r) => r.id === runId);
      if (run) run.priority = priority;
    }),
  closeCallback: (id: string, status: "done" | "cancelled") => act((s) => closeCallback(s, id, status)),
  skip: () => act((s) => void skipAhead(s)),
  setSpeed: (speed: number) => act((s) => void (s.speed = speed)),
  setPaused: (paused: boolean) => act((s) => void (s.paused = paused)),
  settings: (patch: Partial<Settings>) => act((s) => void Object.assign(s.settings, patch)),
  removeDnc: (phone: string) => act((s) => void (s.dnc = s.dnc.filter((d) => d.phone !== phone))),
  reset() {
    state = buildSeed(Date.now());
    save();
    emit();
  },
};
