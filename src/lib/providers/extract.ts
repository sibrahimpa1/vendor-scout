// Live extraction: Claude reads a finished call and returns one value per question, each with the
// vendor's own words. The quote is then checked against the transcript in code: a value is shown
// as certain only when the vendor really said the quote and, for a price or a number of days,
// the number is in it. What a vendor says can only ever change that vendor's own row.

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { Answer, QuestionSet, Turn } from "../types";

const MODEL = "claude-opus-5-5";

const Extraction = z.object({
  answers: z.array(
    z.object({
      field: z.string().describe("The id of the question this answers"),
      found: z.boolean().describe("False when the vendor did not answer this question"),
      display: z.string().describe("The value as it should read in a table cell, a few words"),
      number: z.number().nullable().describe("For money: dollars per unit, the low end of a range. For days: working days. Otherwise null"),
      yes: z.boolean().nullable().describe("For yes/no questions. Otherwise null"),
      quote: z.string().describe("The vendor's exact words that support the value, copied from the transcript"),
      definite: z.boolean().describe("False when the vendor hedged, gave a range, or said they would have to check"),
    }),
  ),
  outcome: z.enum(["answered", "partial", "call_back_later", "wants_person", "not_a_fit", "declined", "voicemail", "no_answer"]),
  callbackAt: z.string().nullable().describe("If the vendor asked to be called at a time: that time as they said it. Otherwise null"),
  summary: z.string().describe("One sentence for the call log"),
});

export type Extracted = z.infer<typeof Extraction>;

const SYSTEM = `You read transcripts of short phone calls in which an assistant asks a vendor a fixed list of questions, and you fill in a table for a person who will review it.

The reviewer trusts the table only because every value can be traced to what the vendor said. So for each question, copy the vendor's own words into "quote" exactly as they appear in the transcript, and leave "found" false rather than guess when the vendor did not answer. A hedge, a range or "I'd have to check" is still an answer: record it and set "definite" to false so the reviewer looks at it. Only the vendor's words count as evidence, never the assistant's.`;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9$ ]+/g, " ").replace(/\s+/g, " ").trim();

/** The transcript line a quote came from, or -1 when the vendor never said it. Whole words only. */
export function findQuote(turns: Turn[], quote: string): number {
  const q = norm(quote);
  if (q.length < 2) return -1;
  return turns.findIndex((t) => t.who === "vendor" && ` ${norm(t.text)} `.includes(` ${q} `));
}

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** True when the quote names the number, as digits ("$1,250", "465") or as a small number word ("three"). */
export function numberInQuote(n: number, quote: string): boolean {
  const q = quote.toLowerCase().replace(/,(?=\d)/g, "");
  const whole = Math.round(n);
  if (new RegExp(`(^|[^0-9.])${whole}(\\.0+)?([^0-9]|$)`).test(q)) return true;
  return whole === n && n >= 0 && n <= 12 && new RegExp(`\\b${NUMBER_WORDS[n]}\\b`).test(q);
}

/** Extracted values as table answers. A quote that is not in the transcript drops the confidence. */
export function toAnswers(x: Extracted, set: QuestionSet, turns: Turn[], callId: string): Record<string, Answer> {
  const out: Record<string, Answer> = {};
  for (const a of x.answers) {
    const field = set.fields.find((f) => f.id === a.field);
    if (!field || !a.found || !a.display.trim()) continue;
    const turn = findQuote(turns, a.quote);
    const numeric = field.type === "money" || field.type === "days";
    // A price or a day count has to be in the vendor's words, not only near them.
    const backed = !numeric || (a.number != null && numberInQuote(a.number, a.quote));
    const value = field.type === "bool" ? a.yes : numeric ? a.number : a.display;
    out[field.id] = {
      value: value ?? a.display,
      display: a.display.trim(),
      confidence: turn < 0 ? 0.3 : !backed ? 0.5 : a.definite ? 0.95 : 0.55,
      quote: a.quote,
      callId,
      turn: Math.max(turn, 0),
    };
  }
  return out;
}

/** One attempt with a deadline inside the webhook's own time limit, so a slow answer is a clean failure. */
const defaultClient = () => new Anthropic({ timeout: 45_000, maxRetries: 0 });

/** Enough for a long call. Anything past it is cut so one webhook cannot buy an unbounded prompt. */
const MAX_TURNS = 300;
const MAX_TURN_CHARS = 600;

export async function extractCall(turns: Turn[], set: QuestionSet, client = defaultClient()): Promise<Extracted> {
  const transcript = turns
    .slice(0, MAX_TURNS)
    .map((t) => ({ ...t, text: t.text.slice(0, MAX_TURN_CHARS) }))
    .map((t, i) => `${i}. ${t.who === "agent" ? "ASSISTANT" : t.who === "vendor" ? "VENDOR" : "NOTE"}: ${t.text}`).join("\n");
  const questions = set.fields.map((f) => `- ${f.id} (${f.type}): ${f.question} ${f.help}`).join("\n");
  const message = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    // If the model declines a transcript for policy reasons, the API retries it on its default fallback.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(Extraction) },
    system: SYSTEM,
    messages: [{ role: "user", content: `The questions:\n${questions}\n\nThe transcript:\n${transcript}` }],
  });
  if (message.stop_reason === "refusal" || !message.parsed_output) throw new Error("The transcript could not be read into table values");
  return message.parsed_output;
}
