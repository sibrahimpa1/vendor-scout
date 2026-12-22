"use client";

import { CalendarClock, Check, History, PhoneIncoming, Undo2, UserRound, Voicemail, X } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageSkeleton } from "@/components/shell";
import { Card, CardHeader, Empty, IntroStat, PageIntro, Pill, ghostButton } from "@/components/ui";
import { ago, inTime } from "@/lib/fmt";
import { formatWhen } from "@/lib/rules";
import { actions, useApp } from "@/lib/store";
import type { AppState, Callback } from "@/lib/types";

function Item({ s, cb, children, actionsRight }: { s: AppState; cb: Callback; children: ReactNode; actionsRight?: ReactNode }) {
  const v = s.vendors.find((x) => x.id === cb.vendorId)!;
  const run = s.runs.find((r) => r.id === cb.runId)!;
  return (
    <li className="border-t border-line px-5 py-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/vendors/${v.id}`} className="text-sm font-medium text-ink hover:text-accent">
            {v.name}
          </Link>
          <div className="num mt-0.5 text-[11px] text-faint">
            {v.phone} · {run.name}
          </div>
        </div>
        {actionsRight}
      </div>
      <div className="mt-2 text-[13px] leading-snug text-muted">{children}</div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-faint">
        <span>Opened {ago(cb.createdAt, s.clock)}</span>
        <Link href={`/calls/${cb.fromCallId}`} className="text-accent hover:underline">
          The call it came from
        </Link>
      </div>
    </li>
  );
}

