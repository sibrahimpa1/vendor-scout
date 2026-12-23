"use client";

import { ArrowLeft, ArrowRight, CalendarClock, Check, ChevronDown, ListChecks, MapPin, Pause, PhoneCall, PhoneForwarded, PhoneIncoming, PhoneOutgoing, Play, Radar, ShieldCheck, Star, Target, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Attempts, LineCard, OutcomeBadge, StatusBadge } from "@/components/bits";
import { PageSkeleton } from "@/components/shell";
import { Card, CardHeader, Empty, Pill, Segmented, Td, Th, cx, primaryButton, secondaryButton } from "@/components/ui";
import { isCalled, isLive, isTerminal, onDnc } from "@/lib/engine";
import { clockLen, cost, money, plural } from "@/lib/fmt";
import { locationLabel, tzAbbr } from "@/lib/geo";
import { getSet } from "@/lib/question-sets";
import { formatDay, formatTime, formatWhen, hourLabel, inWindow } from "@/lib/rules";
import { dayText } from "@/lib/scout";
import { actions, useApp } from "@/lib/store";
import type { AppState, QuestionSet, Run, Vendor } from "@/lib/types";
import { COST_PER_MIN, STATUS, callSeconds, runStats, type RunStats } from "@/lib/view";
import { ResultsTable } from "./results";
import { RunStatusPill } from "./runs";
import { RunSummary } from "./summary";

const TONE_FILL = { good: "var(--good)", warn: "var(--warn)", bad: "var(--bad)", neutral: "var(--faint)", accent: "var(--accent)" } as const;

