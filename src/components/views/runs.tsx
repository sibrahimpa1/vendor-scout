"use client";

import { ArrowRight, ClipboardList, MapPin, Plus, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PageSkeleton } from "@/components/shell";
import { Bar, Card, CardHeader, IntroStat, PageIntro, Pill, cx, primaryButton } from "@/components/ui";
import { ago, cost, plural } from "@/lib/fmt";
import { METROS, locationLabel, parseLocation, tzAbbr } from "@/lib/geo";
import { QUESTION_SETS, getSet, jobLine } from "@/lib/question-sets";
import { hourLabel } from "@/lib/rules";
import { actions, useApp } from "@/lib/store";
import type { Run } from "@/lib/types";
import { runStats } from "@/lib/view";

const RUN_STATUS: Record<Run["status"], { label: string; tone: "neutral" | "good" | "warn" | "accent" }> = {
  draft: { label: "Waiting for approval", tone: "warn" },
  running: { label: "Calling", tone: "accent" },
  paused: { label: "Paused", tone: "neutral" },
  completed: { label: "Finished", tone: "good" },
};

export function RunStatusPill({ status }: { status: Run["status"] }) {
  const m = RUN_STATUS[status];
  return <Pill tone={m.tone}>{m.label}</Pill>;
}

export function Runs() {
  const s = useApp();
  if (!s) return <PageSkeleton />;
  const rows = s.runs.map((run) => ({ run, set: getSet(run.setId), st: runStats(s, run, getSet(run.setId).fields.map((f) => f.id)) }));
  const total = (k: "calls" | "minutes" | "cost") => rows.reduce((n, r) => n + r.st[k], 0);
  return (
    <>
      <PageIntro
        eyebrow="Runs"
        icon={<ClipboardList />}
        title="Sourcing runs"
        intro="A run is one search in one place with one set of questions: the vendors found, every call made to them, and the table of answers."
        steps={[
          <>
            <b className="font-medium text-ink">New run</b> searches a location and shows the vendors before anyone is called.
          </>,
          <>
            Open a run to <b className="font-medium text-ink">watch the calls</b>, see who is waiting for a retry, and read any transcript.
          </>,
          <>
            A finished run has a <b className="font-medium text-ink">table to review and export</b> as a spreadsheet.
          </>,
        ]}
        stats={
          <>
            <IntroStat label="Runs" value={rows.length} />
            <IntroStat label="Calls made" value={total("calls")} />
            <IntroStat label="Est. cost" value={cost(total("cost"))} help="Estimated running cost of the calls at about 12 cents a minute on the line. The demo makes no real calls." />
          </>
        }
      />
      <div className="rise mb-4 flex justify-end">
        <Link href="/runs/new" className={primaryButton}>
          <Plus size={16} aria-hidden="true" /> New run
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-4">
        {rows.map(({ run, set, st }) => (
          <Link key={run.id} href={`/runs/${run.id}`} className="card rise block p-5 transition-colors hover:border-line-strong">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="display text-lg text-ink">{run.name}</h2>
                  <RunStatusPill status={run.status} />
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} aria-hidden="true" />
                    {locationLabel(run.location)}, within {run.radiusMi} mi
                  </span>
                  <span>{set.name}</span>
                  <span className="text-faint">Created {ago(run.createdAt, s.clock)}</span>
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs text-accent">
                Open <ArrowRight size={13} aria-hidden="true" />
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
              {[
                ["Approved", st.approved],
                ["Reached", st.reached],
                ["With answers", st.results],
                ["Waiting", st.waiting],
                ["Calls", `${st.calls} · ${Math.round(st.minutes)} min`],
              ].map(([k, v]) => (
                <div key={k}>
                  <div className="text-[11px] text-faint">{k}</div>
                  <div className="num display mt-0.5 text-lg leading-tight text-ink">{v}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-3">
              <Bar value={st.done} max={Math.max(1, st.approved)} tone={run.status === "completed" ? "good" : "accent"} label="Vendors done" />
              <span className="num shrink-0 text-[11px] text-faint">
                {st.done} of {st.approved} done
              </span>
            </div>
          </Link>
        ))}
      </div>
    </>
  );
}

const RADII = [25, 40, 50, 75];

export function NewRun() {
  const s = useApp();
  const router = useRouter();
  const [place, setPlace] = useState("Jacksonville, FL");
  const [radius, setRadius] = useState(40);
  const [setId, setSetId] = useState(QUESTION_SETS[0].id);
  if (!s) return <PageSkeleton />;

  const location = parseLocation(place);
  const set = getSet(setId);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!location) return;
    const id = actions.newRun({ location, radiusMi: radius, setId });
    router.push(`/runs/${id}`);
  };

  return (
    <>
      <PageIntro
        eyebrow="New run"
        icon={<Search />}
        title="Where, and what to ask"
        intro="The agent searches the location for matching businesses and shows you the list. Nobody is called until you approve it."
        steps={[
          <>
            Type a <b className="font-medium text-ink">US city and state</b>. The calling hours follow that place&apos;s own timezone.
          </>,
          <>
            Pick a <b className="font-medium text-ink">question set</b>. Its questions become the columns of the review table.
          </>,
          <>
            <b className="font-medium text-ink">Search</b>, then tick who to call on the next screen.
          </>,
        ]}
      />
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Card className="rise lg:col-span-3">
          <CardHeader title="Search" icon={<MapPin />} />
          <div className="space-y-5 px-5 pb-6">
            <div>
              <label htmlFor="place" className="text-[13px] font-medium text-ink">
                Location
              </label>
              <input id="place" list="metros" value={place} onChange={(e) => setPlace(e.target.value)} placeholder="City, ST" autoComplete="off" className="field mt-1.5" aria-describedby="place-help" aria-invalid={!location} />
              <datalist id="metros">
                {METROS.map((m) => (
                  <option key={`${m.city}-${m.state}`} value={locationLabel(m)} />
                ))}
              </datalist>
              <p id="place-help" className={cx("mt-1.5 text-xs", location ? "text-faint" : "text-warn")}>
                {location
                  ? `${locationLabel(location)} is on ${tzAbbr(location.tz, s.clock)}. Vendors are called ${hourLabel(s.settings.windowStart)} to ${hourLabel(s.settings.windowEnd)} their time${s.settings.weekdaysOnly ? ", Monday to Friday" : ""}.`
                  : "Write it as City, ST with a two-letter state, for example Macon, GA."}
              </p>
            </div>
            <fieldset>
              <legend className="text-[13px] font-medium text-ink">Search radius</legend>
              <div className="mt-1.5 grid grid-cols-4 gap-2">
                {RADII.map((r) => (
                  <label key={r} className={cx("num flex min-h-10 cursor-pointer items-center justify-center rounded-xl border text-sm transition-colors", radius === r ? "border-accent bg-accent-soft text-ink" : "border-line-strong bg-surface-2 text-muted hover:text-ink")}>
                    <input type="radio" name="radius" value={r} checked={radius === r} onChange={() => setRadius(r)} className="sr-only" />
                    {r} mi
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="text-[13px] font-medium text-ink">What to ask</legend>
              <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {QUESTION_SETS.map((q) => (
                  <label key={q.id} className={cx("block cursor-pointer rounded-xl border p-4 transition-colors", setId === q.id ? "border-accent bg-accent-soft" : "border-line-strong bg-surface-2 hover:border-accent/50")}>
                    <input type="radio" name="set" value={q.id} checked={setId === q.id} onChange={() => setSetId(q.id)} className="sr-only" />
                    <span className="block text-sm font-medium text-ink">{q.name}</span>
                    <span className="mt-1 block text-xs leading-snug text-muted">{q.description}</span>
                    <span className="mt-2 block text-[11px] text-faint">{plural(q.fields.length, "question")}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
              <p className="text-xs text-faint">Demo search: the vendors are invented. A live build searches Google Places.</p>
              <button type="submit" disabled={!location} className={primaryButton}>
                <Search size={16} aria-hidden="true" /> Search vendors
              </button>
            </div>
          </div>
        </Card>

        <Card className="rise lg:col-span-2">
          <CardHeader title="What the agent will say" icon={<ClipboardList />} />
          <div className="px-5 pb-6">
            <p className="rounded-xl border border-line bg-surface-2/60 p-3.5 text-[13px] leading-relaxed text-muted">
              &ldquo;Hi, this is {s.settings.agentName}
              {s.settings.discloseAi ? ", an AI assistant" : ""} calling for {s.settings.company.replace(/\.$/, "")}.{s.settings.recordingNotice ? " This call may be recorded." : ""} We have a job coming up:{" "}
              <span className="text-ink">{jobLine(set, location?.city ?? "your area")}</span>. Do you have two minutes for a few questions?&rdquo;
            </p>
            <div className="eyebrow mb-2 mt-5">Then, one question per column</div>
            <ol className="space-y-2.5">
              {set.fields.map((f, i) => (
                <li key={f.id} className="flex gap-2.5 text-[13px] leading-snug">
                  <span className="num mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="text-ink">{f.question}</span>
                    <span className="block text-xs text-faint">Column: {f.label}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </Card>
      </form>
    </>
  );
}
