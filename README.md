# Vendor Scout

A voice agent for sourcing. It finds vendors near a US location, phones several of them with a fixed list of questions, handles voicemail and callbacks, and fills one table for a person to review. Every value in the table links to the vendor's own words.

This repository is a working demo of that product and the plan for building the live version.

## What runs here

The demo runs in the browser with no keys and no account. The vendors are invented, their phone numbers are fictional 555 numbers, and the calls are scripted conversations played in real time, with the waits between calls skipped. No real number is dialled.

What is real is everything around the calls:

- The rules engine: calling hours in the vendor's own timezone and inside each shop's opening hours, a cap on attempts, a wait between attempts that doubles, one voicemail per vendor, the number of lines, and the do-not-call list. It is the same code a live build uses, and it is covered by tests.
- The job brief: each search carries the quantity, what the vendor has to be able to do, an optional price and timing limit, and when to stop calling. Every answer is checked against it, so each vendor ends as "can do the job", "to settle" or "ruled out", with the answer that decided it.
- Ranking: vendors that can do the job are ranked by the total for the whole job and by timing, the best three form a shortlist, and a price far under the others is held for a person to check.
- Memory: a new search in the same place brings each vendor's last answer along, leaves dead ends unticked, and ticks a shop another vendor recommended.
- Callbacks: voicemail with a reference, a booked callback at the time the vendor asked for, a vendor ringing back, and hand-off to a person.
- A summary of each run for whoever decides: who can do the job, the best three, who was ruled out and why, what is left for a person, and the same text ready to paste into an email.
- Review: the table, the evidence panel with the quote and a link to the line in the transcript, corrections, approve and flag, and CSV export.

One part talks for real. With `NEXT_PUBLIC_VOICE_AGENT_ID` set, the "Talk to it" page connects the browser to the voice agent in ElevenLabs: you play the vendor, by microphone or by typing, and the row fills in while you answer. No phone number is involved. The agent id is public by design. The agent accepts sessions only from the addresses on its allowlist in ElevenLabs, and has a daily cap there.

The "How to use" page in the app gives a five-step tour and says what each word on the screens means. A call in the demo plays in real time, and the wait between calls is skipped.

The Plan page in the app has the game plan, the tools, the timeline, the costs and what the agent gives back in a person's time.

## Run it

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. State is kept in the browser's local storage. Settings has a button that starts the demo again.

```bash
npm test
```

```bash
npm run typecheck
```

## How it is built

Next.js (App Router), React, TypeScript and Tailwind.

| Path | What it holds |
| --- | --- |
| `src/lib/engine.ts` | The state machine: runs, vendors, calls, callbacks. Pure functions, no I/O |
| `src/lib/rules.ts` | Calling hours, attempts, do-not-call. Checked before every dial |
| `src/lib/sim/` | The invented vendors and scripted calls the demo plays |
| `src/lib/scout.ts` | The job brief: fit checks, the total for the job, ranking, what is left for a person |
| `src/lib/listings.ts` | Real listings turned into the vendors of a run, with the match score |
| `src/lib/live-call.ts` | What the voice agent reports during a browser call, read into table values |
| `src/lib/store.ts` | Browser state and the demo clock |
| `src/lib/providers/` | Adapters for the live services |
| `src/app/api/` | Server routes for live search, live calls and the call webhook |
| `src/components/views/` | The screens |

## Going live

The adapters for the live services are written against each provider's documented API and tested with mocked responses. The vendor search has run against a real Google Places key. The others have not been run against live accounts yet: that is the first week of the build.

| Step | Service | Code |
| --- | --- | --- |
| Find vendors | Google Places API (New), Text Search | `src/lib/providers/places.ts` |
| Place the call | ElevenLabs Agents over a Twilio number | `src/lib/providers/voice.ts` |
| Receive the finished call | ElevenLabs post-call webhook, signature checked | `src/app/api/webhooks/voice/route.ts` |
| Fill the table | Claude API, structured output | `src/lib/providers/extract.ts` |

Copy `.env.example` to `.env.local` and fill in what you have. Settings in the app shows which services have a key on the server. It shows yes or no, never a value.

With `GOOGLE_PLACES_API_KEY` set, the New run form offers real businesses next to the sample vendors (`/api/vendors/find`). A list of real businesses stops at the approval step: the demo has nobody to play their side of a call, and it never dials a real number. That route only reads public listings, so it is open to the app's own pages, with one page of results per search, each answer kept for a day and a ceiling of 30 searches a day per server. Set a daily quota on the key in Google Cloud as the hard limit.

Three things stay in place however the keys are set:

1. The live routes answer 404 until `LIVE_ADMIN_KEY` is set to 32 characters or more, and every request must send it. Leave it unset on a public demo.
2. Only numbers in `LIVE_CALL_ALLOWLIST` can be dialled. An empty list means nobody is called.
3. Calling hours and `LIVE_DO_NOT_CALL` are checked on the server before the voice platform is asked to dial. The timezone comes from the vendor's state, not from the request.

The attempt cap needs a record of earlier calls, so the live route does not enforce it yet. In the demo the engine does. In the build the database does, together with the do-not-call list and a check that each finished call is handled once.

What the live build adds is on the Plan page: a Postgres database, sign-in for the team, the agent's script and voice in ElevenLabs, inbound call routing, and a pilot on a short list of numbers before anything wider.

## Rules for outbound calls

The agent says it is an AI assistant in its first sentence and says the call may be recorded before any question. Disclosure and recording rules differ by US state, so they should be confirmed with counsel before the first live calls.
