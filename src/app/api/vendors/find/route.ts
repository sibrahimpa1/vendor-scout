import { parseLocation } from "@/lib/geo";
import { isSet } from "@/lib/providers/config";
import { cityCentre, searchPlaces } from "@/lib/providers/places";
import { QUESTION_SETS } from "@/lib/question-sets";

export const dynamic = "force-dynamic";

// The search the demo's own form uses. It only reads public listings and dials nobody, so it is
// open, with three brakes on what it can cost: one page of results per search, an answer kept for
// a day, and a ceiling on the searches one server sends to Google in a day. The hard ceiling is
// the quota on the key in Google Cloud.
const DAY_MS = 86_400_000;
const MAX_SEARCHES_PER_DAY = 30;
const kept = new Map<string, { at: number; body: object }>();
let day = 0;
let sent = 0;

/** Real vendor search. Body: { location: "Macon, GA", questionSet: "<id>" }. */
export async function POST(request: Request) {
  // Only the app's own pages may ask: a browser sends this header and a script on another site cannot set it.
  if (request.headers.get("sec-fetch-site") !== "same-origin") return Response.json({ error: "Not found." }, { status: 404 });
  if (!isSet(["GOOGLE_PLACES_API_KEY"])) return Response.json({ error: "Real search is not connected on this server. Use the sample vendors." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { location?: unknown; questionSet?: unknown } | null;
  const location = typeof body?.location === "string" ? parseLocation(body.location.slice(0, 80)) : null;
  const set = QUESTION_SETS.find((s) => s.id === body?.questionSet);
  if (!location || !set) return Response.json({ error: "Send a US city with its state, and a known question set." }, { status: 400 });

  const now = Date.now();
  const key = `${location.city}|${location.state}|${set.id}`.toLowerCase();
  const had = kept.get(key);
  if (had && now - had.at < DAY_MS) return Response.json(had.body, { headers: { "Cache-Control": "no-store" } });

  const today = Math.floor(now / DAY_MS);
  if (today !== day) {
    day = today;
    sent = 0;
  }
  if (sent >= MAX_SEARCHES_PER_DAY) return Response.json({ error: "The demo has used its real searches for today. Use the sample vendors." }, { status: 429 });
  sent++;

  try {
    const cfg = { apiKey: process.env.GOOGLE_PLACES_API_KEY! };
    const [found, centre] = await Promise.all([searchPlaces({ what: set.searchQuery, city: location.city, state: location.state, pages: 1 }, cfg), cityCentre(location, cfg)]);
    const answer = { ...found, centre };
    if (kept.size > 200) kept.clear();
    kept.set(key, { at: now, body: answer });
    return Response.json(answer, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "The search did not go through. Try again, or use the sample vendors." }, { status: 502 });
  }
}
