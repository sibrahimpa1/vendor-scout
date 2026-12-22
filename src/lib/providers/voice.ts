// Live calls: an ElevenLabs agent dials out through a Twilio number, and reports back by webhook.
// https://elevenlabs.io/docs/api-reference/twilio/outbound-call
// https://elevenlabs.io/docs/agents-platform/workflows/post-call-webhooks

import { createHmac, timingSafeEqual } from "node:crypto";
import { blockReason } from "../rules";
import type { Settings, Turn } from "../types";

const OUTBOUND_URL = "https://api.elevenlabs.io/v1/convai/twilio/outbound-call";

/** A US number as +1XXXXXXXXXX, or null when it is not one. */
export function toE164(phone: string): string | null {
  const d = phone.replace(/\D/g, "");
  if (d.length === 10) return `+1${d}`;
  if (d.length === 11 && d.startsWith("1")) return `+${d}`;
  return null;
}

export type Refusal = "bad_number" | "not_on_allowlist" | "do_not_call" | "max_attempts" | "outside_window" | "shop_closed";

/**
 * The checks that run in code before any dial, whatever the model says.
 * The allowlist is the pilot's seat belt: until it is removed, only numbers on it can be called.
 */
export function refuseCall(
  v: { phone: string; attempts: number; tz: string },
  at: number,
  settings: Settings,
  dnc: { phone: string }[],
  allowlist: string[] | null,
): Refusal | null {
  const to = toE164(v.phone);
  if (!to) return "bad_number";
  if (allowlist && !allowlist.map(toE164).includes(to)) return "not_on_allowlist";
  const same = dnc.map((d) => ({ phone: toE164(d.phone) ?? d.phone }));
  return blockReason({ ...v, phone: to }, at, settings, same);
}

export interface StartCall {
  to: string;
  /** Filled into the agent's script: vendor name, the job, the reference. */
  variables: Record<string, string>;
}

export async function startOutboundCall(
  call: StartCall,
  cfg: { apiKey: string; agentId: string; phoneNumberId: string; fetchImpl?: typeof fetch },
): Promise<{ conversationId: string; callSid: string | null }> {
  const to = toE164(call.to);
  if (!to) throw new Error("Not a US phone number");
  const res = await (cfg.fetchImpl ?? fetch)(OUTBOUND_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "xi-api-key": cfg.apiKey },
    body: JSON.stringify({
      agent_id: cfg.agentId,
      agent_phone_number_id: cfg.phoneNumberId,
      to_number: to,
      conversation_initiation_client_data: { dynamic_variables: call.variables },
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs answered ${res.status}`);
  const data = (await res.json()) as { success?: boolean; message?: string; conversation_id?: string | null; callSid?: string | null };
  if (!data.success || !data.conversation_id) throw new Error(data.message || "The call did not start");
  return { conversationId: data.conversation_id, callSid: data.callSid ?? null };
}

/** A delivery may arrive late, never early: half an hour back, five minutes forward for clock drift. */
const MAX_AGE_MS = 30 * 60 * 1000;
const MAX_AHEAD_MS = 5 * 60 * 1000;

/**
 * Checks the `ElevenLabs-Signature` header: `t=<unix seconds>,v0=<hex>`, where the hex is
 * HMAC-SHA256 of `<t>.<raw body>` with the webhook secret. Same scheme as the official SDK's
 * `webhooks.constructEvent`, with a constant-time comparison and a bound on future timestamps.
 */
export function verifyWebhook(rawBody: string, header: string | null, secret: string, now = Date.now()): boolean {
  if (!header || !secret) return false;
  const parts = header.split(",").map((p) => p.trim());
  const t = parts.find((p) => p.startsWith("t="))?.slice(2);
  const sig = parts.find((p) => p.startsWith("v0="))?.slice(3);
  if (!t || !sig || !/^\d{1,12}$/.test(t) || !/^[0-9a-f]{64}$/i.test(sig)) return false;
  const age = now - Number(t) * 1000;
  if (age > MAX_AGE_MS || age < -MAX_AHEAD_MS) return false;
  const want = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest();
  const got = Buffer.from(sig, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

export interface FinishedCall {
  conversationId: string;
  agentId: string | null;
  status: string;
  seconds: number;
  startedAt: number | null;
  turns: Turn[];
  variables: Record<string, string>;
  summary: string;
}

interface PostCallEvent {
  type?: string;
  data?: {
    agent_id?: string;
    conversation_id?: string;
    status?: string;
    transcript?: { role?: string; message?: string | null; time_in_call_secs?: number }[];
    metadata?: { call_duration_secs?: number; start_time_unix_secs?: number };
    analysis?: { transcript_summary?: string };
    conversation_initiation_client_data?: { dynamic_variables?: Record<string, unknown> };
  };
}

/** The `post_call_transcription` event in the demo's own shapes. Null for any other event. */
export function readPostCall(event: PostCallEvent): FinishedCall | null {
  const d = event.data;
  if (event.type !== "post_call_transcription" || !d?.conversation_id) return null;
  const vars = d.conversation_initiation_client_data?.dynamic_variables ?? {};
  return {
    conversationId: d.conversation_id,
    agentId: d.agent_id ?? null,
    status: d.status ?? "unknown",
    seconds: d.metadata?.call_duration_secs ?? 0,
    startedAt: d.metadata?.start_time_unix_secs ? d.metadata.start_time_unix_secs * 1000 : null,
    turns: (d.transcript ?? [])
      .filter((t) => t.message?.trim())
      .map((t) => ({ who: t.role === "agent" ? ("agent" as const) : ("vendor" as const), text: t.message!.trim(), sec: t.time_in_call_secs ?? 0 })),
    variables: Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, String(v)])),
    summary: d.analysis?.transcript_summary ?? "",
  };
}
