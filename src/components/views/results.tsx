"use client";

// The review tab: the shortlist, what is left for a person, and the table with one row per
// vendor and one column per question. Every value opens the vendor's own words, and a person
// approves, corrects or flags the row.

import { Check, Download, Flag, MessageSquareQuote, PhoneForwarded, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { CheckMark, StatusBadge } from "@/components/bits";
import { FitCell } from "@/components/fit";
import { Empty, Pill, Segmented, cx, ghostButton, secondaryButton } from "@/components/ui";
import { toCsv } from "@/lib/csv";
import { money } from "@/lib/fmt";
import { board, hasResult } from "@/lib/scout";
import { actions } from "@/lib/store";
import type { Answer, AppState, FieldDef, QuestionSet, Run, Vendor } from "@/lib/types";
import { needsCheck } from "@/lib/view";

type Filter = "all" | "fit" | "check" | "approved" | "none";
type Sort = "rank" | "price" | "soon" | "match";

function Cell({ field, a, missing }: { field: FieldDef; a: Answer | undefined; missing: boolean }) {
  if (!a) return <span className={missing ? "text-warn" : "text-faint"}>{missing ? "Missing" : "—"}</span>;
  return (
    <>
      {field.type === "bool" && <span className={cx("mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle", a.value === true ? "bg-good" : "bg-bad")} aria-hidden="true" />}
      <span className={field.type === "money" ? "num font-medium text-ink" : undefined}>{a.display}</span>
      <CheckMark confidence={a.confidence} />
      {a.edited && <span className="ml-1.5 text-[10px] uppercase tracking-wide text-faint">edited</span>}
    </>
  );
}

function download(name: string, text: string) {
  // The byte order mark makes Excel read the file as UTF-8, so "·" and accents come through.
  const url = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** The words behind one value, with a field to correct it. */
function Evidence({ s, vendor, field, onClose }: { s: AppState; vendor: Vendor; field: FieldDef; onClose: () => void }) {
  const a = vendor.answers[field.id];
  const [draft, setDraft] = useState(a?.display ?? "");
  const call = a ? s.calls.find((c) => c.id === a.callId) : undefined;
  const panel = useRef<HTMLElement>(null);
  useEffect(() => panel.current?.focus(), []);
  return (
    <aside
      ref={panel}
      tabIndex={-1}
      role="dialog"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      className="turn-in fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 rounded-2xl border border-line-strong bg-surface-2 p-5 shadow-[0_20px_50px_-14px_rgb(45_35_20/0.35)] sm:inset-x-auto sm:right-6 sm:w-[400px] focus:outline-none lg:bottom-6"
      aria-label={`${field.label} for ${vendor.name}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="eyebrow">{field.label}</div>
          <div className="mt-1 truncate text-sm font-medium text-ink">{vendor.name}</div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="-m-1.5 flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-faint hover:bg-surface-2 hover:text-ink">
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      <p className="mt-3 text-xs text-faint">The agent asked: &ldquo;{field.question}&rdquo;</p>
      {a ? (
        <>
          {a.quote ? (
            <blockquote className="mt-2 flex gap-2.5 rounded-xl border border-line bg-surface p-3 text-[13px] leading-relaxed text-ink">
              <MessageSquareQuote size={15} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
              <span>&ldquo;{a.quote}&rdquo;</span>
            </blockquote>
          ) : (
            <p className="mt-2 text-[13px] text-muted">Typed in by a reviewer. The vendor did not say it on a call.</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            <Pill tone={a.confidence >= 0.7 ? "good" : "warn"}>{a.edited ? "Corrected by a person" : a.confidence >= 0.7 ? "Clear answer" : "Not definite, check it"}</Pill>
            {call && (
              <Link href={`/calls/${call.id}#turn-${a.turn}`} className="text-accent hover:underline">
                Open the call at this line
              </Link>
            )}
          </div>
        </>
      ) : (
        <p className="mt-2 rounded-xl border border-line bg-surface p-3 text-[13px] leading-relaxed text-muted">The vendor did not answer this on the call. {vendor.note}</p>
      )}
      <label htmlFor="fix" className="eyebrow mt-4 block">
        Correct this value
      </label>
      <form
        className="mt-1.5 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (draft.trim()) actions.editAnswer(vendor.id, field.id, draft.trim());
          onClose();
        }}
      >
        <input id="fix" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={a?.display ?? "Value"} maxLength={80} className="field min-w-0 flex-1" />
        <button type="submit" disabled={!draft.trim() || draft.trim() === a?.display} className={secondaryButton + " shrink-0 whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50"}>
          Save
        </button>
      </form>
    </aside>
  );
}

