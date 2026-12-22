"use client";

// How a vendor measures up to the job: the verdict, the checks behind it, the shortlist
// and the list of what is left for a person.

import { ArrowRight, Check, ListTodo, Minus, PhoneForwarded, Trophy, X } from "lucide-react";
import Link from "next/link";
import { Card, CardHeader, Empty, Pill, Segmented, cx, ghostButton, secondaryButton } from "@/components/ui";
import { money, plural } from "@/lib/fmt";
import type { Assessment, Board, Row, Step, Verdict } from "@/lib/scout";
import { actions } from "@/lib/store";
import type { Priority, Run } from "@/lib/types";

export const VERDICT: Record<Verdict, { label: string; tone: "good" | "warn" | "neutral" }> = {
  qualified: { label: "Can do the job", tone: "good" },
  open: { label: "To settle", tone: "warn" },
  out: { label: "Ruled out", tone: "neutral" },
};

export function VerdictPill({ verdict }: { verdict: Verdict }) {
  return <Pill tone={VERDICT[verdict].tone}>{VERDICT[verdict].label}</Pill>;
}

const STATE = {
  pass: { word: "Met", cls: "bg-good-soft text-good", Icon: Check },
  fail: { word: "Not met", cls: "bg-bad-soft text-bad", Icon: X },
  unknown: { word: "Not settled", cls: "bg-warn-soft text-warn", Icon: Minus },
} as const;

