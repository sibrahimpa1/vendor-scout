import { describe, expect, it } from "vitest";
import { createRun, emptyState, launchRun } from "./engine";
import { METROS } from "./geo";
import { isOwnShop, milesBetween, readHours, type Found } from "./listings";
import type { PlaceVendor } from "./providers/places";

const macon = METROS.find((m) => m.city === "Macon")!;
const CENTRE = { lat: 32.8407, lng: -83.6324 };

const place = (patch: Partial<PlaceVendor>): PlaceVendor => ({
  placeId: "p",
  name: "Middle Georgia Auto Glass",
  address: "100 Riverside Dr, Macon, GA 31201, USA",
  phone: "(478) 555-0100",
  rating: 4.6,
  reviews: 120,
  hours: ["Monday: 8:00\u202fAM\u2009–\u20095:00\u202fPM", "Saturday: Closed"],
  website: null,
  lat: 32.85,
  lng: -83.63,
  type: "car_repair",
  ...patch,
});

const found = (vendors: PlaceVendor[]): Found => ({ vendors, centre: CENTRE, listings: vendors.length + 2, duplicates: 1, noPhone: 1, closed: 0 });

describe("real listings", () => {
  it("reads the hours a listing shows", () => {
    expect(readHours(["Monday: 8:00\u202fAM\u2009–\u20095:30\u202fPM", "Saturday: 9:00 AM – 1:00 PM"])).toEqual({ text: "Mon to Sat, 8:00 to 5:30", open: { from: 8, to: 17.5, sat: true } });
    expect(readHours(["Monday: 1:00 – 5:00 PM"]).open).toEqual({ from: 13, to: 17, sat: false });
    expect(readHours(["Monday: Open 24 hours"]).open).toEqual({ from: 0, to: 24, sat: false });
    expect(readHours(["Monday: Closed"])).toEqual({ text: "Hours not listed", open: { from: 9, to: 17, sat: false } });
    expect(readHours(undefined).text).toBe("Hours not listed");
  });

  it("measures distance in miles", () => {
    // Macon to Atlanta is about 75 miles in a straight line.
    const miles = milesBetween(CENTRE, { lat: 33.749, lng: -84.388 });
    expect(miles).toBeGreaterThan(70);
    expect(miles).toBeLessThan(82);
  });

  it("knows the company's own shop", () => {
    expect(isOwnShop("GWM Commercial Auto Glass", "Commercial Auto Glass Co.")).toBe(true);
    expect(isOwnShop("Safelite", "Commercial Auto Glass Co.")).toBe(false);
  });

  it("builds a run from listings: in range, best match first, own shop unticked", () => {
    const s = emptyState(Date.UTC(2026, 11, 15, 15, 2));
    const run = createRun(s, {
      location: macon,
      radiusMi: 40,
      setId: "installer",
      found: found([
        place({ name: "Plain Repair Shop", phone: "(478) 555-0101" }),
        place({ name: "Bibb Truck & Fleet Glass", phone: "(478) 555-0102" }),
        place({ name: "GWM Commercial Auto Glass", phone: "(478) 555-0103" }),
        place({ name: "Atlanta Glass", phone: "(404) 555-0104", lat: 33.749, lng: -84.388 }),
        place({ name: "No Phone Glass", phone: "" }),
      ]),
    });
    const vendors = s.vendors.filter((v) => v.runId === run.id);
    expect(run.live).toBe(true);
    expect(vendors.map((v) => v.name)).toEqual(["Bibb Truck & Fleet Glass", "GWM Commercial Auto Glass", "Plain Repair Shop"]);
    expect(run.searchStats.outside).toBe(1);
    expect(vendors.find((v) => v.name.startsWith("GWM"))!.selected).toBe(false);
    expect(vendors[0]).toMatchObject({ source: "Google Places", city: "Macon", state: "GA", hours: "Mon to Fri, 8:00 to 5:00", address: "100 Riverside Dr, Macon" });
    expect(vendors[0].distanceMi).toBeLessThan(2);
  });

  it("never starts calls on real listings", () => {
    const s = emptyState(Date.UTC(2026, 11, 15, 15, 2));
    const run = createRun(s, { location: macon, radiusMi: 40, setId: "installer", found: found([place({})]) });
    launchRun(s, run.id);
    expect(run.status).toBe("draft");
    expect(s.vendors.every((v) => v.status === "found")).toBe(true);
    expect(s.calls).toHaveLength(0);
  });

  it("survives a malformed answer", () => {
    const s = emptyState(Date.UTC(2026, 11, 15, 15, 2));
    const bad = { vendors: [null, { name: 5 }, place({})], centre: { lat: "x" }, listings: "many" } as unknown as Found;
    const run = createRun(s, { location: macon, radiusMi: 40, setId: "installer", found: bad });
    expect(s.vendors.filter((v) => v.runId === run.id)).toHaveLength(1);
    expect(run.searchStats.listings).toBe(0);
  });
});
