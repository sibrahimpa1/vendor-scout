"use client";

import { ArrowRight, BookOpen, ChevronDown, FastForward, ListChecks, ListTodo, PhoneCall, Plus, Route, Search, TableProperties, UserCheck } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";
import { LineCard } from "@/components/bits";
import { VerdictPill } from "@/components/fit";
import { PageSkeleton } from "@/components/shell";
import { Card, CardHeader, Empty, Pill, cx, primaryButton, secondaryButton } from "@/components/ui";
import { isLive, nextEventAt } from "@/lib/engine";
import { money, plural } from "@/lib/fmt";
import { tzAbbr } from "@/lib/geo";
import { getSet } from "@/lib/question-sets";
import { formatWhen } from "@/lib/rules";
import { actions, useApp } from "@/lib/store";
import { runStats } from "@/lib/view";

const STEPS: { icon: ReactNode; title: string; who: "You" | "Agent"; text: string; here: string }[] = [
  { icon: <Search />, title: "Search", who: "You", text: "Pick a US city, the questions to ask and what the job needs. The agent lists the vendors near it.", here: "New run" },
  { icon: <UserCheck />, title: "Approve", who: "You", text: "Tick who to call on the list that comes back. Nobody is called before that.", here: "Needs you" },
  { icon: <PhoneCall />, title: "Calls", who: "Agent", text: "It phones several vendors at once with the same questions, leaves a voicemail, calls back when asked, and passes on anyone who wants a person.", here: "Calling now" },
  { icon: <TableProperties />, title: "Review", who: "You", text: "The answers land in one ranked table. Click a value to read the vendor's own words, then approve the row.", here: "Needs you, Latest results" },
];

const HOWTO_KEY = "vendor-scout-howto";

/** The four steps of a run and where each one shows on this page. Stays closed once a visitor closes it. */
function HowItWorks() {
  const [open, setOpen] = useState(() => {
    try {
      return window.localStorage.getItem(HOWTO_KEY) !== "closed";
    } catch {
      return true;
    }
  });
  return (
    <Card className="rise mb-4">
      <details
        open={open}
        className="group"
        onToggle={(e) => {
          const now = e.currentTarget.open;
          setOpen(now);
          try {
            window.localStorage.setItem(HOWTO_KEY, now ? "open" : "closed");
          } catch {
            // Private mode: the section just opens again next time.
          }
        }}
      >
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h2 className="chip">
              <span className="chip-icon" aria-hidden="true">
                <Route />
              </span>
              How it works
            </h2>
            <span className="text-xs text-faint">A run has four steps. Three are yours, the calling is the agent&apos;s</span>
          </span>
          <span className="inline-flex min-h-9 items-center gap-1 text-xs text-muted group-hover:text-ink">
            {open ? "Hide" : "Show"}
            <ChevronDown size={14} className="transition-transform duration-150 group-open:rotate-180" aria-hidden="true" />
          </span>
        </summary>
        <ol className="grid grid-cols-1 gap-3 px-5 pb-5 sm:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((st, i) => (
            <li key={st.title} className="flex flex-col rounded-xl border border-line bg-surface-2/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className={cx("flex h-9 w-9 items-center justify-center rounded-lg [&>svg]:h-[18px] [&>svg]:w-[18px]", st.who === "Agent" ? "bg-accent-soft text-accent" : "bg-good-soft text-good")} aria-hidden="true">
                  {st.icon}
                </span>
                <Pill tone={st.who === "Agent" ? "accent" : "good"}>{st.who}</Pill>
              </div>
              <h3 className="display mt-3 text-[15px] text-ink">
                <span className="num mr-1.5 text-faint">{i + 1}</span>
                {st.title}
              </h3>
              <p className="mt-1 flex-1 text-xs leading-snug text-muted">{st.text}</p>
              <p className="mt-3 border-t border-line pt-2.5 text-xs text-faint">
                On this page: <span className="text-ink">{st.here}</span>
              </p>
            </li>
          ))}
        </ol>
      </details>
    </Card>
  );
}