/** Every requirement of the job, with the answer it was judged on. */
export function Checks({ a }: { a: Assessment }) {
  return (
    <ul>
      {a.checks.map((c) => {
        const m = STATE[c.state];
        return (
          <li key={c.id} className="flex items-start gap-3 border-t border-line px-5 py-3 text-[13px] first:border-t-0">
            <span className={cx("mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full", m.cls)} aria-hidden="true">
              <m.Icon size={12} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="text-ink">{c.label}</span>
              <span className="mt-0.5 block text-xs leading-snug text-muted">
                <span className="sr-only">{m.word}. </span>
                {c.detail}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "balanced", label: "Balanced" },
  { value: "price", label: "Price" },
  { value: "speed", label: "Speed" },
];

/** The best three vendors that can do the job, and why each one is there. */
export function Shortlist({ run, b, unit }: { run: Run; b: Board; unit: string }) {
  const counts = `${b.counts.qualified} can do the job, ${b.counts.open} to settle, ${b.counts.out} ruled out`;
  return (
    <Card className="rise">
      <CardHeader title="Shortlist" icon={<Trophy />} eyebrow={counts} right={<Segmented label="Rank by" value={run.priority} onChange={(p) => actions.setPriority(run.id, p)} options={PRIORITIES} />} />
      {b.shortlist.length ? (
        <ol className="grid grid-cols-1 gap-3 px-5 pb-5 md:grid-cols-3">
          {b.shortlist.map((r) => (
            <li key={r.vendor.id} className={cx("flex flex-col rounded-xl border p-4", r.rank === 1 ? "border-accent/50 bg-accent-soft" : "border-line bg-surface-2/60")}>
              <div className="flex items-center justify-between gap-2">
                <span className="num flex h-6 min-w-6 items-center justify-center rounded-full bg-accent-solid px-1.5 text-xs font-semibold text-white">{r.rank}</span>
                <span className="num text-[11px] text-faint" title="0 to 100 against the other vendors that can do the job">
                  Score {r.score}
                </span>
              </div>
              <Link href={`/vendors/${r.vendor.id}`} className="mt-2.5 text-sm font-medium leading-snug text-ink hover:text-accent">
                {r.vendor.name}
              </Link>
              <div className="display mt-2 text-[26px] leading-none text-ink">{money(r.quote!.total)}</div>
              <div className="num mt-1 text-[11px] text-faint">
                {plural(run.qty, unit)} at {money(r.quote!.unit)}
                {r.quote!.extra ? `, plus ${money(r.quote!.extra)} delivery` : ""}
              </div>
              <ul className="mt-3 flex-1 space-y-1 border-t border-line pt-3 text-xs leading-snug text-muted">
                {r.reasons.slice(1).map((x) => (
                  <li key={x}>{x}</li>
                ))}
                <li className="text-faint">{r.reasons[0]}</li>
              </ul>
              <div className="mt-3">
                {r.vendor.review === "approved" ? (
                  <Pill tone="good">Approved</Pill>
                ) : (
                  <button type="button" onClick={() => actions.review(r.vendor.id, "approved")} className={secondaryButton}>
                    <Check size={13} aria-hidden="true" /> Approve
                  </button>
                )}
              </div>
            </li>
          ))}
          {b.shortlist.length < 3 && (
            <li className="flex flex-col justify-center rounded-xl border border-dashed border-line-strong p-4 text-xs leading-snug text-muted">
              <span className="text-[13px] font-medium text-ink">
                {b.counts.qualified === 1 ? "One vendor meets" : `${b.counts.qualified} vendors meet`} everything so far
              </span>
              <span className="mt-1.5">
                {b.counts.open
                  ? `${plural(b.counts.open, "vendor")} could join once ${b.counts.open === 1 ? "its open item is" : "their open items are"} settled.`
                  : run.stoppedAt != null
                    ? "The calls stopped at the target. Call the held vendors for more."
                    : "Nobody else is close. Widen the radius or relax a requirement in a new search."}
              </span>
            </li>
          )}
        </ol>
      ) : (
        <Empty>{b.rows.length ? `No vendor meets every requirement yet.${b.counts.open ? ` ${plural(b.counts.open, "vendor")} still ${b.counts.open === 1 ? "has" : "have"} something to settle.` : ""}` : "The shortlist fills as calls finish."}</Empty>
      )}
    </Card>
  );
}

/** What is left for a person on this run. */
export function ToDo({ run, steps }: { run: Run; steps: Step[] }) {
  return (
    <Card className="rise">
      <CardHeader title="Left for a person" icon={<ListTodo />} eyebrow={steps.length ? plural(steps.length, "item") : undefined} />
      {steps.length ? (
        <ul>
          {steps.map((st) => (
            <li key={st.key} className="flex items-start gap-3 border-t border-line px-5 py-3 text-[13px] leading-snug text-muted">
              <span className="min-w-0 flex-1">{st.text}</span>
              {st.kind === "referral" && st.vendorId ? (
                <button type="button" onClick={() => actions.addToCalls(st.vendorId!)} className={secondaryButton + " shrink-0 whitespace-nowrap"}>
                  <PhoneForwarded size={13} aria-hidden="true" /> Call it
                </button>
              ) : st.kind === "held" ? (
                <button type="button" onClick={() => actions.callHeld(run.id)} className={secondaryButton + " shrink-0 whitespace-nowrap"}>
                  <PhoneForwarded size={13} aria-hidden="true" /> Call them too
                </button>
              ) : (
                st.vendorId && (
                  <Link href={`/vendors/${st.vendorId}`} className={ghostButton + " shrink-0 whitespace-nowrap"} aria-label={`Open the vendor: ${st.text}`}>
                    Open <ArrowRight size={13} aria-hidden="true" />
                  </Link>
                )
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>{run.status === "completed" ? "Nothing. Approve the rows you accept and export the table." : "Nothing yet."}</Empty>
      )}
    </Card>
  );
}

/** One line for a table cell: the verdict, and why. */
export function FitCell({ r }: { r: Row }) {
  return (
    <>
      <VerdictPill verdict={r.a.verdict} />
      <span className="mt-1 block text-[11px] leading-snug text-faint">{r.rank != null ? `Rank ${r.rank}, score ${r.score}` : r.a.reason}</span>
    </>
  );
}
