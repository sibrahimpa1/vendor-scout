"use client";

// Pieces shared by the pages: status badges, a call's transcript, and the card for a live line.

import { Bot, PhoneIncoming, PhoneOutgoing, Store } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { clockLen } from "@/lib/fmt";
import type { AppState, Call, CallOutcome, Turn, Vendor, VendorStatus } from "@/lib/types";
import { OUTCOME, STATUS, callSeconds } from "@/lib/view";
import { Pill, cx } from "./ui";

export function StatusBadge({ status }: { status: VendorStatus }) {
  const m = STATUS[status];
  const cls = { neutral: "bg-surface-3 text-muted", good: "bg-good-soft text-good", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad", accent: "bg-accent-soft text-accent" }[m.tone];
  return (
    <span className={cx("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium", cls)}>
      {m.live && <span className="live-dot !h-1.5 !w-1.5" aria-hidden="true" />}
      {m.label}
    </span>
  );
}

export function OutcomeBadge({ outcome, live }: { outcome: CallOutcome; live?: boolean }) {
  if (live)
    return (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
        <span className="live-dot !h-1.5 !w-1.5" aria-hidden="true" />
        On the line
      </span>
    );
  const m = OUTCOME[outcome];
  return <Pill tone={m.tone}>{m.label}</Pill>;
}

/** Filled dots for the attempts used, hollow for those left. */
export function Attempts({ used, max }: { used: number; max: number }) {
  return (
    <span className="inline-flex items-center gap-1" role="img" aria-label={`${used} of ${max} attempts used`} title={`${used} of ${max} attempts used`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={cx("h-1.5 w-1.5 rounded-full", i < used ? "bg-accent" : "border border-line-strong")} />
      ))}
    </span>
  );
}

/** Marks a value the agent was not sure about. */
export function CheckMark({ confidence }: { confidence: number }) {
  if (confidence >= 0.7) return null;
  return (
    <span className="ml-1.5 inline-flex items-center rounded-full bg-warn-soft px-1.5 py-px align-middle text-[10px] font-medium uppercase tracking-wide text-warn" title="The vendor was not definite. Check this value.">
      check
    </span>
  );
}

function TurnRow({ turn, index, highlight, fresh }: { turn: Turn; index: number; highlight?: boolean; fresh?: boolean }) {
  if (turn.who === "system")
    return (
      <li id={`turn-${index}`} className={cx("flex justify-center", fresh && "turn-in")}>
        <span className="rounded-full border border-line bg-surface-2 px-3 py-1 text-center text-[11px] leading-snug text-faint">{turn.text}</span>
      </li>
    );
  const isAgent = turn.who === "agent";
  return (
    <li id={`turn-${index}`} className={cx("flex gap-2.5", isAgent ? "" : "flex-row-reverse", fresh && "turn-in")}>
      <span
        className={cx("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full", isAgent ? "bg-accent-solid text-white" : "border border-line-strong bg-surface-3 text-muted")}
        aria-hidden="true"
      >
        {isAgent ? <Bot size={14} /> : <Store size={13} />}
      </span>
      <div className={cx("max-w-[82%] min-w-0 [overflow-wrap:anywhere]", isAgent ? "" : "text-right")}>
        <div className="text-[11px] text-faint">{isAgent ? "Agent" : "Vendor"}</div>
        <p
          className={cx(
            "mt-0.5 inline-block rounded-2xl px-3.5 py-2 text-left text-[13px] leading-relaxed",
            isAgent ? "rounded-tl-md bg-accent-soft text-ink" : "rounded-tr-md border border-line bg-surface-2 text-ink",
            highlight && "ring-2 ring-accent",
          )}
        >
          {turn.text}
        </p>
        {turn.facts && turn.facts.length > 0 && (
          <div className={cx("mt-1 flex flex-wrap gap-1", isAgent ? "" : "justify-end")}>
            {turn.facts.map((f) => (
              <span key={f.field} className="inline-flex items-center rounded-full bg-good-soft px-2 py-0.5 text-[11px] text-good" title="Captured into the review table">
                Captured: {f.display}
                <CheckMark confidence={f.confidence} />
              </span>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}

/** The turns of a call so far. `tail` shows only the latest few, for a live card. */
export function Transcript({ call, tail, highlight, follow = false }: { call: Call; tail?: number; highlight?: number | null; follow?: boolean }) {
  const end = useRef<HTMLLIElement>(null);
  const shown = call.turns.slice(0, call.shown);
  const from = tail ? Math.max(0, shown.length - tail) : 0;
  const live = call.endedAt == null;
  useEffect(() => {
    if (follow && live) end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [follow, live, call.shown]);
  return (
    <ol className="space-y-3" aria-live={live ? "polite" : undefined}>
      {shown.slice(from).map((t, i) => (
        <TurnRow key={from + i} turn={t} index={from + i} highlight={highlight === from + i} fresh={live && from + i === shown.length - 1} />
      ))}
      {live && (
        <li ref={end} className="flex items-center justify-center gap-2 py-1 text-[11px] text-faint">
          {call.shown === 0 ? (
            "Ringing…"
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
  );
}

/** One phone line with a call on it: who, how long, and the last things said. */
export function LineCard({ s, call, vendor }: { s: AppState; call: Call; vendor: Vendor }) {
  const Icon = call.direction === "inbound" ? PhoneIncoming : PhoneOutgoing;
  return (
    <Link href={`/calls/${call.id}`} className="card block p-4 transition-colors hover:border-line-strong">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className={cx("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", call.direction === "inbound" ? "bg-good-soft text-good" : "bg-accent-soft text-accent")}>
            <Icon size={15} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-ink">{vendor.name}</div>
            <div className="num text-[11px] text-faint">
              {call.direction === "inbound" ? "Calling back" : `Attempt ${call.attempt}`} · {vendor.phone}
            </div>
          </div>
        </div>
        <span className="num flex shrink-0 items-center gap-1.5 text-xs text-muted">
          <span className="live-dot" aria-hidden="true" />
          {call.shown === 0 ? "Ringing" : clockLen(callSeconds(call, s.clock))}
        </span>
      </div>
      <div className="mt-3 h-[168px] overflow-hidden [mask-image:linear-gradient(to_bottom,transparent,black_28%)]">
        <div className="flex h-full flex-col justify-end">
          <Transcript call={call} tail={3} />
        </div>
      </div>
    </Link>
  );
}

/** "Mon, Dec 21" style header value pair used in side panels. */
export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-[13px]">
      <dt className="shrink-0 text-faint">{label}</dt>
      <dd className="min-w-0 text-right text-ink [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}