/** Vendors by direction and distance around the search centre. Not a street map: a radar. */
function VendorRadar({ run, vendors }: { run: Run; vendors: Vendor[] }) {
  const R = 118;
  const C = 140;
  return (
    <div className="px-5 pb-5">
      <svg viewBox="0 0 280 280" className="mx-auto w-full max-w-[300px]" role="img" aria-label={`${vendors.length} vendors within ${run.radiusMi} miles of ${run.location.city}`}>
        {[1, 2 / 3, 1 / 3].map((k) => (
          <circle key={k} cx={C} cy={C} r={R * k} fill="none" stroke="var(--line-strong)" strokeWidth="1" strokeDasharray={k === 1 ? undefined : "3 4"} />
        ))}
        <line x1={C} y1={C - R} x2={C} y2={C + R} stroke="var(--line)" />
        <line x1={C - R} y1={C} x2={C + R} y2={C} stroke="var(--line)" />
        <text x={C} y={C - R - 6} textAnchor="middle" fontSize="10" fill="var(--faint)">
          N
        </text>
        <text x={C + 4} y={C - R * (2 / 3) - 4} fontSize="9" fill="var(--faint)">
          {Math.round((run.radiusMi * 2) / 3)} mi
        </text>
        <text x={C + 4} y={C - R - 4 + 14} fontSize="9" fill="var(--faint)">
          {run.radiusMi} mi
        </text>
        {vendors.map((v) => {
          const rad = ((v.bearing - 90) * Math.PI) / 180;
          const d = (Math.min(v.distanceMi, run.radiusMi) / run.radiusMi) * R;
          const m = STATUS[v.status];
          return (
            <g key={v.id}>
              <title>{`${v.name}: ${m.label}, ${v.distanceMi} mi`}</title>
              {m.live && <circle cx={C + Math.cos(rad) * d} cy={C + Math.sin(rad) * d} r="9" fill="var(--accent-soft)" />}
              <circle cx={C + Math.cos(rad) * d} cy={C + Math.sin(rad) * d} r="5" fill={v.status === "skipped" ? "none" : TONE_FILL[m.tone]} stroke={v.status === "skipped" ? "var(--faint)" : "var(--surface)"} strokeWidth="1.5" />
            </g>
          );
        })}
        <circle cx={C} cy={C} r="4" fill="var(--ink)" />
      </svg>
      <ul className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-muted">
        {(
          [
            ["good", "Answered"],
            ["accent", "On the line or booked"],
            ["warn", "Waiting or partial"],
            ["bad", "No result"],
            ["neutral", "In queue"],
          ] as const
        ).map(([tone, label]) => (
          <li key={tone} className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: TONE_FILL[tone] }} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The rules the agent follows on this run, in plain words. */
function RulesCard({ s, run }: { s: AppState; run: Run }) {
  const st = s.settings;
  const open = inWindow(s.clock, run.location.tz, st);
  const rows: [string, string][] = [
    ["Calling hours", `${hourLabel(st.windowStart)} to ${hourLabel(st.windowEnd)} ${tzAbbr(run.location.tz, s.clock)}${st.weekdaysOnly ? ", Mon to Fri" : ""}`],
    ["Shop hours", "Each shop is called only while its listing says it is open"],
    ["Order", "Best match to the search first"],
    ["Lines", `${st.lines} calls at the same time`],
    ["Attempts", st.maxAttempts > 1 ? `Up to ${st.maxAttempts} per vendor. The wait starts at ${st.retryGapMin} min and doubles` : "One per vendor"],
    ["Introduces itself", st.discloseAi ? `As ${st.agentName}, an AI assistant for ${st.company.replace(/\.$/, "")}` : `As ${st.agentName} from ${st.company.replace(/\.$/, "")}`],
    ["Recording", st.recordingNotice ? "Says the call may be recorded" : "No recording notice"],
    ["Voicemail", st.leaveVoicemail ? `One message per vendor, with ${st.callbackNumber} and a reference` : "Hangs up without a message"],
    ["Do not call", `${plural(s.dnc.length, "number")} on the list, checked before every dial`],
  ];
  return (
    <Card>
      <CardHeader
        title="Calling rules"
        icon={<ShieldCheck />}
        right={
          <Link href="/settings" className={secondaryButton}>
            Change
          </Link>
        }
      />
      <dl className="px-5 pb-4">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-4 border-t border-line py-2.5 text-[13px] first:border-t-0">
            <dt className="shrink-0 text-faint">{k}</dt>
            <dd className="min-w-0 text-right text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <p className={cx("border-t border-line px-5 py-3 text-xs", open ? "text-good" : "text-warn")}>
        {open ? `It is ${formatTime(s.clock, run.location.tz)} in ${run.location.city}: inside calling hours.` : `It is ${formatTime(s.clock, run.location.tz)} in ${run.location.city}: outside calling hours, so the agent waits.`}
      </p>
    </Card>
  );
}

/** Step two of a run: the vendors found, for a person to approve before any call. */
function Approval({ s, run, vendors }: { s: AppState; run: Run; vendors: Vendor[] }) {
  const picked = vendors.filter((v) => v.selected && !onDnc(s, v.phone));
  const estMin = picked.length * 2.4;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Card className="rise lg:col-span-2">
        <CardHeader
          title="Vendors found"
          icon={<Users />}
          eyebrow={`${run.live ? "Google Places, " : ""}${run.searchStats.listings} listings: ${run.searchStats.duplicates} duplicates merged, ${run.searchStats.noPhone} without a phone left out${run.searchStats.outside ? `, ${run.searchStats.outside} beyond ${run.radiusMi} mi left out` : ""}`}
        />
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[640px] text-[13px]">
            <thead>
              <tr className="border-b border-line">
                <Th>Call</Th>
                <Th>Vendor</Th>
                <Th>Match</Th>
                <Th right>Rating</Th>
                <Th right>Distance</Th>
              </tr>
            </thead>
            <tbody>
              {vendors.map((v) => {
                const blocked = onDnc(s, v.phone);
                return (
                  <tr key={v.id} className={cx("border-b border-line last:border-b-0", !v.selected && !blocked && "opacity-60")}>
                    <Td className="w-12">
                      <input
                        type="checkbox"
                        checked={v.selected && !blocked}
                        disabled={blocked}
                        onChange={(e) => actions.toggleVendor(v.id, e.target.checked)}
                        aria-label={blocked ? `${v.name} is on the do-not-call list` : `Call ${v.name}`}
                        className="h-4 w-4 cursor-pointer accent-[var(--accent-solid)] disabled:cursor-not-allowed"
                      />
                    </Td>
                    <Td>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-medium text-ink">
                        {v.name}
                        {blocked && <Pill tone="bad">Do not call</Pill>}
                        {v.known && !blocked && <Pill tone={v.known.skip ? "warn" : "accent"}>{isCalled(v.known.status) ? "Called before" : "Recommended"}</Pill>}
                      </div>
                      <div className="num mt-0.5 text-[11px] text-faint">
                        {v.phone} · {v.address} · {v.hours}
                      </div>
                      {v.known && (
                        <div className="mt-1 text-[11px] leading-snug text-muted">
                          {formatDay(v.known.at, v.tz)}, {v.known.runName}: {v.known.line.charAt(0).toLowerCase() + v.known.line.slice(1)}.{v.known.skip ? " Left unticked." : ""}
                        </div>
                      )}
                    </Td>
                    <Td>
                      <div className="flex items-center gap-2">
                        <span className="num w-7 text-ink">{v.match}</span>
                        <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-3">
                          <span className="block h-full rounded-full bg-accent" style={{ width: `${v.match}%` }} />
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-faint">{v.matchNote}</div>
                    </Td>
                    <Td right>
                      <span className="num inline-flex items-center gap-1 text-muted">
                        <Star size={11} className="text-warn" aria-hidden="true" />
                        {v.reviews ? v.rating.toFixed(1) : "None"}
                        {v.reviews > 0 && <span className="text-faint">({v.reviews})</span>}
                      </span>
                    </Td>
                    <Td right>
                      <span className="num text-muted">{v.distanceMi} mi</span>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <div className="space-y-4">
        <section className="hero-card rise p-5">
          <div className="text-xs text-[var(--on-hero-muted)]">{run.live ? "Real businesses" : "Ready to call"}</div>
          <div className="display mt-1 text-[34px] leading-none">{plural(picked.length, "vendor")}</div>
          <p className="mt-2 text-[13px] leading-snug text-[var(--on-hero-muted)]">
            About {Math.round(estMin)} minutes on the line, about {cost(estMin * COST_PER_MIN)} at {Math.round(COST_PER_MIN * 100)} cents a minute.
            {run.target > 0 ? ` Less if ${run.target} can do the job early: the calls stop there.` : ""}
          </p>
          {run.live && <p className="mt-2 text-[13px] leading-snug text-[var(--on-hero-muted)]">This demo does not dial real numbers, so the run stops here. In the pilot this button starts the calls.</p>}
          <button type="button" onClick={() => actions.launch(run.id)} disabled={!picked.length || run.live} className="mt-4 inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-4 text-sm font-medium text-[#2b1f86] transition-[filter] hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60">
            <PhoneCall size={16} aria-hidden="true" /> Start calling
          </button>
        </section>
        <RulesCard s={s} run={run} />
      </div>
    </div>
  );
}

function VendorRow({ s, v }: { s: AppState; v: Vendor }) {
  const next = v.nextActionAt != null && !isTerminal(v.status) ? formatWhen(v.nextActionAt, s.clock, v.tz) : null;
  // Left out or held: a person can still send the agent to it.
  const canAdd = (v.status === "skipped" || v.status === "held") && !onDnc(s, v.phone);
  const line = v.referredBy.length && canAdd ? `Recommended by ${v.referredBy.join(" and ")}.` : v.lastOutcome || (next ? `Next action at ${next}` : "");
  return (
    <li className="flex items-center border-t border-line first:border-t-0">
      <Link href={`/vendors/${v.id}`} className="flex min-w-0 flex-1 items-center gap-3 px-5 py-2.5 transition-colors hover:bg-surface-2/60">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="truncate text-[13px] text-ink">{v.name}</span>
            <span className="num text-[11px] text-faint">{v.distanceMi} mi</span>
          </div>
          {line && <div className={cx("mt-0.5 truncate text-xs", v.referredBy.length && canAdd ? "text-accent" : "text-muted")}>{line}</div>}
        </div>
        <Attempts used={v.attempts} max={s.settings.maxAttempts} />
        <StatusBadge status={v.status} />
      </Link>
      {canAdd && (
        <button type="button" onClick={() => actions.addToCalls(v.id)} aria-label={`Call ${v.name}`} className={secondaryButton + " mr-4 shrink-0 whitespace-nowrap"}>
          <PhoneForwarded size={13} aria-hidden="true" /> Call it
        </button>
      )}
    </li>
  );
}

function Pipeline({ s, run, vendors }: { s: AppState; run: Run; vendors: Vendor[] }) {
  const live = s.calls.filter((c) => c.runId === run.id && isLive(c));
  const groups: [string, Vendor[]][] = [
    ["On the line", vendors.filter((v) => STATUS[v.status].live)],
    ["Waiting", vendors.filter((v) => ["voicemail_left", "callback_scheduled", "retry_scheduled", "waiting_window"].includes(v.status))],
    ["In queue", vendors.filter((v) => v.status === "queued")],
    ["Done", vendors.filter((v) => isTerminal(v.status) && v.status !== "skipped" && v.status !== "found" && v.status !== "held")],
    [`Not called: the target of ${run.target} that can do the job was reached`, vendors.filter((v) => v.status === "held")],
    ["Left out before calling", vendors.filter((v) => v.status === "skipped")],
  ];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
      <div className="space-y-4 lg:col-span-3">
        <Card className="rise">
          <CardHeader title="Vendors" icon={<Users />} eyebrow="By where each one stands" />
          {groups
            .filter(([, list]) => list.length)
            .map(([title, list]) => (
              <div key={title} className="border-t border-line">
                <div className="eyebrow flex items-center justify-between bg-surface-2/40 px-5 py-2">
                  <span>{title}</span>
                  <span className="num">{list.length}</span>
                </div>
                <ul>
                  {list.map((v) => (
                    <VendorRow key={v.id} s={s} v={v} />
                  ))}
                </ul>
              </div>
            ))}
        </Card>
      </div>
      <div className="space-y-4 lg:col-span-2">
        {live.map((c) => (
          <LineCard key={c.id} s={s} call={c} vendor={vendors.find((v) => v.id === c.vendorId)!} />
        ))}
        {live.length === 0 && (
          <div className="card rise px-5 py-5 text-sm text-muted">
            {run.status === "completed" ? "Every vendor is done." : run.status === "paused" ? "Paused. No new call starts until you resume." : "No call on the line. The agent is waiting for a retry, a callback or calling hours."}
          </div>
        )}
        <Card className="rise">
          <CardHeader title="Around the location" icon={<Radar />} eyebrow={locationLabel(run.location)} />
          <VendorRadar run={run} vendors={vendors} />
        </Card>
        <RulesCard s={s} run={run} />
      </div>
    </div>
  );
}

function CallLog({ s, run }: { s: AppState; run: Run }) {
  const calls = s.calls.filter((c) => c.runId === run.id).sort((a, b) => b.startedAt - a.startedAt);
  if (!calls.length) return <Card><Empty>No calls yet.</Empty></Card>;
  return (
    <Card className="rise">
      <CardHeader title="Every call" icon={<PhoneCall />} eyebrow={`${plural(calls.length, "call")}, newest first`} />
      <div className="overflow-x-auto border-t border-line">
        <table className="w-full min-w-[760px] text-[13px]">
          <thead>
            <tr className="border-b border-line">
              <Th>Started</Th>
              <Th>Vendor</Th>
              <Th>Direction</Th>
              <Th right>Length</Th>
              <Th>Result</Th>
              <Th>What happened</Th>
            </tr>
          </thead>
          <tbody>
            {calls.map((c) => {
              const v = s.vendors.find((x) => x.id === c.vendorId)!;
              const Icon = c.direction === "inbound" ? PhoneIncoming : PhoneOutgoing;
              return (
                <tr key={c.id} className="border-b border-line last:border-b-0">
                  <Td>
                    <span className="num text-muted">{formatTime(c.startedAt, v.tz)}</span>
                  </Td>
                  <Td>
                    <Link href={`/calls/${c.id}`} className="font-medium text-ink hover:text-accent">
                      {v.name}
                    </Link>
                  </Td>
                  <Td>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-muted">
                      <Icon size={13} className={c.direction === "inbound" ? "text-good" : "text-accent"} aria-hidden="true" />
                      {c.direction === "inbound" ? "They called back" : `Outgoing, attempt ${c.attempt}`}
                    </span>
                  </Td>
                  <Td right>
                    <span className="num text-muted">{clockLen(callSeconds(c, s.clock))}</span>
                  </Td>
                  <Td>
                    <OutcomeBadge outcome={c.outcome} live={isLive(c)} />
                  </Td>
                  <Td className="max-w-[360px] text-xs leading-snug text-muted">{isLive(c) ? "In progress." : c.summary}</Td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

type Tab = "summary" | "results" | "pipeline" | "calls";

const STEPS = ["Search", "Approve", "Calls", "Review"];

/** What the job needs and how the run is steered: one line that opens to the full brief. */
function Brief({ run, set, st }: { run: Run; set: QuestionSet; st: RunStats }) {
  // Open while the list waits for approval: that is when the brief decides who gets called.
  const [open, setOpen] = useState(run.status === "draft");
  const needs = set.requirements.filter((r) => r.locked || run.needs.includes(r.id)).map((r) => r.label.charAt(0).toLowerCase() + r.label.slice(1));
  const limits = [run.maxPrice != null ? `at most ${money(run.maxPrice)} per ${set.unit}` : "", run.maxDays != null ? `ready within ${dayText(run.maxDays)}` : ""].filter(Boolean);
  const job = `${run.job.charAt(0).toUpperCase() + run.job.slice(1)}.`;
  const rows: [string, string][] = [
    ["Job", job],
    ["The vendor has to", `${[...needs, ...limits].join("; ").replace(/^./, (c) => c.toUpperCase())}. A firm price and a date are always needed.`],
    ["Calls", run.target > 0 ? (run.stoppedAt != null ? `Stopped at ${plural(run.target, "vendor")} that can do the job. ${st.held ? `${st.held} not called.` : "Nobody was left to call."}` : `Stop once ${plural(run.target, "vendor")} can do the job.`) : "Everyone on the approved list is called."],
    ["Ranking", run.priority === "price" ? "Lowest total first." : run.priority === "speed" ? "Soonest first." : "Price and timing together."],
  ];
  return (
    <div className="border-t border-line">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="run-brief" className="flex w-full cursor-pointer items-center gap-2.5 px-5 py-2.5 text-left text-[13px] text-muted transition-colors hover:text-ink">
        <Target size={14} className="shrink-0 text-accent" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">
          <span className="text-faint">Looking for: </span>
          {job}
        </span>
        <span className="shrink-0 text-xs text-accent">{open ? "Hide the brief" : "Show the brief"}</span>
        <ChevronDown size={14} className={cx("shrink-0 text-accent transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open && (
        <dl id="run-brief" className="grid grid-cols-1 gap-x-8 border-t border-line px-5 pb-2 pt-1 md:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="flex gap-3 border-b border-line py-2 text-[13px] leading-snug md:[&:nth-last-child(-n+2)]:border-b-0 max-md:last:border-b-0">
              <dt className="w-28 shrink-0 text-faint">{k}</dt>
              <dd className="min-w-0 text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** Where this run is in its four steps, what is happening, and the one thing to do next. */
function RunSteps({ run, st, tab, onReview }: { run: Run; st: RunStats; tab: Tab; onReview: () => void }) {
  const reviewed = run.status === "completed" && st.results > 0 && st.needsCheck === 0 && st.approvedRows >= st.results;
  const at = run.status === "draft" ? 1 : run.status === "completed" ? (reviewed ? 4 : 3) : 2;
  const line =
    run.status === "draft"
      ? run.live
        ? "Real listings from Google Places. This demo does not dial real numbers, so the run stops at this list."
        : "Tick who to call, then start. Nobody is called before that."
      : run.status === "paused"
        ? "Paused. Calls on the line finish, and no new call starts."
        : run.status === "running"
          ? `${st.live} on the line, ${st.waiting} waiting, ${st.done} of ${st.approved} done. ${st.qualified} can do the job so far${run.target > 0 && run.stoppedAt == null ? `, and the calls stop at ${run.target}` : ""}.`
          : reviewed
            ? "Every row is approved. Export the table when you need it."
            : st.needsCheck
              ? `Calls are finished: ${st.qualified} can do the job. ${plural(st.needsCheck, "row")} to check, ${st.approvedRows} of ${st.results} approved.`
              : `Calls are finished: ${st.qualified} can do the job. ${st.approvedRows} of ${st.results} rows approved.`;
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3.5">
      <ol className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:gap-x-0" aria-label="Steps of this run">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === at ? "step" : undefined} className="flex items-center gap-1.5">
            <span className={cx("num flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold", i < at ? "bg-good-soft text-good" : i === at ? "bg-accent-solid text-white" : "bg-surface-3 text-muted")}>
              {i < at ? <Check size={12} aria-hidden="true" /> : i + 1}
            </span>
            <span className={i === at ? "font-medium text-ink" : i < at ? "text-muted" : "text-faint"}>
              {label}
              {i < at && <span className="sr-only"> (done)</span>}
            </span>
            {i < STEPS.length - 1 && <span className="mx-1.5 hidden h-px w-6 bg-line-strong sm:block" aria-hidden="true" />}
          </li>
        ))}
      </ol>
      <p className="min-w-0 flex-1 basis-64 text-[13px] leading-snug text-muted">{line}</p>
      {run.status !== "draft" && st.results > 0 && tab !== "results" && (
        <button type="button" onClick={onReview} className={run.status === "completed" && !reviewed ? primaryButton : secondaryButton}>
          {run.status === "completed" ? "Review the table" : "Open the table so far"} <ArrowRight size={14} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function RunView({ id }: { id: string }) {
  const s = useApp();
  const [picked, setPicked] = useState<Tab | null>(null);
  if (!s) return <PageSkeleton />;
  const run = s.runs.find((r) => r.id === id);
  if (!run)
    return (
      <Card>
        <Empty>
          This run is not in the demo any more. <Link href="/runs" className="text-accent hover:underline">Back to runs</Link>
        </Empty>
      </Card>
    );
  const set = getSet(run.setId);
  const vendors = s.vendors.filter((v) => v.runId === run.id);
  const st = runStats(s, run, set);
  const tab: Tab = picked ?? (run.status === "completed" ? "summary" : "pipeline");

  return (
    <>
      <Link href="/runs" className="rise mb-4 inline-flex min-h-8 items-center gap-1.5 text-xs text-muted hover:text-accent">
        <ArrowLeft size={13} aria-hidden="true" /> All runs
      </Link>
      <header className="rise mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="display text-[28px] leading-tight text-ink">{run.name}</h1>
            <RunStatusPill status={run.status} live={run.live} />
          </div>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={14} aria-hidden="true" />
              {locationLabel(run.location)}, within {run.radiusMi} mi
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ListChecks size={14} aria-hidden="true" />
              {set.name}
            </span>
            {run.startedAt && (
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock size={14} aria-hidden="true" />
                Started {formatWhen(run.startedAt, s.clock, run.location.tz)}
                {run.completedAt ? `, finished ${formatWhen(run.completedAt, s.clock, run.location.tz)}` : ""}
              </span>
            )}
          </p>
        </div>
        {(run.status === "running" || run.status === "paused") && (
          <button type="button" onClick={() => actions.pauseRun(run.id, run.status === "running")} className={run.status === "paused" ? primaryButton : secondaryButton + " !min-h-10 !px-4 !text-sm"}>
            {run.status === "running" ? <Pause size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
            {run.status === "running" ? "Pause run" : "Resume run"}
          </button>
        )}
      </header>

      <div className="card rise mb-5">
        <RunSteps run={run} st={st} tab={tab} onReview={() => setPicked("results")} />
        <Brief key={run.status === "draft" ? "draft" : "started"} run={run} set={set} st={st} />
      </div>

      {run.status === "draft" ? (
        <Approval s={s} run={run} vendors={vendors} />
      ) : (
        <>
          <div className="rise mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <Segmented
              label="Run sections"
              value={tab}
              onChange={setPicked}
              options={[
                { value: "summary", label: "Summary" },
                { value: "pipeline", label: "Progress", count: st.waiting + st.live },
                { value: "results", label: "Review table", count: st.results },
                { value: "calls", label: "Call log", count: st.calls },
              ]}
            />
            <p className="num text-xs text-muted" title="Minutes on the line and the estimated cost. The demo makes no real calls.">
              {st.approved} on the list, {st.reached} reached, {plural(st.calls, "call")}, {Math.round(st.minutes)} min, about {cost(st.cost)}
            </p>
          </div>
          {tab === "summary" && <RunSummary s={s} run={run} set={set} st={st} />}
          {tab === "pipeline" && <Pipeline s={s} run={run} vendors={vendors} />}
          {tab === "results" && <ResultsTable s={s} run={run} set={set} />}
          {tab === "calls" && <CallLog s={s} run={run} />}
        </>
      )}
    </>
  );
}