export function Callbacks() {
  const s = useApp();
  if (!s) return <PageSkeleton />;
  const open = s.callbacks.filter((c) => c.status === "open");
  const booked = open.filter((c) => c.kind === "scheduled").sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0));
  const waiting = open.filter((c) => c.kind === "awaiting_inbound");
  const people = open.filter((c) => c.kind === "handoff").sort((a, b) => (a.dueAt ?? 0) - (b.dueAt ?? 0));
  const closed = s.callbacks.filter((c) => c.status !== "open").slice(0, 12);
  const returned = s.callbacks.filter((c) => c.kind === "awaiting_inbound" && c.status === "done" && s.calls.find((x) => x.id === c.resultCallId)?.direction === "inbound").length;

  return (
    <>
      <PageIntro
        eyebrow="Callbacks"
        icon={<Undo2 />}
        title="Nobody falls through"
        intro="Most vendors do not answer the first call. The agent books the call they asked for, leaves a voicemail with a reference, picks up when they ring back, and hands a person the ones that want a person."
        steps={[
          <>
            <b className="font-medium text-ink">Booked</b>: the vendor named a time. The agent calls then and asks for the right person.
          </>,
          <>
            <b className="font-medium text-ink">Waiting for their call</b>: the voicemail carries a reference, so a call back lands on the right run.
          </>,
          <>
            <b className="font-medium text-ink">For a person</b>: your team calls these. Mark one done when it is handled.
          </>,
        ]}
        stats={
          <>
            <IntroStat label="Booked" value={booked.length} />
            <IntroStat label="Waiting" value={waiting.length} />
            <IntroStat label="For a person" value={people.length} valueTone={people.length ? "warn" : "neutral"} />
            <IntroStat label="Rang back" value={returned} help="Vendors that called back after a voicemail and were answered by the agent." />
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="rise">
          <CardHeader title="Booked" icon={<CalendarClock />} eyebrow="The agent calls" />
          {booked.length ? (
            <ul>
              {booked.map((cb) => {
                const v = s.vendors.find((x) => x.id === cb.vendorId)!;
                return (
                  <Item
                    key={cb.id}
                    s={s}
                    cb={cb}
                    actionsRight={
                      <button type="button" onClick={() => actions.closeCallback(cb.id, "cancelled")} className={ghostButton} title="Cancel this callback">
                        <X size={13} aria-hidden="true" /> Cancel
                      </button>
                    }
                  >
                    <Pill tone="accent">
                      {formatWhen(cb.dueAt!, s.clock, v.tz)}, {inTime(cb.dueAt!, s.clock)}
                    </Pill>
                    <span className="mt-1.5 block">{cb.note}</span>
                  </Item>
                );
              })}
            </ul>
          ) : (
            <Empty>No booked callbacks.</Empty>
          )}
        </Card>

        <Card className="rise">
          <CardHeader title="Waiting for their call" icon={<Voicemail />} eyebrow="Voicemail left" />
          {waiting.length ? (
            <ul>
              {waiting.map((cb) => {
                const v = s.vendors.find((x) => x.id === cb.vendorId)!;
                return (
                  <Item key={cb.id} s={s} cb={cb}>
                    <Pill>Reference {v.ref}</Pill>
                    <span className="mt-1.5 block">
                      {v.nextActionAt ? `If they do not ring back, the agent tries again at ${formatWhen(v.nextActionAt, s.clock, v.tz)}.` : "This was the last attempt. If they ring back the agent still picks up."}
                    </span>
                  </Item>
                );
              })}
            </ul>
          ) : (
            <Empty>No voicemail is waiting for a call back.</Empty>
          )}
          <p className="flex items-start gap-2 border-t border-line px-5 py-3 text-xs leading-snug text-faint">
            <PhoneIncoming size={13} className="mt-0.5 shrink-0 text-good" aria-hidden="true" />
            Calls to {s.settings.callbackNumber} are answered by the agent. It matches the caller&apos;s number and the reference to the run and continues with the questions.
          </p>
        </Card>

        <Card className="rise">
          <CardHeader title="For a person" icon={<UserRound />} eyebrow="Your team calls" />
          {people.length ? (
            <ul>
              {people.map((cb) => (
                <Item
                  key={cb.id}
                  s={s}
                  cb={cb}
                  actionsRight={
                    <button type="button" onClick={() => actions.closeCallback(cb.id, "done")} className={ghostButton}>
                      <Check size={13} aria-hidden="true" /> Done
                    </button>
                  }
                >
                  {cb.dueAt != null && (
                    <span className="mb-1.5 block">
                      <Pill tone={cb.dueAt < s.clock ? "bad" : "warn"}>
                        {cb.dueAt < s.clock ? "Was due" : "Due"} {formatWhen(cb.dueAt, s.clock, s.vendors.find((x) => x.id === cb.vendorId)!.tz)}
                      </Pill>
                    </span>
                  )}
                  {cb.note}
                </Item>
              ))}
            </ul>
          ) : (
            <Empty>Nothing is waiting for a person.</Empty>
          )}
        </Card>
      </div>

      <Card className="rise mt-4">
        <CardHeader title="Recently closed" icon={<History />} />
        {closed.length ? (
          <ul>
            {closed.map((cb) => {
              const v = s.vendors.find((x) => x.id === cb.vendorId)!;
              const result = s.calls.find((c) => c.id === cb.resultCallId);
              return (
                <li key={cb.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-5 py-3 text-[13px]">
                  <Link href={`/vendors/${v.id}`} className="min-w-0 flex-1 truncate text-ink hover:text-accent">
                    {v.name}
                  </Link>
                  <span className="text-muted">
                    {cb.kind === "scheduled" && (cb.status === "done" ? "Called back at the booked time" : "Booked callback cancelled")}
                    {cb.kind === "awaiting_inbound" && (cb.status === "missed" ? "Never rang back" : result?.direction === "inbound" ? "Rang back, the agent picked up" : "Reached on a later attempt")}
                    {cb.kind === "handoff" && "Handled by a person"}
                  </span>
                  {result ? (
                    <Link href={`/calls/${result.id}`} className="text-xs text-accent hover:underline">
                      Open the call
                    </Link>
                  ) : (
                    <span className="w-[86px]" />
                  )}
                  <Pill tone={cb.status === "done" ? "good" : cb.status === "missed" ? "bad" : "neutral"}>{cb.status === "done" ? "Closed" : cb.status === "missed" ? "Missed" : "Cancelled"}</Pill>
                </li>
              );
            })}
          </ul>
        ) : (
          <Empty>Nothing closed yet.</Empty>
        )}
      </Card>
    </>
  );
}
