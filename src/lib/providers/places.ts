// Live vendor search: Google Places API (New), Text Search.
// https://developers.google.com/maps/documentation/places/web-service/text-search
// Asking for a phone number makes this the Enterprise SKU: 1,000 free calls a month, then $35 per 1,000.

const URL = "https://places.googleapis.com/v1/places:searchText";
const FIELDS = ["id", "displayName", "formattedAddress", "nationalPhoneNumber", "rating", "userRatingCount", "regularOpeningHours", "businessStatus", "location", "websiteUri", "primaryType", "types"];
const FIELD_MASK = [...FIELDS.map((f) => `places.${f}`), "nextPageToken"].join(",");

export interface PlaceVendor {
  placeId: string;
  name: string;
  address: string;
  phone: string;
  rating: number | null;
  reviews: number;
  hours: string[];
  website: string | null;
  lat: number | null;
  lng: number | null;
  type: string | null;
  /** Every category Google files the listing under. */
  types: string[];
}

export interface PlaceSearch {
  vendors: PlaceVendor[];
  listings: number;
  duplicates: number;
  noPhone: number;
  closed: number;
}

interface RawPlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  nationalPhoneNumber?: string;
  rating?: number;
  userRatingCount?: number;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  businessStatus?: string;
  location?: { latitude?: number; longitude?: number };
  websiteUri?: string;
  primaryType?: string;
  types?: string[];
}

const digits = (s: string) => s.replace(/\D/g, "").slice(-10);

/** Drops closed businesses and listings without a phone, and merges listings that share one. */
export function cleanPlaces(raw: RawPlace[]): PlaceSearch {
  const seen = new Map<string, PlaceVendor>();
  let duplicates = 0;
  let noPhone = 0;
  let closed = 0;
  for (const p of raw) {
    if (p.businessStatus && p.businessStatus !== "OPERATIONAL") {
      closed++;
      continue;
    }
    const phone = p.nationalPhoneNumber?.trim();
    if (!phone || digits(phone).length < 10) {
      noPhone++;
      continue;
    }
    const key = digits(phone);
    const v: PlaceVendor = {
      placeId: p.id ?? key,
      name: p.displayName?.text ?? "Unnamed business",
      address: p.formattedAddress ?? "",
      phone,
      rating: p.rating ?? null,
      reviews: p.userRatingCount ?? 0,
      hours: p.regularOpeningHours?.weekdayDescriptions ?? [],
      website: p.websiteUri ?? null,
      lat: p.location?.latitude ?? null,
      lng: p.location?.longitude ?? null,
      type: p.primaryType ?? null,
      types: Array.isArray(p.types) ? p.types.filter((t) => typeof t === "string").slice(0, 12) : [],
    };
    const had = seen.get(key);
    if (had) {
      duplicates++;
      // Keep the listing with more reviews: it is usually the main one.
      if (v.reviews > had.reviews) seen.set(key, v);
    } else seen.set(key, v);
  }
  return { vendors: [...seen.values()], listings: raw.length, duplicates, noPhone, closed };
}

/** The middle of a city, for distances. Null when the provider does not know it: the search still works. */
export async function cityCentre(q: { city: string; state: string }, cfg: { apiKey: string; fetchImpl?: typeof fetch }): Promise<{ lat: number; lng: number } | null> {
  try {
    const res = await (cfg.fetchImpl ?? fetch)(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": cfg.apiKey, "X-Goog-FieldMask": "places.location" },
      body: JSON.stringify({ textQuery: `${q.city}, ${q.state}`, pageSize: 1, regionCode: "US", languageCode: "en" }),
    });
    if (!res.ok) return null;
    const at = ((await res.json()) as { places?: RawPlace[] }).places?.[0]?.location;
    return typeof at?.latitude === "number" && typeof at.longitude === "number" ? { lat: at.latitude, lng: at.longitude } : null;
  } catch {
    return null;
  }
}

export async function searchPlaces(
  q: { what: string; city: string; state: string; pages?: number },
  cfg: { apiKey: string; fetchImpl?: typeof fetch },
): Promise<PlaceSearch> {
  const f = cfg.fetchImpl ?? fetch;
  const raw: RawPlace[] = [];
  let pageToken: string | undefined;
  // Text Search returns 20 a page and at most 60 in all.
  for (let page = 0; page < Math.min(q.pages ?? 2, 3); page++) {
    const res = await f(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": cfg.apiKey, "X-Goog-FieldMask": FIELD_MASK },
      body: JSON.stringify({ textQuery: `${q.what} near ${q.city}, ${q.state}`, pageSize: 20, regionCode: "US", languageCode: "en", ...(pageToken ? { pageToken } : {}) }),
    });
    if (!res.ok) throw new Error(`Google Places answered ${res.status}`);
    const data = (await res.json()) as { places?: RawPlace[]; nextPageToken?: string };
    raw.push(...(data.places ?? []));
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }
  return cleanPlaces(raw);
}
