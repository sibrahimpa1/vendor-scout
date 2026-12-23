"use client";

import { ArrowLeft, Check, Flag, ListChecks, MessageSquareText, PhoneCall, PhoneForwarded, PhoneIncoming, PhoneOutgoing, Star, StickyNote, Store, Target } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Attempts, CheckMark, Fact, OutcomeBadge, StatusBadge, Transcript } from "@/components/bits";
import { Checks, VerdictPill } from "@/components/fit";
import { PageSkeleton } from "@/components/shell";
import { Card, CardHeader, Empty, Pill, cx, secondaryButton } from "@/components/ui";
import { hasResult, isCalled, isLive } from "@/lib/engine";
import { clockLen, money } from "@/lib/fmt";
import { getSet } from "@/lib/question-sets";
import { formatDay, formatTime, formatWhen } from "@/lib/rules";
import { board } from "@/lib/scout";
import { actions, useApp } from "@/lib/store";
import { COST_PER_MIN, callSeconds } from "@/lib/view";

function Missing({ what, href }: { what: string; href: string }) {
  return (
    <Card>
      <Empty>
        This {what} is not in the demo any more.{" "}
        <Link href={href} className="text-accent hover:underline">
          Go back
        </Link>
      </Empty>
    </Card>
  );
}

export function CallView({ id }: { id: string }) {
  const s = useApp();
  const [highlight, setHighlight] = useState<number | null>(null);
  // A link from the review table points at one line: #turn-7.
  useEffect(() => {
    const m = window.location.hash.match(/^#turn-(\d+)$/);
    if (!m || !s) return;
    const n = Number(m[1]);
    const el = document.getElementById(`turn-${n}`);
    if (el) {
      el.scrollIntoView({ block: "center" });
      queueMicrotask(() => setHighlight(n));
    }
    // Runs once the state has loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s == null]);
  if (!s) return <PageSkeleton />;
  const call = s.calls.find((c) => c.id === id);
  if (!call) return <Missing what="call" href="/runs" />;
  const v = s.vendors.find((x) => x.id === call.vendorId)!;
  const run = s.runs.find((r) => r.id === call.runId)!;
  const set = getSet(run.setId);
  const live = isLive(call);
  const secs = callSeconds(call, s.clock);
  const captured = set.fields.map((f) => ({ f, a: v.answers[f.id] })).filter((x) => x.a && x.a.callId === call.id);
  const Icon = call.direction === "inbound" ? PhoneIncoming : PhoneOutgoing;
  const follow = s.callbacks.find((cb) => cb.fromCallId === call.id);

  return (
    <>
      <Link href={`/runs/${run.id}`} className="rise mb-4 inline-flex min-h-8 items-center gap-1.5 text-xs text-muted hover:text-accent">
        <ArrowLeft size={13} aria-hidden="true" /> {run.name}
      </Link>
      <header className="rise mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className={cx("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl", call.direction === "inbound" ? "bg-good-soft text-good" : "bg-accent-soft text-accent")}>
            <Icon size={22} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="display text-[26px] leading-tight text-ink">{v.name}</h1>
            <p className="num mt-1 text-sm text-muted">
              {call.direction === "inbound" ? "They called back" : `Outgoing call, attempt ${call.attempt}`} · {formatDay(call.startedAt, v.tz)}, {formatTime(call.startedAt, v.tz)} · {v.phone}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <OutcomeBadge outcome={call.outcome} live={live} />
          <Link href={`/vendors/${v.id}`} className={secondaryButton}>
            <Store size={13} aria-hidden="true" /> Vendor
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="rise lg:col-span-3">
          <CardHeader title="Transcript" icon={<MessageSquareText />} eyebrow={live ? "Live, line by line" : `${call.turns.length} lines`} />
          <div className="border-t border-line px-5 py-5">
            <Transcript call={call} highlight={highlight} follow />
          </div>
        </Card>
        <div className="space-y-4 lg:col-span-2">
          <Card className="rise">
            <CardHeader title="This call" icon={<PhoneCall />} />
            <dl className="divide-y divide-line px-5 pb-3">
              <Fact label="Length">
                <span className="num">{clockLen(secs)}</span>
                {live && <span className="ml-2 text-xs text-accent">and counting</span>}
              </Fact>
              <Fact label="Est. cost">
                <span className="num">{secs < 45 ? "under 10 cents" : `$${((secs / 60) * COST_PER_MIN).toFixed(2)}`}</span>
              </Fact>
              <Fact label="Result">{live ? "In progress" : call.summary}</Fact>
              {follow && (
                <Fact label="What follows">
                  {follow.kind === "scheduled" && `The agent calls again at ${formatWhen(follow.dueAt!, s.clock, v.tz)}.`}
                  {follow.kind === "awaiting_inbound" && `Waiting for their call, reference ${v.ref}.`}
                  {follow.kind === "handoff" && "A person calls them."}{" "}
                  <Link href="/callbacks" className="text-accent hover:underline">
                    Callbacks
                  </Link>
                </Fact>
              )}
            </dl>
          </Card>
          <Card className="rise">
            <CardHeader title="Captured on this call" icon={<ListChecks />} eyebrow={captured.length ? `${captured.length} of ${set.fields.length}` : undefined} />
            {captured.length ? (
              <ul className="border-t border-line">
                {captured.map(({ f, a }) => (
                  <li key={f.id} className="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      onClick={() => {
                        setHighlight(a.turn);
                        document.getElementById(`turn-${a.turn}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
                      }}
                      className="flex w-full cursor-pointer items-baseline justify-between gap-4 px-5 py-2.5 text-left text-[13px] transition-colors hover:bg-accent-soft"
                      title="Show the line this came from"
                    >
                      <span className="shrink-0 text-faint">{f.label}</span>
                      <span className="min-w-0 text-right text-ink [overflow-wrap:anywhere]">
                        {a.display}
                        <CheckMark confidence={a.confidence} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>{live ? "Nothing captured yet." : "No answers were given on this call."}</Empty>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

export function VendorView({ id }: { id: string }) {
  const s = useApp();
  if (!s) return <PageSkeleton />;
  const v = s.vendors.find((x) => x.id === id);
  if (!v) return <Missing what="vendor" href="/runs" />;
  const run = s.runs.find((r) => r.id === v.runId)!;
  const set = getSet(run.setId);
  const calls = s.calls.filter((c) => c.vendorId === v.id).sort((a, b) => a.startedAt - b.startedAt);
  const callbacks = s.callbacks.filter((c) => c.vendorId === v.id);
  const canRecall = !s.dnc.some((d) => d.phone === v.phone) && !["dialing", "in_call", "queued", "found", "skipped", "held"].includes(v.status);
  const canAdd = (v.status === "skipped" || v.status === "held") && run.status !== "draft" && !s.dnc.some((d) => d.phone === v.phone);
  const fit = board(s.vendors.filter((x) => x.runId === run.id), run, set);
  const row = fit.rows.find((r) => r.vendor.id === v.id);

  return (
    <>
      <Link href={`/runs/${run.id}`} className="rise mb-4 inline-flex min-h-8 items-center gap-1.5 text-xs text-muted hover:text-accent">
        <ArrowLeft size={13} aria-hidden="true" /> {run.name}
      </Link>
      <header className="rise mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="display text-[28px] leading-tight text-ink">{v.name}</h1>
            <StatusBadge status={v.status} />
            {v.review === "approved" && <Pill tone="good">Approved</Pill>}
            {v.review === "flagged" && <Pill tone="warn">Flagged</Pill>}
          </div>
          <p className="num mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <span>{v.phone}</span>
            <span>
              {v.address}, {v.city}, {v.state}
            </span>
            <span>{v.distanceMi} mi away</span>
            <span className="inline-flex items-center gap-1">
              <Star size={12} className="text-warn" aria-hidden="true" />
              {v.rating.toFixed(1)} ({v.reviews})
            </span>
          </p>
          <p className="mt-2 text-[13px] text-faint">
            {v.hours} · Source: {v.source} · Match {v.match}: {v.matchNote.toLowerCase()}
          </p>
          {v.known && (
            <p className="mt-1 text-[13px] text-faint">
              {isCalled(v.known.status) ? "Called before" : "Earlier search"}, {formatDay(v.known.at, v.tz)} ({v.known.runName}): {v.known.line.charAt(0).toLowerCase() + v.known.line.slice(1)}.
            </p>
          )}
          {v.referredBy.length > 0 && <p className="mt-1 text-[13px] text-accent">Recommended on a call by {v.referredBy.join(" and ")}.</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" hidden={!hasResult(v)} onClick={() => actions.review(v.id, v.review === "approved" ? "pending" : "approved")} aria-pressed={v.review === "approved"} className={cx(secondaryButton, v.review === "approved" && "!border-transparent !bg-good !text-[var(--bg)]")}>
            <Check size={13} aria-hidden="true" /> {v.review === "approved" ? "Approved" : "Approve"}
          </button>
          <button type="button" onClick={() => actions.review(v.id, v.review === "flagged" ? "pending" : "flagged")} aria-pressed={v.review === "flagged"} className={cx(secondaryButton, v.review === "flagged" && "!border-transparent !bg-warn-soft !text-warn")}>
            <Flag size={13} aria-hidden="true" /> {v.review === "flagged" ? "Flagged" : "Flag"}
          </button>
          {canAdd ? (
            <button type="button" onClick={() => actions.addToCalls(v.id)} className={secondaryButton}>
              <PhoneForwarded size={13} aria-hidden="true" /> Call it
            </button>
          ) : (
            <button type="button" onClick={() => actions.recall(v.id)} disabled={!canRecall} title={canRecall ? "Put this vendor back in the queue for one more call" : "Not available for this vendor right now"} className={cx(secondaryButton, "disabled:cursor-not-allowed disabled:opacity-50")}>
              <PhoneForwarded size={13} aria-hidden="true" /> Call again
            </button>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="rise lg:col-span-3">
          <CardHeader title="Answers" icon={<ListChecks />} eyebrow={`${Object.keys(v.answers).length} of ${set.fields.length} collected`} />
          <ul className="border-t border-line">
            {set.fields.map((f) => {
              const a = v.answers[f.id];
              return (
                <li key={f.id} className="border-b border-line px-5 py-3.5 last:border-b-0">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="text-[13px] text-faint">{f.label}</span>
                    <span className={cx("text-right text-sm", a ? "font-medium text-ink" : "text-faint")}>
                      {a ? a.display : "No answer"}
                      {a && <CheckMark confidence={a.confidence} />}
                      {a?.edited && <span className="ml-1.5 text-[10px] font-normal uppercase tracking-wide text-faint">edited</span>}
                    </span>
                  </div>
                  {a?.quote && (
                    <p className="mt-1.5 text-xs leading-relaxed text-muted">
                      &ldquo;{a.quote}&rdquo;{" "}
                      {a.callId && (
                        <Link href={`/calls/${a.callId}#turn-${a.turn}`} className="whitespace-nowrap text-accent hover:underline">
                          Open the call
                        </Link>
                      )}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="space-y-4 lg:col-span-2">
          {row && (
            <Card className="rise">
              <CardHeader
                title="Fit for this job"
                icon={<Target />}
                eyebrow={row.rank != null ? `Rank ${row.rank} of ${fit.counts.qualified}, score ${row.score}` : row.quote ? `${money(row.quote.total)} for ${run.qty}` : undefined}
                right={<VerdictPill verdict={row.a.verdict} />}
              />
              <div className="border-t border-line">
                <Checks a={row.a} />
              </div>
              {row.reasons.length > 0 && <p className="border-t border-line px-5 py-3 text-xs leading-snug text-muted">{row.reasons.join(". ")}.</p>}
            </Card>
          )}
          <Card className="rise">
            <CardHeader title="Calls" icon={<PhoneCall />} right={<Attempts used={v.attempts} max={s.settings.maxAttempts} />} />
            {calls.length ? (
              <ol className="border-t border-line">
                {calls.map((c) => {
                  const Icon = c.direction === "inbound" ? PhoneIncoming : PhoneOutgoing;
                  return (
                    <li key={c.id} className="border-b border-line last:border-b-0">
                      <Link href={`/calls/${c.id}`} className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-surface-2/60">
                        <Icon size={15} className={cx("mt-0.5 shrink-0", c.direction === "inbound" ? "text-good" : "text-accent")} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="num flex flex-wrap items-center gap-x-2 text-[13px] text-ink">
                            {formatTime(c.startedAt, v.tz)}
                            <span className="text-faint">{c.direction === "inbound" ? "they called back" : `attempt ${c.attempt}`}</span>
                            <span className="text-faint">{clockLen(callSeconds(c, s.clock))}</span>
                          </div>
                          <div className="mt-0.5 text-xs leading-snug text-muted">{isLive(c) ? "In progress." : c.summary}</div>
                        </div>
                        <OutcomeBadge outcome={c.outcome} live={isLive(c)} />
                      </Link>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <Empty>Not called yet.</Empty>
            )}
            {callbacks
              .filter((cb) => cb.status === "open")
              .map((cb) => (
                <p key={cb.id} className="border-t border-line px-5 py-3 text-xs leading-snug text-muted">
                  <span className="font-medium text-ink">Open: </span>
                  {cb.kind === "scheduled" && `the agent calls at ${formatWhen(cb.dueAt!, s.clock, v.tz)}. ${cb.note}`}
                  {cb.kind === "awaiting_inbound" && `waiting for their call after a voicemail, reference ${v.ref}.`}
                  {cb.kind === "handoff" && cb.note}
                </p>
              ))}
          </Card>
          <Card className="rise">
            <CardHeader title="Note" icon={<StickyNote />} />
            <div className="px-5 pb-5">
              <label htmlFor="note" className="sr-only">
                Note about this vendor
              </label>
              <textarea id="note" rows={3} value={v.note} onChange={(e) => actions.note(v.id, e.target.value)} placeholder="Anything the team should know about this vendor" className="field" />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
