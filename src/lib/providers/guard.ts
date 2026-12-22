// The live routes spend money and dial phones, so they are off unless the server has
// LIVE_ADMIN_KEY set, and each request must carry the same value in `x-admin-key`.
// In the MVP this is replaced by user accounts; the checks in voice.ts stay.

import { createHash, timingSafeEqual } from "node:crypto";

const digest = (s: string) => createHash("sha256").update(s).digest();

export function liveAccess(request: Request, env: Record<string, string | undefined> = process.env): "off" | "denied" | "ok" {
  const want = env.LIVE_ADMIN_KEY?.trim();
  if (!want) return "off";
  const got = request.headers.get("x-admin-key") ?? "";
  return timingSafeEqual(digest(got), digest(want)) ? "ok" : "denied";
}

export function refuse(access: "off" | "denied"): Response {
  return access === "off"
    ? Response.json({ error: "Live mode is not switched on for this deployment." }, { status: 503 })
    : Response.json({ error: "Not allowed." }, { status: 401 });
}

/** Numbers that may be dialled while the pilot is being tested. Empty means nobody. */
export function allowlist(env: Record<string, string | undefined> = process.env): string[] {
  return (env.LIVE_CALL_ALLOWLIST ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
