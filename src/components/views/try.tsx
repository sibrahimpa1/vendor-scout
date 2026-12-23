"use client";

import { ListChecks, Mic, MicOff, PhoneCall, PhoneOff, Send, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CheckMark } from "@/components/bits";
import { Checks, VerdictPill } from "@/components/fit";
import { Card, CardHeader, Empty, PageIntro, Pill, Segmented, cx, primaryButton, secondaryButton } from "@/components/ui";
import { clockLen, money } from "@/lib/fmt";
import { LIVE_SET_ID, liveFit, toAnswer, toOutcome } from "@/lib/live-call";
import { getSet } from "@/lib/question-sets";
import type { Answer, CallOutcome } from "@/lib/types";
import { OUTCOME } from "@/lib/view";

const AGENT_ID = process.env.NEXT_PUBLIC_VOICE_AGENT_ID ?? "";

type Phase = "idle" | "connecting" | "live" | "ended";
type Input = "voice" | "text";
interface Line {
  who: "agent" | "you";
  text: string;
}
/** The part of the agent session this page uses. */
interface Session {
  endSession(): Promise<void>;
  sendUserMessage(text: string): void;
  setMicMuted(muted: boolean): void;
}

/** What a run does with each way a call can end. */
const NEXT: Partial<Record<CallOutcome, string>> = {
  completed: "In a run, this row goes to the review table and is ranked against the other vendors.",
  partial: "In a run, the missing answers are listed for a person to get.",
  not_a_fit: "In a run, the vendor is marked not a fit, and a shop it recommends is added to the list.",
  callback_requested: "In a run, the callback is booked for that time and the agent calls again.",
  handoff: "In a run, the vendor goes to the Callbacks page for a person to call.",
  declined: "In a run, the number goes on the do-not-call list and is never dialled again.",
};

const TRY = ["Give a price range instead of one price", "Ask if you are talking to a robot", "Say you only work on cars", "Ask it to call back at two o'clock"];

function problem(e: unknown): string {
  const name = e instanceof Error ? e.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "The browser blocked the microphone. Allow it for this site and start again, or type your answers.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found. Type your answers instead.";
  return "The agent could not be reached. Try again in a minute.";
}