export function ResultsTable({ s, run, set }: { s: AppState; run: Run; set: QuestionSet }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>("rank");
  const [open, setOpen] = useState<{ vendorId: string; field: string } | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  // The table is wider than most screens. Say so, because the pinned Review column hides the cut.
  const scroller = useRef<HTMLDivElement | null>(null);
  const [wider, setWider] = useState(false);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setWider(el.scrollWidth > el.clientWidth + 8);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [filter]);
  const close = () => {
    setOpen(null);
    trigger.current?.focus();
  };

  const fieldIds = set.fields.map((f) => f.id);
  const vendors = s.vendors.filter((v) => v.runId === run.id && v.status !== "skipped" && v.status !== "found");
  const b = board(vendors, run, set);
  const without = vendors.filter((v) => !hasResult(v));
  const toCheck = b.rows.filter((r) => needsCheck(r.vendor, fieldIds, r.low));
  // The board comes ranked: vendors that can do the job first, best on top.
  const sorted = sort === "rank" ? b.rows : [...b.rows].sort((x, y) => (sort === "price" ? (x.quote?.total ?? 1e12) - (y.quote?.total ?? 1e12) : sort === "soon" ? (x.days ?? 1e9) - (y.days ?? 1e9) : y.vendor.match - x.vendor.match));
  const rows = filter === "fit" ? sorted.filter((r) => r.a.verdict === "qualified") : filter === "check" ? sorted.filter((r) => toCheck.includes(r)) : filter === "approved" ? sorted.filter((r) => r.vendor.review === "approved") : filter === "none" ? [] : sorted;
  const rest = filter === "all" || filter === "none" ? without : [];
  const openVendor = open ? vendors.find((v) => v.id === open.vendorId) : undefined;
  const openField = open ? set.fields.find((f) => f.id === open.field) : undefined;

  return (
    <>
    <section className="card rise">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-4 pt-5">
        <Segmented
          label="Rows"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", count: vendors.length },
            { value: "fit", label: "Can do the job", count: b.counts.qualified },
            { value: "check", label: "To check", count: toCheck.length },
            { value: "approved", label: "Approved", count: b.rows.filter((r) => r.vendor.review === "approved").length },
            { value: "none", label: "No answers", count: without.length },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-muted">
            Sort
            <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="field !min-h-9 !w-auto !rounded-lg !text-xs">
              <option value="rank">Best fit</option>
              <option value="price">Lowest total</option>
              <option value="soon">Soonest</option>
              <option value="match">Best match</option>
            </select>
          </label>
          <button type="button" onClick={() => download(`${run.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.csv`, toCsv(s, run, set))} className={secondaryButton}>
            <Download size={13} aria-hidden="true" /> Export CSV
          </button>
        </div>
      </div>

      <p className="px-5 pb-3 text-xs text-faint">Click a value to see the vendor&apos;s words behind it, or to correct it.{wider && <> Scroll the table sideways for all {set.fields.length} answers.</>}</p>

      {rows.length + rest.length === 0 ? (
        <Empty>
          {vendors.length ? (
            <>
              No rows match this filter.{" "}
              <button type="button" onClick={() => setFilter("all")} className="cursor-pointer text-accent hover:underline">
                Show all rows
              </button>
            </>
          ) : (
            "No answers yet. Rows appear as calls finish."
          )}
        </Empty>
      ) : (
        <div ref={scroller} className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[1420px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="eyebrow left-0 z-10 bg-surface px-5 py-2.5 text-left font-normal sm:sticky">
                  Vendor
                </th>
                <th scope="col" className="eyebrow whitespace-nowrap px-3 py-2.5 text-left font-normal" title="Checked against what the job needs">
                  Fit
                </th>
                <th scope="col" className="eyebrow whitespace-nowrap px-3 py-2.5 text-left font-normal" title="Unit price times the quantity, plus any delivery fee">
                  Total for {run.qty}
                </th>
                {set.fields.map((f) => (
                  <th key={f.id} scope="col" className="eyebrow whitespace-nowrap px-3 py-2.5 text-left font-normal" title={f.help}>
                    {f.label}
                  </th>
                ))}
                <th scope="col" className="eyebrow right-0 z-10 border-l border-line bg-surface px-5 py-2.5 text-right font-normal md:sticky">
                  Review
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const v = r.vendor;
                return (
                <tr key={v.id} className={cx("border-b border-line align-top last:border-b-0", v.review === "approved" && "bg-good-soft/40")}>
                  <th scope="row" className={cx("left-0 z-10 w-[230px] min-w-[230px] px-5 py-3 text-left font-normal sm:sticky", v.review === "approved" ? "bg-[color-mix(in_oklab,var(--good)_7%,var(--surface))]" : "bg-surface")}>
                    <Link href={`/vendors/${v.id}`} className="font-medium text-ink hover:text-accent">
                      {v.name}
                    </Link>
                    <div className="num mt-0.5 text-[11px] text-faint">
                      {v.distanceMi} mi · {v.phone}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {r.rank != null && <Pill tone="accent">Rank {r.rank}</Pill>}
                      {v.referredBy.length > 0 && <Pill tone="neutral">Recommended</Pill>}
                      {v.status !== "completed" && <StatusBadge status={v.status} />}
                    </div>
                  </th>
                  <td className="w-[190px] min-w-[190px] px-3 py-3">
                    <FitCell r={r} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    {r.quote ? (
                      <>
                        <span className="num font-medium text-ink">{money(r.quote.total)}</span>
                        {!r.quote.firm && <span className="mt-0.5 block text-[11px] text-warn">Not a firm price</span>}
                        {r.quote.extra > 0 && <span className="mt-0.5 block text-[11px] text-faint">with {money(r.quote.extra)} delivery</span>}
                      </>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>
                  {set.fields.map((f) => {
                    const a = v.answers[f.id];
                    const missing = !a && v.status === "partial";
                    const on = open?.vendorId === v.id && open.field === f.id;
                    return (
                      <td key={f.id} className="p-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            trigger.current = e.currentTarget;
                            setOpen(on ? null : { vendorId: v.id, field: f.id });
                          }}
                          aria-label={`${f.label}: ${a ? a.display : missing ? "missing" : "no answer"}. Show the vendor's words`}
                          aria-expanded={on}
                          className={cx("block h-full min-h-[52px] w-full cursor-pointer px-3 py-3 text-left leading-snug text-muted transition-colors hover:bg-accent-soft", f.id === "contact" ? "min-w-[220px]" : "min-w-[112px] max-w-[190px]", on && "bg-accent-soft")}
                        >
                          <Cell field={f} a={a} missing={missing} />
                        </button>
                      </td>
                    );
                  })}
                  <td className={cx("right-0 z-10 border-l border-line px-4 py-3 md:sticky", v.review === "approved" ? "bg-[color-mix(in_oklab,var(--good)_7%,var(--surface))]" : "bg-surface")}>
                    <div className="flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => actions.review(v.id, v.review === "approved" ? "pending" : "approved")}
                        aria-pressed={v.review === "approved"}
                        className={cx("inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs transition-colors", v.review === "approved" ? "border-transparent bg-good text-[var(--bg)]" : "border-line-strong text-muted hover:border-good hover:text-good")}
                      >
                        <Check size={13} aria-hidden="true" /> {v.review === "approved" ? "Approved" : "Approve"}
                      </button>
                      <button
                        type="button"
                        onClick={() => actions.review(v.id, v.review === "flagged" ? "pending" : "flagged")}
                        aria-pressed={v.review === "flagged"}
                        aria-label={v.review === "flagged" ? "Remove the flag" : "Flag for a second look"}
                        title={v.review === "flagged" ? "Remove the flag" : "Flag for a second look"}
                        className={cx("inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors", v.review === "flagged" ? "border-transparent bg-warn-soft text-warn" : "border-line-strong text-faint hover:border-warn hover:text-warn")}
                      >
                        <Flag size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </td>
                </tr>
                );
              })}
              {rest.map((v) => (
                <tr key={v.id} className="border-b border-line align-top last:border-b-0">
                  <th scope="row" className="left-0 z-10 w-[230px] min-w-[230px] bg-surface px-5 py-3 text-left font-normal sm:sticky">
                    <Link href={`/vendors/${v.id}`} className="text-muted hover:text-accent">
                      {v.name}
                    </Link>
                    <div className="num mt-0.5 text-[11px] text-faint">
                      {v.distanceMi} mi · {v.phone}
                    </div>
                  </th>
                  <td colSpan={set.fields.length + 2} className="px-3 py-3 text-muted">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={v.status} />
                      <span className="text-xs leading-snug">{v.lastOutcome || "Not called yet."}</span>
                    </div>
                  </td>
                  <td className="right-0 z-10 border-l border-line bg-surface px-4 py-3 text-right md:sticky">
                    {(v.status === "unreachable" || v.status === "handoff") && (
                      <button type="button" onClick={() => actions.recall(v.id)} className={ghostButton}>
                        <PhoneForwarded size={13} aria-hidden="true" /> Call again
                      </button>
                    )}
                    {v.status === "held" && (
                      <button type="button" onClick={() => actions.addToCalls(v.id)} className={ghostButton}>
                        <PhoneForwarded size={13} aria-hidden="true" /> Call it
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
    {/* Outside the card: the card animates in with a transform, which would trap a fixed panel inside it. */}
    {openVendor && openField && <Evidence key={`${openVendor.id}-${openField.id}`} s={s} vendor={openVendor} field={openField} onClose={close} />}
    </>
  );
}
