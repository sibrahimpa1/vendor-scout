// Calling rules, written as code so the agent cannot talk its way around them:
// when a vendor may be called, how often, and who is never called again.

import type { Hours, Settings } from "./types";

const partsFmt = new Map<string, Intl.DateTimeFormat>();

/** Hour (0 to 23, with minutes as a fraction) and weekday (0 = Sunday) in a timezone. */
export function localTime(at: number, tz: string): { hour: number; weekday: number } {
  let f = partsFmt.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "numeric", weekday: "short", hourCycle: "h23" });
    partsFmt.set(tz, f);
  }
  const parts = f.formatToParts(new Date(at));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { hour: Number(get("hour")) + Number(get("minute")) / 60, weekday };
}

export interface Window extends Pick<Settings, "windowStart" | "windowEnd" | "weekdaysOnly"> {
  /** Set when the window is narrowed to one shop's opening days. */
  noSaturday?: boolean;
  noSunday?: boolean;
}

/** True when a vendor in this timezone may be called at this moment. */
export function inWindow(at: number, tz: string, s: Window): boolean {
  const { hour, weekday } = localTime(at, tz);
  if (s.weekdaysOnly && (weekday === 0 || weekday === 6)) return false;
  if ((s.noSaturday && weekday === 6) || (s.noSunday && weekday === 0)) return false;
  return hour >= s.windowStart && hour < s.windowEnd;
}

/**
 * The calling hours for one shop: the calling rules, narrowed to the hours the shop is open.
 * When the two do not overlap at all the rules alone apply, so the vendor is still tried.
 */
export function shopWindow(s: Window, h: Hours | null | undefined): Window {
  if (!h) return s;
  const windowStart = Math.max(s.windowStart, h.from);
  const windowEnd = Math.min(s.windowEnd, h.to);
  if (windowStart >= windowEnd) return s;
  return { windowStart, windowEnd, weekdaysOnly: s.weekdaysOnly, noSaturday: !h.sat, noSunday: true };
}

const STEP = 5 * 60_000;

/** The first moment at or after `at` when the window is open. Looks at most eight days ahead. */
export function nextWindowOpen(at: number, tz: string, s: Window): number {
  if (inWindow(at, tz, s)) return at;
  let t = Math.ceil(at / STEP) * STEP;
  for (let i = 0; i < (8 * 24 * 60) / 5; i++, t += STEP) if (inWindow(t, tz, s)) return t;
  return t;
}

/** Why a number may not be dialled right now, or null when it may. */
export function blockReason(
  v: { phone: string; attempts: number; tz: string; open?: Hours | null },
  at: number,
  s: Settings,
  dnc: { phone: string }[],
): "do_not_call" | "max_attempts" | "outside_window" | "shop_closed" | null {
  if (dnc.some((d) => d.phone === v.phone)) return "do_not_call";
  if (v.attempts >= s.maxAttempts) return "max_attempts";
  if (!inWindow(at, v.tz, s)) return "outside_window";
  if (!inWindow(at, v.tz, shopWindow(s, v.open))) return "shop_closed";
  return null;
}

export function formatTime(at: number, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(at));
}

export function formatDay(at: number, tz: string): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" }).format(new Date(at));
}

/** "2:15 PM" for today in that timezone, "Wed 9:00 AM" for another day. */
export function formatWhen(at: number, now: number, tz: string): string {
  const sameDay = formatDay(at, tz) === formatDay(now, tz);
  if (sameDay) return formatTime(at, tz);
  const wd = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(new Date(at));
  return `${wd} ${formatTime(at, tz)}`;
}

export function hourLabel(h: number): string {
  const hh = Math.floor(h);
  const mm = Math.round((h - hh) * 60);
  const ap = hh >= 12 ? "PM" : "AM";
  const h12 = hh % 12 === 0 ? 12 : hh % 12;
  return mm ? `${h12}:${String(mm).padStart(2, "0")} ${ap}` : `${h12}:00 ${ap}`;
}
