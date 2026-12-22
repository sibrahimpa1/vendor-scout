import { parseLocation } from "@/lib/geo";
import { isSet } from "@/lib/providers/config";
import { liveAccess, refuse } from "@/lib/providers/guard";
import { searchPlaces } from "@/lib/providers/places";
import { QUESTION_SETS } from "@/lib/question-sets";

export const dynamic = "force-dynamic";

/** Live vendor search. Body: { location: "Macon, GA", questionSet: "<id>" }. */
export async function POST(request: Request) {
  const access = liveAccess(request);
  if (access !== "ok") return refuse(access);
  if (!isSet(["GOOGLE_PLACES_API_KEY"])) return Response.json({ error: "Google Places is not connected." }, { status: 503 });

  const body = (await request.json().catch(() => null)) as { location?: unknown; questionSet?: unknown } | null;
  const location = typeof body?.location === "string" ? parseLocation(body.location.slice(0, 80)) : null;
  const set = QUESTION_SETS.find((s) => s.id === body?.questionSet);
  if (!location || !set) return Response.json({ error: "Send a US city with its state, and a known question set." }, { status: 400 });

  try {
    const found = await searchPlaces({ what: set.searchQuery, city: location.city, state: location.state }, { apiKey: process.env.GOOGLE_PLACES_API_KEY! });
    return Response.json({ location, ...found }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "The search did not go through. Try again." }, { status: 502 });
  }
}
