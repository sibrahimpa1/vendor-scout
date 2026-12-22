import { DEFAULT_SETTINGS } from "@/lib/engine";
import { stateTz } from "@/lib/geo";
import { isSet } from "@/lib/providers/config";
import { allowlist, doNotCall, liveAccess, notFound } from "@/lib/providers/guard";
import { refuseCall, startOutboundCall } from "@/lib/providers/voice";
import { QUESTION_SETS } from "@/lib/question-sets";

export const dynamic = "force-dynamic";

const WHY: Record<string, string> = {
  bad_number: "That is not a US phone number.",
  not_on_allowlist: "This number is not on the test list, so it was not called.",
  do_not_call: "This number is on the do-not-call list.",
  max_attempts: "This vendor has already had every attempt.",
  outside_window: "It is outside calling hours where this vendor is.",
};

/**
 * Starts one live call. Body: { phone, state, vendor, job, reference, questionSet }.
 *
 * Checked here before the voice platform is asked to dial: the test list, the do-not-call
 * list and calling hours. The timezone comes from the vendor's state on the server, never from
 * the request. This demo has no database, so the attempt count is not known here: the MVP
 * reads it, and the do-not-call list, from the vendor's record.
 */
export async function POST(request: Request) {
  if (!liveAccess(request)) return notFound();
  if (!isSet(["ELEVENLABS_API_KEY", "ELEVENLABS_AGENT_ID", "ELEVENLABS_PHONE_NUMBER_ID"])) return Response.json({ error: "The voice agent is not connected." }, { status: 503 });

  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const text = (k: string, max: number) => (typeof b?.[k] === "string" ? (b[k] as string).slice(0, max) : "");
  const phone = text("phone", 24);
  const tz = stateTz(text("state", 2));
  const set = QUESTION_SETS.find((s) => s.id === b?.questionSet);
  if (!phone || !tz || !set) return Response.json({ error: "Send the number, the vendor's two-letter state and a known question set." }, { status: 400 });

  const why = refuseCall({ phone, attempts: 0, tz }, Date.now(), DEFAULT_SETTINGS, doNotCall(), allowlist());
  if (why) return Response.json({ error: WHY[why], reason: why }, { status: 409 });

  try {
    const call = await startOutboundCall(
      {
        to: phone,
        variables: { vendor_name: text("vendor", 80), job: text("job", 400), reference: text("reference", 24), question_set: set.id, company: DEFAULT_SETTINGS.company, agent_name: DEFAULT_SETTINGS.agentName },
      },
      { apiKey: process.env.ELEVENLABS_API_KEY!, agentId: process.env.ELEVENLABS_AGENT_ID!, phoneNumberId: process.env.ELEVENLABS_PHONE_NUMBER_ID! },
    );
    return Response.json(call, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "The call did not start. Nothing was dialled." }, { status: 502 });
  }
}
