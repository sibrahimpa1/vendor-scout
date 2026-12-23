import { describe, expect, it } from "vitest";
import { createRun, emptyState, launchRun } from "./engine";
import { METROS } from "./geo";
import { isOwnShop, listingFit, milesBetween, readHours, type Found } from "./listings";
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
  types: ["car_repair"],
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
    // A repair shop that is not a glass shop stays on the list, last and unticked.
    expect(vendors[2]).toMatchObject({ selected: false, matchNote: "Nothing on the listing says glass. Left unticked" });
    expect(vendors[0]).toMatchObject({ source: "Google Places", city: "Macon", state: "GA", hours: "Mon to Fri, 8:00 to 5:00", address: "100 Riverside Dr, Macon" });
    expect(vendors[0].distanceMi).toBeLessThan(2);
  });

  it("scores a listing on what it says, not on the category every garage shares", () => {
    const fit = (name: string, types = ["car_repair"], set = "installer", website: string | null = null) => listingFit({ name, website, types }, set);
    // Names from a real search of Macon, GA. A truck garage is not a glass shop.
    expect(fit("Truck & Trailer of Macon")).toMatchObject({ call: false });
    expect(fit("Dubs Big Rig Repair")).toMatchObject({ call: false });
    expect(fit("Middle Georgia Freightliner-Isuzu", ["truck_dealer", "auto_parts_store", "car_repair"]).score).toBeLessThan(fit("Auto Glass Now").score);
    expect(fit("Bibb Truck & Fleet Glass").score).toBeGreaterThan(fit("Auto Glass Now").score);
    expect(fit("Safelite", [])).toMatchObject({ call: true });
    expect(fit("Macon Windshield")).toMatchObject({ call: true, note: "Auto glass shop" });
    // "Glass" under car repair is auto glass. "Glass" under nothing is called, but ranked lower.
    expect(fit("Macon Discount Glass Inc").note).toBe("Auto glass shop");
    expect(fit("Glass Technologies", ["corporate_office"])).toMatchObject({ call: true, note: "Glass shop. Auto glass not confirmed" });
    expect(fit("Glass Technologies", ["corporate_office"]).score).toBeLessThan(fit("Macon Discount Glass Inc").score);
    // The website can say glass when the name does not.
    expect(fit("Peach State Mobile Service", ["car_repair"], "installer", "https://www.peachstateautoglass.example/")).toMatchObject({ call: true });
    expect(fit("Peach State Mobile Service", ["car_repair"], "installer", "not a url")).toMatchObject({ call: false });
    // Glass for buildings is a different trade.
    expect(fit("Oconee Glass & Mirror Co", ["building_materials_store"])).toMatchObject({ call: false, note: "Looks like building glass, not auto glass. Left unticked" });
    expect(fit("Cordele Glass and Showers LLC")).toMatchObject({ call: false });
    expect(fit("Brent's Auto Glass & Mirror", ["building_materials_store", "car_repair"])).toMatchObject({ call: true });
    // The same listing fits one search better than another.
    expect(fit("Southern Wholesale Glass", ["manufacturer"], "supplier").score).toBeGreaterThan(fit("Auto Glass Now", ["car_repair"], "supplier").score);
    expect(fit("Southern Wholesale Glass", ["manufacturer"], "installer").note).toBe("Sells glass. Nothing says it installs");
    expect(fit("Billy's Mobile Glass", ["car_repair"], "partner").score).toBeGreaterThan(fit("Auto Glass Now", ["car_repair"], "partner").score);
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