export function TryCall() {
  const set = getSet(LIVE_SET_ID);
  const [phase, setPhase] = useState<Phase>("idle");
  const [input, setInput] = useState<Input>("voice");
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [lines, setLines] = useState<Line[]>([]);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [result, setResult] = useState<{ outcome: CallOutcome; note: string } | null>(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState("");
  const [seconds, setSeconds] = useState(0);
  const session = useRef<Session | null>(null);
  const count = useRef(0);
  const end = useRef<HTMLLIElement>(null);

  useEffect(() => () => void session.current?.endSession().catch(() => {}), []);
  useEffect(() => {
    if (phase !== "live") return;
    const t = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [lines.length]);

  const say = (who: Line["who"], text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setLines((all) => {
      // A typed message comes back from the agent as a transcript: keep one copy.
      if (who === "you" && all.at(-1)?.who === "you" && all.at(-1)?.text === clean) return all;
      count.current = all.length + 1;
      return [...all, { who, text: clean }];
    });
  };

  const start = async () => {
    setPhase("connecting");
    setError("");
    setLines([]);
    setAnswers({});
    setResult(null);
    setSeconds(0);
    setMuted(false);
    count.current = 0;
    try {
      if (input === "voice") {
        // Ask for the microphone first, so a refusal gets its own message.
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      }
      const { Conversation } = await import("@elevenlabs/client");
      session.current = await Conversation.startSession({
        agentId: AGENT_ID,
        ...(input === "text" ? { textOnly: true, connectionType: "websocket" as const, overrides: { conversation: { textOnly: true } } } : { connectionType: "webrtc" as const }),
        clientTools: {
          record_answer: (p: unknown) => {
            const field = set.fields.find((f) => f.id === (p as { field?: unknown } | null)?.field);
            const answer = field && toAnswer(field, p, Math.max(0, count.current - 1));
            if (field && answer) setAnswers((all) => ({ ...all, [field.id]: answer }));
          },
          record_outcome: (p: unknown) => {
            const o = toOutcome(p);
            if (o) setResult(o);
          },
        },
        onMessage: ({ message, source }) => say(source === "user" ? "you" : "agent", message),
        onModeChange: ({ mode }) => setSpeaking(mode === "speaking"),
        onDisconnect: () => {
          session.current = null;
          setPhase("ended");
        },
        onError: () => setError("The line dropped. What was collected is kept on the right."),
      });
      setPhase("live");
    } catch (e) {
      session.current = null;
      setError(problem(e));
      setPhase("idle");
    }
  };

  const hangUp = () => void session.current?.endSession().catch(() => {});
  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !session.current) return;
    session.current.sendUserMessage(text);
    say("you", text);
    setDraft("");
  };
  const toggleMute = () => {
    session.current?.setMicMuted(!muted);
    setMuted(!muted);
  };

  const got = set.fields.filter((f) => answers[f.id]).length;
  const fit = liveFit(answers);
  // The agent names the outcome. A call cut short before that is read from what was collected.
  const outcome: CallOutcome | null = result?.outcome ?? (phase === "ended" && got ? (got === set.fields.length ? "completed" : "partial") : null);
  const busy = phase === "connecting" || phase === "live";

  return (
    <>
      <PageIntro
        title="Talk to the agent"
        intro="This is the real voice agent, not a recording. It calls you about the Macon job. Answer as a glass shop would and the row on the right fills in while you talk."
      />
      {!AGENT_ID ? (
        <Card className="rise">
          <Empty>The voice agent is not connected on this server. The sample runs show the same call flow.</Empty>
        </Card>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-5">
          <Card className="rise lg:col-span-3">
            <CardHeader
              title="The call"
              icon={<PhoneCall />}
              eyebrow={phase === "live" ? `${clockLen(seconds)} · ${speaking ? "Riley is speaking" : input === "voice" ? (muted ? "Your microphone is muted" : "Listening") : "Waiting for your reply"}` : phase === "connecting" ? "Connecting" : phase === "ended" ? `Ended after ${clockLen(seconds)}` : "You play the vendor"}
              right={
                phase === "live" ? (
                  <div className="flex items-center gap-2">
                    {input === "voice" && (
                      <button type="button" onClick={toggleMute} aria-pressed={muted} className={secondaryButton}>
                        {muted ? <MicOff size={13} aria-hidden="true" /> : <Mic size={13} aria-hidden="true" />} {muted ? "Unmute" : "Mute"}
                      </button>
                    )}
                    <button type="button" onClick={hangUp} className={cx(secondaryButton, "!border-transparent !bg-bad-soft !text-bad")}>
                      <PhoneOff size={13} aria-hidden="true" /> End the call
                    </button>
                  </div>
                ) : undefined
              }
            />

            {!busy && (
              <div className="border-t border-line px-5 py-5">
                {phase === "ended" && outcome && (
                  <div className="mb-5 rounded-xl border border-line bg-surface-2 px-4 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill tone={OUTCOME[outcome].tone}>{OUTCOME[outcome].label}</Pill>
                      <span className="text-[13px] text-ink">{result?.note || `${got} of ${set.fields.length} answers collected.`}</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">{NEXT[outcome]}</p>
                  </div>
                )}
                {phase === "ended" && !outcome && <p className="mb-5 text-[13px] text-muted">The call ended before any answer was collected.</p>}
                <div className="flex flex-wrap items-center gap-3">
                  <Segmented<Input> label="How you answer" value={input} onChange={setInput} options={[{ value: "voice", label: "Speak" }, { value: "text", label: "Type" }]} />
                  <button type="button" onClick={start} className={primaryButton}>
                    <PhoneCall size={16} aria-hidden="true" /> {phase === "ended" ? "Start another call" : "Start the call"}
                  </button>
                </div>
                <p role="alert" className={cx("mt-3 text-[13px] text-warn", !error && "hidden")}>
                  {error}
                </p>
                {phase === "idle" && (
                  <>
                    <h3 className="mt-6 text-[13px] font-medium text-ink">Things to try</h3>
                    <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1.5 text-[13px] text-muted sm:grid-cols-2">
                      {TRY.map((t) => (
                        <li key={t} className="flex gap-2">
                          <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                          {t}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                <p className="mt-6 flex items-start gap-2 text-xs leading-relaxed text-faint">
                  <ShieldCheck size={14} className="mt-px shrink-0" aria-hidden="true" />
                  <span>{input === "voice" ? "Your browser asks for the microphone. " : ""}ElevenLabs runs the conversation and keeps its transcript{input === "voice" ? " and recording" : ""} in the account behind this demo. A call ends after ten minutes, or after 45 seconds of silence.</span>
                </p>
              </div>
            )}

            {(busy || lines.length > 0) && (
              <div className="border-t border-line px-5 py-4">
                <ol className="max-h-[440px] space-y-3 overflow-y-auto pr-1" aria-live="polite" tabIndex={0} aria-label="What was said">
                  {lines.map((l, i) => (
                    <li key={i} className={cx("flex", l.who === "you" && "justify-end")}>
                      <div className={cx("max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed", l.who === "agent" ? "bg-accent-soft text-ink" : "border border-line bg-surface-2 text-ink")}>
                        <span className="mb-0.5 block text-[10px] font-medium uppercase tracking-wide text-faint">{l.who === "agent" ? "Riley" : "You"}</span>
                        {l.text}
                      </div>
                    </li>
                  ))}
                  {busy && (
                    <li ref={end} className="flex items-center justify-center gap-2 py-1 text-[11px] text-faint">
                      {phase === "connecting" ? (
                        "Connecting…"
                      ) : (
                        <>
                          <span className="bars text-accent" aria-hidden="true">
                            <span />
                            <span />
                            <span />
                            <span />
                          </span>
                          On the line
                        </>
                      )}
                    </li>
                  )}
                </ol>
                {phase === "live" && input === "text" && (
                  <form onSubmit={send} className="mt-4 flex gap-2">
                    <label htmlFor="reply" className="sr-only">
                      Your reply
                    </label>
                    <input id="reply" value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={300} autoComplete="off" placeholder="Sure, go ahead." className="field min-w-0 flex-1" />
                    <button type="submit" disabled={!draft.trim()} className={primaryButton}>
                      <Send size={15} aria-hidden="true" /> Send
                    </button>
                  </form>
                )}
              </div>
            )}
          </Card>

          <div className="space-y-4 lg:col-span-2">
            <Card className="rise">
              <CardHeader title="The row this call fills" icon={<ListChecks />} eyebrow={`${got} of ${set.fields.length}`} />
              <ul className="border-t border-line">
                {set.fields.map((f) => {
                  const a = answers[f.id];
                  return (
                    <li key={f.id} className="border-b border-line px-5 py-3 last:border-b-0">
                      <div className="flex items-baseline justify-between gap-4">
                        <span className="text-[13px] text-faint">{f.label}</span>
                        <span className={cx("text-right text-sm", a ? "font-medium text-ink" : "text-faint")}>
                          {a ? a.display : phase === "ended" ? "Not collected" : "Not asked yet"}
                          {a && <CheckMark confidence={a.confidence} />}
                        </span>
                      </div>
                      {a?.quote && <p className="mt-1 text-xs leading-relaxed text-muted">&ldquo;{a.quote}&rdquo;</p>}
                    </li>
                  );
                })}
              </ul>
            </Card>

            {got > 0 && (
              <Card className="rise">
                <CardHeader
                  title="Fit for the job"
                  icon={<ShieldCheck />}
                  right={<VerdictPill verdict={fit.a.verdict} />}
                  eyebrow={fit.quote ? `${money(fit.quote.total)} for ${fit.run.qty}${fit.quote.firm ? "" : ", not firm"}` : undefined}
                />
                <div className="border-t border-line">
                  <Checks a={fit.a} />
                </div>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}