/** Three things: what waits for a person, what the agent is doing now, and the latest results. */
export function Overview() {
  const s = useApp();
  if (!s) return <PageSkeleton />;

  const stats = new Map(s.runs.map((r) => [r.id, runStats(s, r, getSet(r.setId))]));

  const todos: { key: string; title: string; text: string; href: string; action: string }[] = [];
  for (const r of s.runs) {
    const t = stats.get(r.id)!;
    // A list of real businesses has nothing to approve: the demo does not call them.
    if (r.status === "draft" && !r.live) {
      const found = s.vendors.filter((v) => v.runId === r.id);
      todos.push({ key: r.id, title: "Approve the list", text: `${r.name}: ${plural(found.length, "vendor")} found, ${found.filter((v) => v.selected).length} ticked. Nobody is called before you approve.`, href: `/runs/${r.id}`, action: "Approve" });
    } else if (r.status === "completed" && t.needsCheck > 0) {
      todos.push({ key: r.id, title: "Check the answers", text: `${r.name}: ${plural(t.needsCheck, "row")} to check, ${t.qualified} can do the job.`, href: `/runs/${r.id}`, action: "Open the table" });
    }
  }
  const handoffs = s.callbacks.filter((c) => c.status === "open" && c.kind === "handoff");
  if (handoffs.length) todos.push({ key: "handoffs", title: "Call back in person", text: `${plural(handoffs.length, "vendor")} asked for a person, not the assistant.`, href: "/callbacks", action: "Open callbacks" });

  const calling = s.runs.find((r) => r.status === "running" || r.status === "paused");
  const c = calling ? stats.get(calling.id)! : null;
  const live = s.calls.filter(isLive);
  const next = nextEventAt(s);

  const latest = s.runs.find((r) => r.status === "completed");
  const l = latest ? stats.get(latest.id)! : null;

  return (
    <>
      <header className="rise mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 max-w-2xl">
          <h1 className="display text-[28px] leading-tight text-ink">Find vendors, call them, review the answers</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted">The agent searches a US location, phones the vendors with your questions and fills one table for a person to review.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-line-strong bg-surface px-4 text-sm text-ink transition-colors hover:border-accent/60 hover:text-accent">
            <BookOpen size={15} aria-hidden="true" /> How to use this demo
          </Link>
          <Link href="/runs/new" className={primaryButton}>
            <Plus size={16} aria-hidden="true" /> New run
          </Link>
        </div>
      </header>

      <HowItWorks />

      <div className={cx("grid grid-cols-1 gap-4", calling && "lg:grid-cols-5")}>
        <div className={cx("space-y-4", calling && "lg:col-span-3")}>
          <Card className="rise">
            <CardHeader title="Needs you" icon={<ListTodo />} eyebrow={todos.length ? plural(todos.length, "item") : undefined} />
            {todos.length ? (
              <ul>
                {todos.map((t) => (
                  <li key={t.key} className="border-t border-line">
                    <Link href={t.href} className="flex items-center gap-4 px-5 py-3.5 transition-colors hover:bg-surface-2/60">
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink">{t.title}</span>
                        <span className="mt-0.5 block text-[13px] leading-snug text-muted">{t.text}</span>
                      </span>
                      <span className={secondaryButton + " shrink-0 whitespace-nowrap"}>
                        {t.action} <ArrowRight size={13} aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>{s.runs.length ? "Nothing needs you right now." : "No runs yet. Start one with a city and the questions to ask."}</Empty>
            )}
          </Card>

          {latest && l && (
            <Card className="rise">
              <CardHeader
                title="Latest results"
                icon={<ListChecks />}
                eyebrow={`${latest.name}: ${l.qualified} of ${l.results} can do the job`}
                right={
                  <Link href={`/runs/${latest.id}`} className={secondaryButton}>
                    Open the table <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                }
              />
              {l.board.rows.length ? (
                <ul className="border-t border-line">
                  {l.board.rows.slice(0, 4).map(({ vendor: v, quote: q, rank, a: fit }) => (
                    <li key={v.id} className="border-b border-line last:border-b-0">
                      <Link href={`/vendors/${v.id}`} className="flex min-h-12 items-center gap-3 px-5 py-2 text-[13px] transition-colors hover:bg-surface-2/60">
                        <span className="num w-4 shrink-0 text-center text-xs text-faint">{rank ?? ""}</span>
                        <span className="min-w-0 flex-1 truncate text-ink">{v.name}</span>
                        <span className="num w-20 shrink-0 text-right text-muted">{q ? money(q.total) : "No price"}</span>
                        {v.review === "approved" ? <Pill tone="good">Approved</Pill> : <VerdictPill verdict={fit.verdict} />}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>No vendor gave answers on this run.</Empty>
              )}
            </Card>
          )}
        </div>

        {calling && c && (
          <div className="space-y-4 lg:col-span-2">
            <section className="hero-card rise p-6">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
                  {calling.status === "running" && <span className="live-dot !bg-white" aria-hidden="true" />}
                  {calling.status === "running" ? "Calling now" : "Paused"}
                </span>
                <span className="num text-xs text-[var(--on-hero-muted)]">
                  {calling.location.city}, {calling.location.state} · {calling.radiusMi} mi
                </span>
              </div>
              <h2 className="display mt-4 text-[22px] leading-tight">{calling.name}</h2>
              <p className="mt-1.5 text-[13px] leading-snug text-[var(--on-hero-muted)]">Asking about {calling.job}.</p>
              <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="Vendors done" aria-valuemin={0} aria-valuemax={c.approved} aria-valuenow={c.done}>
                <div className="h-full rounded-full bg-white" style={{ width: `${c.approved ? (c.done / c.approved) * 100 : 0}%` }} />
              </div>
              <p className="num mt-2.5 text-[13px] leading-snug">
                {calling.status === "paused"
                  ? `Paused at ${c.done} of ${c.approved} vendors. No new call starts until you resume.`
                  : `${c.done} of ${c.approved} vendors done, ${c.live} on the line, ${c.qualified} can do the job.`}
                {calling.status === "running" && live.length === 0 && next != null && ` Next call at ${formatWhen(next, s.clock, calling.location.tz)} ${tzAbbr(calling.location.tz, s.clock)}.`}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href={`/runs/${calling.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-medium text-[#2b1f86] transition-[filter] hover:brightness-95">
                  {calling.status === "running" ? "Watch the calls" : "Open the run"} <ArrowRight size={15} aria-hidden="true" />
                </Link>
                {calling.status === "running" && live.length === 0 && next != null && (
                  <button type="button" onClick={() => actions.skip()} className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-white/30 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10">
                    <FastForward size={15} aria-hidden="true" /> Skip to the next call
                  </button>
                )}
              </div>
            </section>
            {live.map((call) => (
              <LineCard key={call.id} s={s} call={call} vendor={s.vendors.find((v) => v.id === call.vendorId)!} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
