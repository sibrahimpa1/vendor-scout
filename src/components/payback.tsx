"use client";

import { useState } from "react";
import { money } from "@/lib/fmt";
import { paybackMonths, type Saving } from "@/lib/plan";

/** "about 2.9 months", "about 14 months", "under a month". */
function monthsText(m: number): string {
  if (m < 1) return "under a month";
  const shown = m < 10 ? Math.round(m * 10) / 10 : Math.round(m);
  return `about ${shown} ${shown === 1 ? "month" : "months"}`;
}

/** Turns the hours given back into money at the reader's own figure, and says when the build is covered. */
export function Payback({ month, start }: { month: Saving; start: number }) {
  const [text, setText] = useState(String(start));
  const value = Number(text);
  const ok = text.trim() !== "" && Number.isFinite(value) && value > 0 && value <= 500;
  const months = ok ? paybackMonths(month, value) : null;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line px-5 py-4">
      <label htmlFor="hour-value" className="text-[13px] text-ink">
        An hour of that person&rsquo;s time costs
      </label>
      <span className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-faint" aria-hidden="true">
          $
        </span>
        <input id="hour-value" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} maxLength={6} className="field num !w-24 !pl-6" aria-invalid={!ok} aria-describedby="payback" />
      </span>
      <p id="payback" role="status" className="min-w-0 flex-1 basis-72 text-[13px] leading-snug text-muted">
        {!ok ? (
          "Enter an amount from 1 to 500."
        ) : months == null ? (
          `At that figure a regular month costs more in services than the ${Math.round(month.hoursBack)} hours it gives back.`
        ) : (
          <>
            A regular month gives back <span className="num font-medium text-ink">{money(month.hoursBack * value - month.services)}</span> after services, so the build is covered in <span className="num font-medium text-ink">{monthsText(months)}</span>.
          </>
        )}
      </p>
    </div>
  );
}
