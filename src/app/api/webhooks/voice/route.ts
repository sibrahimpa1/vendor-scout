import { isSet } from "@/lib/providers/config";
import { extractCall, toAnswers } from "@/lib/providers/extract";
import { readPostCall, verifyWebhook } from "@/lib/providers/voice";
import { QUESTION_SETS } from "@/lib/question-sets";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * The voice platform posts here when a call ends. The signature is checked against the raw
 * body before anything is read from it. A finished call is turned into table values.
 *
 * This demo has no database, so the values are returned and not stored. In the MVP this is
 * where the call, its transcript and its answers are written, keyed by conversation id so a
 * repeated delivery changes nothing.
 */
export async function POST(request: Request) {
  const secret = process.env.ELEVENLABS_WEBHOOK_SECRET?.trim();
  if (!secret) return Response.json({ error: "The webhook is not switched on." }, { status: 503 });

  const raw = await request.text();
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

  const set = QUESTION_SETS.find((s) => s.id === call.variables.question_set) ?? QUESTION_SETS[0];
  if (!isSet(["ANTHROPIC_API_KEY"]) || call.turns.length === 0) return Response.json({ received: true, conversationId: call.conversationId, turns: call.turns.length });

  try {
    const extracted = await extractCall(call.turns, set);
    const answers = toAnswers(extracted, set, call.turns, call.conversationId);
    return Response.json({ received: true, conversationId: call.conversationId, outcome: extracted.outcome, answers: Object.keys(answers).length });
  } catch {
    // Still a 200: the call is safe on the voice platform and can be read again. A failure here must not trigger endless re-delivery.
    return Response.json({ received: true, conversationId: call.conversationId, extracted: false });
  }
}
