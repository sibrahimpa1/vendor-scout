"use client";

import { Check, Copy, Mail, Printer, Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Shortlist, ToDo } from "@/components/fit";
import { Card, CardHeader, Empty, secondaryButton } from "@/components/ui";
import { summarize } from "@/lib/summary";
import type { AppState, QuestionSet, Run, Vendor } from "@/lib/types";
import type { RunStats } from "@/lib/view";

function Group({ title, rows, empty }: { title: string; rows: { vendor: Vendor; why: string; tag?: string }[]; empty: string }) {
  return (
    <div className="min-w-0 border-t border-line px-5 py-4 md:border-l md:border-t-0 md:first:border-l-0">
      <h3 className="text-[13px] font-medium text-ink">
        {title} <span className="num font-normal text-faint">{rows.length}</span>
      </h3>
      {rows.length ? (
        <ul className="mt-2 space-y-2">
          {rows.map((r) => (
            <li key={r.vendor.id} className="text-[13px] leading-snug">
              <Link href={`/vendors/${r.vendor.id}`} className="text-ink hover:text-accent">
                {r.vendor.name}
              </Link>
              <span className="block text-xs text-muted">
                {r.tag ? `${r.tag}: ` : ""}
                {r.why}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-faint">{empty}</p>
      )}
    </div>
  );
}

/** The run for someone who will not read the table: the answer, the best three, and what is left. */
export function RunSummary({ s, run, set, st }: { s: AppState; run: Run; set: QuestionSet; st: RunStats }) {
  const [copied, setCopied] = useState(false);
  const sum = summarize(s, run, set, st);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${sum.email.subject}\n\n${sum.email.body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="card rise px-5 py-5 sm:px-6">
        <h2 className="display text-[22px] leading-snug text-ink">{sum.headline}</h2>
        <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-muted">
          {sum.facts}
        </p>
      </section>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <Shortlist run={run} b={st.board} unit={set.unit} />
        </div>
        <div className="xl:col-span-2">
          <ToDo run={run} steps={sum.steps} />
        </div>
      </div>

      <Card className="rise">
        <CardHeader title="Everyone else" icon={<Users />} eyebrow="Vendors called that are not on the shortlist" />
        {sum.open.length + sum.out.length + sum.unreached.length ? (
          <div className="grid grid-cols-1 border-t border-line md:grid-cols-3 [&>*:first-child]:border-t-0">
            <Group title="Still to settle" rows={sum.open} empty="Nobody. Every answer is in." />
            <Group title="Ruled out" rows={sum.out.flatMap((g) => g.rows.map((r) => ({ ...r, tag: g.short })))} empty="Nobody." />
            <Group title="No conversation" rows={sum.unreached} empty="Everyone called was reached." />
          </div>
        ) : (
          <Empty>Nobody else has been called yet.</Empty>
        )}
      </Card>

      <Card className="rise print:hidden">
        <CardHeader
          title="As an email"
          icon={<Mail />}
          eyebrow="The same summary as plain text"
          right={
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => window.print()} className={secondaryButton}>
                <Printer size={13} aria-hidden="true" /> Print
              </button>
              <button type="button" onClick={copy} className={secondaryButton}>
                {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />} {copied ? "Copied" : "Copy the text"}
              </button>
            </div>
          }
        />
        <div className="border-t border-line px-5 py-4">
          <p className="text-[13px] font-medium text-ink">{sum.email.subject}</p>
          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap font-sans text-[13px] leading-relaxed text-muted" tabIndex={0} aria-label="Email text">
            {sum.email.body}
          </pre>
        </div>
        <span role="status" className="sr-only">
          {copied ? "Summary copied" : ""}
        </span>
      </Card>
    </div>
  );
}
