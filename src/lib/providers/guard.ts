// The live routes spend money and dial phones. They answer 404 unless the server has a long
// LIVE_ADMIN_KEY and the request carries the same value in `x-admin-key`. "Switched off" and
// "wrong key" look the same from outside, so the response does not say whether live mode exists.
// In the MVP this is replaced by user accounts. The checks in voice.ts stay.

import { createHash, timingSafeEqual } from "node:crypto";

type Env = Record<string, string | undefined>;

/** Shorter keys are refused: there is no lockout here, so the key has to be unguessable. */
export const MIN_KEY_LENGTH = 32;

const digest = (s: string) => createHash("sha256").update(s).digest();

export function liveAccess(request: Request, env: Env = process.env): boolean {
  const want = env.LIVE_ADMIN_KEY?.trim() ?? "";
  if (want.length < MIN_KEY_LENGTH) return false;
  return timingSafeEqual(digest(request.headers.get("x-admin-key") ?? ""), digest(want));
}

export const notFound = () => Response.json({ error: "Not found." }, { status: 404 });

const list = (v: string | undefined) =>
  (v ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/** Numbers that may be dialled while the pilot is being tested. Empty means nobody. */
export const allowlist = (env: Env = process.env) => list(env.LIVE_CALL_ALLOWLIST);

/** Numbers that must never be dialled. The MVP keeps this list in the database. */
export const doNotCall = (env: Env = process.env) => list(env.LIVE_DO_NOT_CALL).map((phone) => ({ phone }));
