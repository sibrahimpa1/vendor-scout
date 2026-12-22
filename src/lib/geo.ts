// US locations for the search step: a list of metros to pick from, and a fallback by state
// so any "City, ST" typed by hand still gets a timezone and an area code.

import type { RunLocation } from "./types";

export const METROS: RunLocation[] = [
  { city: "Macon", state: "GA", tz: "America/New_York", areaCode: "478" },
  { city: "Atlanta", state: "GA", tz: "America/New_York", areaCode: "404" },
  { city: "Savannah", state: "GA", tz: "America/New_York", areaCode: "912" },
  { city: "Columbus", state: "GA", tz: "America/New_York", areaCode: "706" },
  { city: "Jacksonville", state: "FL", tz: "America/New_York", areaCode: "904" },
  { city: "Orlando", state: "FL", tz: "America/New_York", areaCode: "407" },
  { city: "Charlotte", state: "NC", tz: "America/New_York", areaCode: "704" },
  { city: "Columbia", state: "SC", tz: "America/New_York", areaCode: "803" },
  { city: "Birmingham", state: "AL", tz: "America/Chicago", areaCode: "205" },
  { city: "Montgomery", state: "AL", tz: "America/Chicago", areaCode: "334" },
  { city: "Nashville", state: "TN", tz: "America/Chicago", areaCode: "615" },
  { city: "Memphis", state: "TN", tz: "America/Chicago", areaCode: "901" },
  { city: "Dallas", state: "TX", tz: "America/Chicago", areaCode: "214" },
  { city: "Houston", state: "TX", tz: "America/Chicago", areaCode: "713" },
  { city: "San Antonio", state: "TX", tz: "America/Chicago", areaCode: "210" },
  { city: "Oklahoma City", state: "OK", tz: "America/Chicago", areaCode: "405" },
  { city: "Kansas City", state: "MO", tz: "America/Chicago", areaCode: "816" },
  { city: "Chicago", state: "IL", tz: "America/Chicago", areaCode: "312" },
  { city: "Indianapolis", state: "IN", tz: "America/Indiana/Indianapolis", areaCode: "317" },
  { city: "Columbus", state: "OH", tz: "America/New_York", areaCode: "614" },
  { city: "Pittsburgh", state: "PA", tz: "America/New_York", areaCode: "412" },
  { city: "Denver", state: "CO", tz: "America/Denver", areaCode: "303" },
  { city: "Salt Lake City", state: "UT", tz: "America/Denver", areaCode: "801" },
  { city: "Phoenix", state: "AZ", tz: "America/Phoenix", areaCode: "602" },
  { city: "Las Vegas", state: "NV", tz: "America/Los_Angeles", areaCode: "702" },
  { city: "Los Angeles", state: "CA", tz: "America/Los_Angeles", areaCode: "213" },
  { city: "Sacramento", state: "CA", tz: "America/Los_Angeles", areaCode: "916" },
  { city: "Portland", state: "OR", tz: "America/Los_Angeles", areaCode: "503" },
  { city: "Seattle", state: "WA", tz: "America/Los_Angeles", areaCode: "206" },
];

