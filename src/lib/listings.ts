// Real listings from the places provider, turned into the vendors of a run.
// The listings arrive over the network, so every value is read defensively.

import { stateTz } from "./geo";
import type { PlaceVendor } from "./providers/places";
import type { Hours, Run, Vendor } from "./types";

export interface Centre {
  lat: number;
  lng: number;
}

/** What the search route answers with. */
export interface Found {
  vendors: PlaceVendor[];
  /** The middle of the searched city, when the provider gave it. */
  centre: Centre | null;
  listings: number;
  duplicates: number;
  noPhone: number;
  closed: number;
}

const MAX_VENDORS = 40;
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const rad = (d: number) => (d * Math.PI) / 180;

export function milesBetween(a: Centre, b: Centre): number {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
}

/** Compass bearing from a to b, 0 to 359. */
export function bearingFrom(a: Centre, b: Centre): number {
  const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng));
  return (Math.round((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
}

const clock = (h: number) => `${Math.floor(h) % 12 || 12}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

/**
 * Weekday lines of a listing ("Monday: 8:00 AM – 5:00 PM") to one line for the screen and numbers
 * for the scheduler. Monday stands for the working week. A listing without hours gets 9 to 5,
 * the cautious window.
 */
export function readHours(lines: unknown): { text: string; open: Hours } {
  const days = (Array.isArray(lines) ? lines : []).filter((l): l is string => typeof l === "string").map((l) => l.replace(/[\u00a0\u2009\u202f]/g, " "));
  const monday = days.find((l) => /^monday/i.test(l)) ?? "";
  const sat = days.some((l) => /^saturday/i.test(l) && !/closed/i.test(l));
  if (/24 hours/i.test(monday)) return { text: `Mon to ${sat ? "Sat" : "Fri"}, open 24 hours`, open: { from: 0, to: 24, sat } };
  const times = [...monday.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?/gi)];
  if (times.length < 2) return { text: "Hours not listed", open: { from: 9, to: 17, sat: false } };
  const first = times[0];
  const last = times[times.length - 1];
  const hour = (m: RegExpMatchArray, fallback: string) => {
    const half = (m[3] ?? fallback).toUpperCase();
    return (Number(m[1]) % 12) + (half === "PM" ? 12 : 0) + Number(m[2] ?? 0) / 60;
  };
  // "1:00 – 5:00 PM" names the half of the day once, at the end.
  const to = hour(last, "PM");
  const from = hour(first, last[3] ?? "AM");
  if (!(from < to)) return { text: "Hours not listed", open: { from: 9, to: 17, sat: false } };
  return { text: `Mon to ${sat ? "Sat" : "Fri"}, ${clock(from)} to ${clock(to)}`, open: { from, to, sat } };
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b(co|inc|llc|ltd|company)\b\.?/g, "")
    .replace(/[^a-z0-9]/g, "");

/** True when a listing is the company the agent calls for. */
export function isOwnShop(name: string, company: string): boolean {
  const a = plain(name);
  const b = plain(company);
  return b.length >= 6 && a.length >= 6 && (a.includes(b) || b.includes(a));
}

/**
 * The vendors of a run from real listings: nearest-match first, listings outside the radius left
 * out, and the company's own shop unticked. They carry no demo behaviour, so nothing can play a
 * call for them.
 */
export function vendorsFromListings(run: Run, found: Found, company: string, nextId: () => string): { vendors: Vendor[]; stats: Run["searchStats"] } {
  const raw = (Array.isArray(found.vendors) ? found.vendors : []).slice(0, MAX_VENDORS);
  const lat = num(found.centre?.lat);
  const lng = num(found.centre?.lng);
  const centre = lat != null && lng != null ? { lat, lng } : null;
  const prefix = run.location.city.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase();
  let outside = 0;
  const vendors: Vendor[] = [];
  for (const p of raw) {
    const name = text(p?.name, 80);
    const phone = text(p?.phone, 24);
    if (!name || phone.replace(/\D/g, "").length < 10) continue;
    const at = num(p.lat) != null && num(p.lng) != null ? { lat: p.lat!, lng: p.lng! } : null;
    const distance = centre && at ? Math.round(milesBetween(centre, at) * 10) / 10 : 0;
    if (centre && at && distance > run.radiusMi) {
      outside++;
      continue;
    }
    // "1073 Clinton Rd, Macon, GA 31211, USA"
    const address = text(p.address, 140).replace(/,\s*USA$/i, "");
    const place = address.match(/,\s*([^,]+),\s*([A-Z]{2})\s+\d{5}/);
    const state = place?.[2] ?? run.location.state;
    const rating = num(p.rating) ?? 0;
    const reviews = Math.max(0, Math.round(num(p.reviews) ?? 0));
    const own = isOwnShop(name, company);
    const keyword = /truck|fleet|commercial|heavy|wholesale|supply|distribut|warehouse/i.test(name);
    const glass = /glass|windshield/i.test(name);
    const hours = readHours(p.hours);
    vendors.push({
      id: nextId(),
      runId: run.id,
      name,
      phone,
      address: address.replace(/,\s*[A-Z]{2}\s+\d{5}(-\d{4})?$/, ""),
      city: place?.[1] ?? run.location.city,
      state,
      tz: stateTz(state) ?? run.location.tz,
      distanceMi: distance,
      bearing: centre && at ? bearingFrom(centre, at) : 0,
      rating,
      reviews,
      hours: hours.text,
      open: hours.open,
      source: "Google Places",
      match: Math.max(20, Math.min(98, Math.round((keyword ? 78 : glass ? 60 : 42) + (reviews ? (rating - 4) * 14 : -4) - (distance / run.radiusMi) * 12 + Math.min(6, Math.log10(reviews + 1) * 3)))),
      matchNote: own ? "Looks like your own shop. Left unticked" : keyword ? "Listing names trucks, fleets or wholesale" : glass ? "Auto glass listing" : "Listing does not name glass",
      selected: !own,
      status: "found",
      attempts: 0,
      nextActionAt: null,
      answers: {},
      review: "pending",
      note: "",
      lastOutcome: "",
      ref: "",
      known: null,
      referredBy: [],
      sim: { persona: "no_answer", seed: 0, truth: {}, greeter: "", contact: "", referral: "", reachable: false },
    });
  }
  vendors.sort((a, b) => b.match - a.match);
  vendors.forEach((v, i) => (v.ref = `${prefix}-${100 + i + 1}`));
  const count = (n: unknown) => Math.max(0, Math.round(num(n) ?? 0));
  return { vendors, stats: { listings: count(found.listings), duplicates: count(found.duplicates), noPhone: count(found.noPhone), outside } };
}
