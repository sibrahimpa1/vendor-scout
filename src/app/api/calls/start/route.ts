import { DEFAULT_SETTINGS } from "@/lib/engine";
import { isSet } from "@/lib/providers/config";
import { allowlist, liveAccess, refuse } from "@/lib/providers/guard";
import { refuseCall, startOutboundCall } from "@/lib/providers/voice";

export const dynamic = "force-dynamic";

const WHY: Record<string, string> = {
  bad_number: "That is not a US phone number.",
  not_on_allowlist: "This number is not on the test list, so it was not called.",
  do_not_call: "This number is on the do-not-call list.",
  max_attempts: "This vendor has already had every attempt.",
  outside_window: "It is outside calling hours where this vendor is.",
};

/**
 * Starts one live call. Body: { phone, tz, attempts, vendor, job, reference }.
 * Every check runs here, in code, before the voice platform is asked to dial.
 */
export async function POST(request: Request) {
  const access = liveAccess(request);
  if (access !== "ok") return refuse(access);
  if (!isSet(["ELEVENLABS_API_KEY", "ELEVENLABS_AGENT_ID", "ELEVENLABS_PHONE_NUMBER_ID"])) return Response.json({ error: "The voice agent is not connected." }, { status: 503 });

  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const text = (k: string, max: number) => (typeof b?.[k] === "string" ? (b[k] as string).slice(0, max) : "");
  const phone = text("phone", 24);
  const tz = text("tz", 40) || "America/New_York";
  const attempts = typeof b?.attempts === "number" && b.attempts >= 0 ? Math.floor(b.attempts) : 0;
  if (!phone) return Response.json({ error: "Send the number to call." }, { status: 400 });

  // Until the pilot is signed off, only numbers on the test list can be dialled at all.
  const why = refuseCall({ phone, attempts, tz }, Date.now(), DEFAULT_SETTINGS, [], allowlist());
  if (why) return Response.json({ error: WHY[why], reason: why }, { status: 409 });

  try {
    const call = await startOutboundCall(
      { to: phone, variables: { vendor_name: text("vendor", 80), job: text("job", 400), reference: text("reference", 24), company: DEFAULT_SETTINGS.company, agent_name: DEFAULT_SETTINGS.agentName } },
      { apiKey: process.env.ELEVENLABS_API_KEY!, agentId: process.env.ELEVENLABS_AGENT_ID!, phoneNumberId: process.env.ELEVENLABS_PHONE_NUMBER_ID! },
    );
    return Response.json(call, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "The call did not start. Nothing was dialled." }, { status: 502 });
  }
}
