import { isSet } from "@/lib/providers/config";
import { extractCall, toAnswers } from "@/lib/providers/extract";
import { readPostCall, verifyWebhook } from "@/lib/providers/voice";
import { QUESTION_SETS } from "@/lib/question-sets";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** A call transcript is a few kilobytes. Anything far larger is not one. */
const MAX_BODY = 512 * 1024;

// Calls already handled by this server instance. It stops a quick replay or a repeated delivery
// from paying for the same extraction twice. The MVP does this in the database, keyed by
// conversation id, so it holds across instances.
const seen = new Set<string>();
function firstTime(id: string): boolean {
  if (seen.has(id)) return false;
  seen.add(id);
  if (seen.size > 500) seen.delete(seen.values().next().value!);
  return true;
}

/**
 * The voice platform posts here when a call ends. The signature is checked against the raw
 * body before anything is read from it. A finished call is turned into table values.
 *
 * This demo has no database, so the values are counted and not stored. The MVP writes the
 * call, its transcript and its answers here.
 */
export async function POST(request: Request) {
  const secret = process.env.ELEVENLABS_WEBHOOK_SECRET?.trim();
  if (!secret) return Response.json({ error: "Not found." }, { status: 404 });

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return Response.json({ error: "Too large." }, { status: 413 });
  const raw = await request.text();
  if (raw.length > MAX_BODY) return Response.json({ error: "Too large." }, { status: 413 });
  if (!verifyWebhook(raw, request.headers.get("elevenlabs-signature"), secret)) return Response.json({ error: "Bad signature." }, { status: 401 });

  let event: unknown;
  try {
    event = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Not JSON." }, { status: 400 });
  }

  const call = readPostCall(event as Parameters<typeof readPostCall>[0]);
  // Other event types (call failed to start, voicemail detected) are acknowledged so they are not re-sent.
  if (!call) return Response.json({ received: true });
  // Another agent in the same workspace shares the signing secret. Its calls are not ours.
  if (call.agentId !== process.env.ELEVENLABS_AGENT_ID) return Response.json({ received: true });
  if (!firstTime(call.conversationId)) return Response.json({ received: true, conversationId: call.conversationId, repeated: true });

  const set = QUESTION_SETS.find((s) => s.id === call.variables.question_set);
  if (!set || !isSet(["ANTHROPIC_API_KEY"]) || call.turns.length === 0) return Response.json({ received: true, conversationId: call.conversationId, turns: call.turns.length });

  try {
    const extracted = await extractCall(call.turns, set);
    const answers = toAnswers(extracted, set, call.turns, call.conversationId);
    return Response.json({ received: true, conversationId: call.conversationId, outcome: extracted.outcome, answers: Object.keys(answers).length });
  } catch {
    // Still a 200: the call is safe on the voice platform and can be read again. A failure here must not trigger endless re-delivery.
    return Response.json({ received: true, conversationId: call.conversationId, extracted: false });
  }
}