/** State code: [timezone of most of the state, one of its area codes]. */
const STATES: Record<string, [string, string]> = {
  AL: ["America/Chicago", "205"], AK: ["America/Anchorage", "907"], AZ: ["America/Phoenix", "602"], AR: ["America/Chicago", "501"],
  CA: ["America/Los_Angeles", "213"], CO: ["America/Denver", "303"], CT: ["America/New_York", "203"], DE: ["America/New_York", "302"],
  FL: ["America/New_York", "305"], GA: ["America/New_York", "404"], HI: ["Pacific/Honolulu", "808"], ID: ["America/Boise", "208"],
  IL: ["America/Chicago", "217"], IN: ["America/Indiana/Indianapolis", "317"], IA: ["America/Chicago", "515"], KS: ["America/Chicago", "316"],
  KY: ["America/New_York", "502"], LA: ["America/Chicago", "504"], ME: ["America/New_York", "207"], MD: ["America/New_York", "410"],
  MA: ["America/New_York", "617"], MI: ["America/Detroit", "313"], MN: ["America/Chicago", "612"], MS: ["America/Chicago", "601"],
  MO: ["America/Chicago", "314"], MT: ["America/Denver", "406"], NE: ["America/Chicago", "402"], NV: ["America/Los_Angeles", "702"],
  NH: ["America/New_York", "603"], NJ: ["America/New_York", "201"], NM: ["America/Denver", "505"], NY: ["America/New_York", "212"],
  NC: ["America/New_York", "919"], ND: ["America/Chicago", "701"], OH: ["America/New_York", "216"], OK: ["America/Chicago", "405"],
  OR: ["America/Los_Angeles", "503"], PA: ["America/New_York", "215"], RI: ["America/New_York", "401"], SC: ["America/New_York", "803"],
  SD: ["America/Chicago", "605"], TN: ["America/Chicago", "615"], TX: ["America/Chicago", "512"], UT: ["America/Denver", "801"],
  VT: ["America/New_York", "802"], VA: ["America/New_York", "804"], WA: ["America/Los_Angeles", "206"], WV: ["America/New_York", "304"],
  WI: ["America/Chicago", "414"], WY: ["America/Denver", "307"], DC: ["America/New_York", "202"],
};

/** The main timezone of a US state, or null when the code is not a state. */
export function stateTz(state: string): string | null {
  return STATES[state.trim().toUpperCase()]?.[0] ?? null;
}

export const locationLabel = (l: Pick<RunLocation, "city" | "state">) => `${l.city}, ${l.state}`;

/** "winston-salem" to "Winston-Salem", "o'fallon" to "O'Fallon", "mcallen" to "McAllen". */
function titleCase(s: string) {
  return s
    .toLowerCase()
    .replace(/(^|[\s\-'’])([a-z])/g, (_, sep: string, c: string) => sep + c.toUpperCase())
    .replace(/\bMc([a-z])/g, (_, c: string) => `Mc${c.toUpperCase()}`)
    .replace(/\s+/g, " ")
    .trim();
}

/** Cities that do not keep their state's main timezone. */
const TZ_EXCEPTIONS: Record<string, string> = {
  "El Paso, TX": "America/Denver",
  "Pensacola, FL": "America/Chicago",
  "Panama City, FL": "America/Chicago",
  "Destin, FL": "America/Chicago",
  "Knoxville, TN": "America/New_York",
  "Chattanooga, TN": "America/New_York",
  "Johnson City, TN": "America/New_York",
  "Kingsport, TN": "America/New_York",
  "Evansville, IN": "America/Chicago",
  "Gary, IN": "America/Chicago",
  "Bowling Green, KY": "America/Chicago",
  "Owensboro, KY": "America/Chicago",
  "Paducah, KY": "America/Chicago",
  "Rapid City, SD": "America/Denver",
  "Scottsbluff, NE": "America/Denver",
  "Dickinson, ND": "America/Denver",
  "Coeur D'Alene, ID": "America/Los_Angeles",
  "Lewiston, ID": "America/Los_Angeles",
  "Ontario, OR": "America/Boise",
};

/** "macon, ga" or "Tulsa OK" to a location. Null when the state cannot be read. */
export function parseLocation(input: string): RunLocation | null {
  const m = input
    .trim()
    .replace(/[.\s]+$/, "")
    .match(/^(.+?)[,\s]+([A-Za-z]{2})$/);
  if (!m) return null;
  const city = titleCase(m[1].replace(/,$/, ""));
  const state = m[2].toUpperCase();
  if (!city || !STATES[state]) return null;
  const known = METROS.find((x) => x.state === state && x.city.toLowerCase() === city.toLowerCase());
  if (known) return known;
  const [tz, areaCode] = STATES[state];
  return { city, state, tz: TZ_EXCEPTIONS[`${city}, ${state}`] ?? tz, areaCode };
}

/** Short timezone name for a moment, e.g. "EST". */
export function tzAbbr(tz: string, at: number): string {
  const part = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date(at)).find((p) => p.type === "timeZoneName");
  return part?.value ?? "";
}
