"use client";

import { Activity as ActivityIcon, ArrowRight, FastForward, ListChecks, PhoneCall, Plus, Undo2 } from "lucide-react";
import Link from "next/link";
import { LineCard, StatusBadge } from "@/components/bits";
import { PageSkeleton } from "@/components/shell";
import { Card, CardHeader, Empty, IntroStat, PageIntro, Pill, Ring, cx, secondaryButton } from "@/components/ui";
import { hasResult, isLive, nextEventAt } from "@/lib/engine";
import { ago, plural } from "@/lib/fmt";
import { getSet } from "@/lib/question-sets";
import { formatWhen } from "@/lib/rules";
import { actions, useApp } from "@/lib/store";
import type { AppState, Vendor } from "@/lib/types";
import { bestPrice, runStats, soonest } from "@/lib/view";

const TONE_DOT = { good: "bg-good", warn: "bg-warn", bad: "bg-bad", neutral: "bg-faint", accent: "bg-accent" } as const;

/** A vendor's price for sorting. No clear number sorts last. */
const price = (v: Vendor) => (typeof v.answers.price?.value === "number" ? v.answers.price.value : Number.MAX_SAFE_INTEGER);

/** The four steps of the work, each with what is in it right now and a link to where it happens. */
function Flow({ s }: { s: AppState }) {
  const stats = (id: string) => {
    const run = s.runs.find((r) => r.id === id)!;
    return runStats(s, run, getSet(run.setId).fields.map((f) => f.id));
  };
  const draft = s.runs.find((r) => r.status === "draft");
  const calling = s.runs.find((r) => r.status === "running" || r.status === "paused");
  const finished = s.runs.filter((r) => r.status === "completed");
  const review = finished.find((r) => stats(r.id).needsCheck > 0) ?? finished[0];
  const c = calling ? stats(calling.id) : null;
  const rv = review ? stats(review.id) : null;

  const steps: { title: string; text: string; href?: string; todo?: boolean; live?: boolean }[] = [
    { title: "Search", text: "Pick a US city and the questions to ask.", href: "/runs/new" },
    {
      title: "Approve the list",
      text: draft ? `${draft.name}: ${plural(s.vendors.filter((v) => v.runId === draft.id && v.selected).length, "vendor")} ticked.` : "No list is waiting.",
      href: draft ? `/runs/${draft.id}` : undefined,
      todo: Boolean(draft),
    },
    {
      title: "Calls",
      text: calling && c ? (calling.status === "paused" ? `${calling.name} is paused.` : `${c.live} on the line, ${c.waiting} waiting, ${c.done} of ${c.approved} done.`) : "No run is calling.",
      href: calling ? `/runs/${calling.id}` : undefined,
      live: calling?.status === "running",
    },
    {
      title: "Review",
      text: review && rv ? (rv.needsCheck ? `${plural(rv.needsCheck, "row")} to check in ${review.name}.` : `${review.name}: ${rv.approvedRows} of ${rv.results} approved.`) : "No finished run yet.",
      href: review ? `/runs/${review.id}` : undefined,
      todo: Boolean(rv?.needsCheck),
    },
  ];

  return (
    <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
      {steps.map((st, i) => {
        const body = (
          <>
            <span className="flex items-center gap-2">
              <span className={cx("num flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold", st.todo ? "bg-warn-soft text-warn" : "bg-accent-soft text-accent")}>{i + 1}</span>
              <span className="text-[13px] font-medium text-ink">{st.title}</span>
              {st.live && <span className="live-dot" aria-hidden="true" />}
              {st.todo && <Pill tone="warn">Needs you</Pill>}
              {st.href && <ArrowRight size={13} className="ml-auto shrink-0 text-faint transition-colors group-hover/step:text-accent" aria-hidden="true" />}
            </span>
            <span className="mt-1 block text-xs leading-snug text-muted">{st.text}</span>
          </>
        );
        return (
          <li key={st.title} className="border-b border-line last:border-b-0 sm:[&:nth-child(n+3)]:border-b-0 sm:odd:border-r lg:border-b-0 lg:border-r lg:last:border-r-0">
            {st.href ? (
              <Link href={st.href} className="group/step block h-full px-5 py-3.5 transition-colors hover:bg-surface-2/60 sm:px-6">
                {body}
              </Link>
            ) : (
              <div className="h-full px-5 py-3.5 sm:px-6">{body}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function Overview() {
  const s = useApp();
  if (!s) return <PageSkeleton />;

  const live = s.calls.filter(isLive);
  const waitingList = s.runs.find((r) => r.status === "draft");
  const active = s.runs.find((r) => r.status === "running" || r.status === "paused") ?? waitingList ?? s.runs[0];
  const reviewRun = s.runs.find((r) => r.status === "completed");
  const openCallbacks = s.callbacks.filter((c) => c.status === "open");
  const allFields = (runId: string) => getSet(s.runs.find((r) => r.id === runId)!.setId).fields.map((f) => f.id);
  const totals = s.runs.map((r) => runStats(s, r, allFields(r.id)));
  const sum = (k: "reached" | "results" | "needsCheck") => totals.reduce((n, t) => n + t[k], 0);
  const next = nextEventAt(s);

  const a = active ? runStats(s, active, allFields(active.id)) : null;
  const reviewVendors = reviewRun ? s.vendors.filter((v) => v.runId === reviewRun.id) : [];
  const low = bestPrice(reviewVendors);
  const soon = soonest(reviewVendors);
  const r = reviewRun ? runStats(s, reviewRun, allFields(reviewRun.id)) : null;

  return (
    <>
      <PageIntro
        title="Find vendors, call them, review the answers"
        intro="The agent searches a US location, phones the vendors with your questions, handles voicemail and callbacks, and fills one table for a person to review."
        stats={
          <>
            <IntroStat label="Reached" value={sum("reached")} help="Vendors where a person picked up and talked, across all runs." />
            <IntroStat label="With answers" value={sum("results")} help="Vendors that gave answers worth reviewing." />
            <IntroStat label="Callbacks" value={openCallbacks.length} help="Open callbacks: booked calls, voicemails waiting for a call back, and hand-offs to a person." />
            <IntroStat label="To check" value={sum("needsCheck")} valueTone={sum("needsCheck") ? "warn" : "neutral"} help="Rows where an answer is missing or the vendor was not definite." />
          </>
        }
      >
        <Flow s={s} />
      </PageIntro>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        {active && a && (
          <section className="hero-card rise p-6 lg:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
                {active.status === "running" && <span className="live-dot !bg-white" aria-hidden="true" />}
                {active.status === "running" ? "Calling now" : active.status === "paused" ? "Paused" : active.status === "draft" ? "Waiting for approval" : "Finished"}
              </span>
              <span className="num text-xs text-[var(--on-hero-muted)]">
                {active.location.city}, {active.location.state} · {active.radiusMi} mi
              </span>
            </div>
            <div className="mt-5 flex items-center gap-5">
              <Ring value={a.approved ? a.done / a.approved : 0} size={112} stroke={9}>
                <span className="display text-[26px] leading-none text-white">{a.done}</span>
                <span className="num mt-1 text-[11px] text-[var(--on-hero-muted)]">of {a.approved} done</span>
              </Ring>
              <div className="min-w-0">
                <h2 className="display text-[22px] leading-tight">{active.name}</h2>
                <p className="mt-1.5 text-[13px] leading-snug text-[var(--on-hero-muted)]">Asking about {active.job}.</p>
              </div>
            </div>
            <dl className="num mt-5 grid grid-cols-3 gap-2 text-center">
              {[
                ["Answered", a.results],
                ["Waiting", a.waiting],
                ["On the line", a.live],
              ].map(([k, v]) => (
                <div key={k} className="rounded-xl bg-white/10 px-2 py-2.5">
                  <dd className="display text-xl leading-none">{v}</dd>
                  <dt className="mt-1 text-[11px] text-[var(--on-hero-muted)]">{k}</dt>
                </div>
              ))}
            </dl>
            <div className="mt-5 flex flex-wrap gap-2">
              <Link href={`/runs/${active.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-medium text-[#2b1f86] transition-[filter] hover:brightness-95">
                {active.status === "draft" ? "Approve the list" : active.status === "completed" ? "Review the table" : "Watch the calls"} <ArrowRight size={15} aria-hidden="true" />
              </Link>
              <Link href="/runs/new" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/30 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10">
                <Plus size={15} aria-hidden="true" /> New run
              </Link>
            </div>
          </section>
        )}

        <Card className="rise lg:col-span-3">
          <CardHeader
            title="Ready for review"
            icon={<ListChecks />}
            eyebrow={reviewRun ? reviewRun.name : undefined}
            right={
              reviewRun && (
                <Link href={`/runs/${reviewRun.id}`} className={secondaryButton}>
                  Open the table <ArrowRight size={13} aria-hidden="true" />
                </Link>
              )
            }
          />
          {reviewRun && r ? (
            <>
              <div className="grid grid-cols-3 gap-2 px-5 pb-4">
                <div className="rounded-xl border border-line bg-surface-2/60 px-3 py-3">
                  <div className="text-xs text-muted">Lowest price</div>
                  <div className="display mt-1 text-2xl leading-none text-ink">{low ? low.answers.price.display : "—"}</div>
                  <div className="mt-1.5 truncate text-[11px] text-faint">{low?.name ?? "No clear price yet"}</div>
                </div>
                <div className="rounded-xl border border-line bg-surface-2/60 px-3 py-3">
                  <div className="text-xs text-muted">Soonest start</div>
                  <div className="display mt-1 truncate text-2xl leading-none text-ink">{soon ? (soon.answers.availability ?? soon.answers.lead).display : "—"}</div>
                  <div className="mt-1.5 truncate text-[11px] text-faint">{soon?.name ?? "No date yet"}</div>
                </div>
                <div className="rounded-xl border border-line bg-surface-2/60 px-3 py-3">
                  <div className="text-xs text-muted">Reviewed</div>
                  <div className="display mt-1 text-2xl leading-none text-ink">
                    {r.approvedRows}
                    <span className="ml-1 font-sans text-sm text-muted">of {r.results}</span>
                  </div>
                  <div className={cx("mt-1.5 text-[11px]", r.needsCheck ? "text-warn" : "text-faint")}>{r.needsCheck ? `${plural(r.needsCheck, "row")} to check` : "Nothing to check"}</div>
                </div>
              </div>
              <ul className="border-t border-line">
                {reviewVendors
                  .filter(hasResult)
                  .sort((x, y) => price(x) - price(y))
                  .slice(0, 4)
                  .map((v) => (
                    <li key={v.id} className="border-b border-line last:border-b-0">
                      <Link href={`/vendors/${v.id}`} className="flex min-h-12 items-center gap-3 px-5 py-2 text-[13px] transition-colors hover:bg-surface-2/60">
                        <span className="min-w-0 flex-1 truncate text-ink">{v.name}</span>
                        <span className="num hidden w-28 shrink-0 text-right text-muted sm:block">{v.answers.price?.display ?? "No price"}</span>
                        <span className="hidden w-40 shrink-0 truncate text-right text-faint md:block">{(v.answers.availability ?? v.answers.lead)?.display ?? ""}</span>
                        {v.review === "approved" ? <Pill tone="good">Approved</Pill> : v.review === "flagged" ? <Pill tone="warn">Flagged</Pill> : <StatusBadge status={v.status} />}
                      </Link>
                    </li>
                  ))}
              </ul>
            </>
          ) : (
            <Empty>No finished run yet.</Empty>
          )}
        </Card>
      </div>

      <section className="rise mt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1">
          <h2 className="chip">
            <span className="chip-icon" aria-hidden="true">
              <PhoneCall />
            </span>
            Live calls
          </h2>
          <span className="text-xs text-faint">
            {live.length ? `${plural(live.length, "call")} on the line` : ""}
          </span>
        </div>
        {live.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {live.map((c) => (
              <LineCard key={c.id} s={s} call={c} vendor={s.vendors.find((v) => v.id === c.vendorId)!} />
            ))}
          </div>
        ) : (
          <div className="card flex flex-wrap items-center justify-between gap-3 px-5 py-5">
            <p className="text-sm text-muted">
              {next != null
                ? `No call on the line. Next call at ${formatWhen(next, s.clock, "America/New_York")} ET.`
                : s.runs.some((x) => x.status === "running")
                  ? "No call on the line."
                  : waitingList
                    ? `No run is calling. ${waitingList.name} is waiting for your approval.`
                    : "No run is calling."}
            </p>
            {next != null ? (
              <button type="button" onClick={() => actions.skip()} className={secondaryButton}>
                <FastForward size={13} aria-hidden="true" /> Skip to it
              </button>
            ) : waitingList ? (
              <Link href={`/runs/${waitingList.id}`} className={secondaryButton}>
                Approve the list <ArrowRight size={13} aria-hidden="true" />
              </Link>
            ) : (
              <Link href="/runs/new" className={secondaryButton}>
                <Plus size={13} aria-hidden="true" /> New run
              </Link>
            )}
          </div>
        )}
      </section>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="rise lg:col-span-2">
          <CardHeader
            title="Callbacks"
            icon={<Undo2 />}
            eyebrow={`${openCallbacks.length} open`}
            right={
              <Link href="/callbacks" className={secondaryButton}>
                All
              </Link>
            }
          />
          {openCallbacks.length ? (
            <ul>
              {openCallbacks.slice(0, 5).map((cb) => {
                const v = s.vendors.find((x) => x.id === cb.vendorId)!;
                return (
                  <li key={cb.id} className="border-t border-line">
                    <Link href={`/vendors/${v.id}`} className="flex items-start gap-3 px-5 py-3 transition-colors hover:bg-surface-2/60">
                      <span className={cx("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", cb.kind === "handoff" ? "bg-warn" : cb.kind === "scheduled" ? "bg-accent" : "bg-faint")} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] text-ink">{v.name}</div>
                        <div className="mt-0.5 text-xs leading-snug text-muted">
                          {cb.kind === "scheduled" && `The agent calls at ${formatWhen(cb.dueAt!, s.clock, v.tz)}. ${cb.note}`}
                          {cb.kind === "awaiting_inbound" && `Voicemail left, reference ${v.ref}. Waiting for their call.`}
                          {cb.kind === "handoff" && cb.note}
                        </div>
                      </div>
                      <Pill tone={cb.kind === "handoff" ? "warn" : cb.kind === "scheduled" ? "accent" : "neutral"}>{cb.kind === "handoff" ? "For a person" : cb.kind === "scheduled" ? "Booked" : "Waiting"}</Pill>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <Empty>No open callbacks.</Empty>
          )}
        </Card>

        <Card className="rise lg:col-span-3">
          <CardHeader title="Activity" icon={<ActivityIcon />} eyebrow="Newest first" />
          <ul className="max-h-[340px] overflow-y-auto">
            {s.activity.slice(0, 30).map((e) => {
              const href = e.callId ? `/calls/${e.callId}` : e.vendorId ? `/vendors/${e.vendorId}` : `/runs/${e.runId}`;
              return (
                <li key={e.id} className="border-t border-line">
                  <Link href={href} className="flex items-start gap-3 px-5 py-2.5 transition-colors hover:bg-surface-2/60">
                    <span className={cx("mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full", TONE_DOT[e.tone])} aria-hidden="true" />
                    <span className="min-w-0 flex-1 text-[13px] leading-snug text-muted">{e.text}</span>
                    <span className="num shrink-0 whitespace-nowrap text-[11px] text-faint">{ago(e.at, s.clock)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
