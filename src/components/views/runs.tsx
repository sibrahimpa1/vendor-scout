"use client";

import { ArrowRight, ClipboardList, MapPin, Plus, Search, Target } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { PageSkeleton } from "@/components/shell";
import { Bar, Card, CardHeader, IntroStat, PageIntro, Pill, cx, primaryButton } from "@/components/ui";
import { ago, cost, plural } from "@/lib/fmt";
import { METROS, locationLabel, parseLocation, tzAbbr } from "@/lib/geo";
import { QUESTION_SETS, defaultNeeds, fill, getSet, jobLine } from "@/lib/question-sets";
import { hourLabel } from "@/lib/rules";
import { actions, useApp } from "@/lib/store";
import type { Found } from "@/lib/listings";
import type { Priority, Run } from "@/lib/types";
import { runStats } from "@/lib/view";

const RUN_STATUS: Record<Run["status"], { label: string; tone: "neutral" | "good" | "warn" | "accent" }> = {
  draft: { label: "Waiting for approval", tone: "warn" },
  running: { label: "Calling", tone: "accent" },
  paused: { label: "Paused", tone: "neutral" },
  completed: { label: "Finished", tone: "good" },
};

export function RunStatusPill({ status, live }: { status: Run["status"]; live?: boolean }) {
  // Real listings stay at the approval step: the demo does not dial them.
  const m = live && status === "draft" ? { label: "Real listings, not called", tone: "accent" as const } : RUN_STATUS[status];
  return <Pill tone={m.tone}>{m.label}</Pill>;
}

export function Runs() {
  const s = useApp();
  if (!s) return <PageSkeleton />;
  const rows = s.runs.map((run) => ({ run, set: getSet(run.setId), st: runStats(s, run, getSet(run.setId)) }));
  const total = (k: "calls" | "minutes" | "cost") => rows.reduce((n, r) => n + r.st[k], 0);
  return (
    <>
      <PageIntro
        title="Runs"
        intro="One run is one search in one place: the vendors found, the calls made, and the table of answers."
        action={
          <Link href="/runs/new" className={primaryButton}>
            <Plus size={16} aria-hidden="true" /> New run
          </Link>
        }
        stats={
          <>
            <IntroStat label="Runs" value={rows.length} />
            <IntroStat label="Calls made" value={total("calls")} />
            <IntroStat label="Est. cost" value={cost(total("cost"))} help="Estimate at about 12 cents a minute on the line. The demo makes no real calls." />
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4">
        {rows.map(({ run, set, st }) => (
          <Link key={run.id} href={`/runs/${run.id}`} className="card rise block p-5 transition-colors hover:border-line-strong">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="display text-lg text-ink">{run.name}</h2>
                  <RunStatusPill status={run.status} live={run.live} />
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <MapPin size={12} aria-hidden="true" />
                    {locationLabel(run.location)}, within {run.radiusMi} mi
                  </span>
                  <span>
                    {set.name}, for {run.qty}
                  </span>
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
                ["Can do the job", st.qualified],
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

const TARGETS = [
  { value: 0, label: "Everyone", hint: "Call the whole list" },
  { value: 3, label: "3 that fit", hint: "Stop once 3 can do the job" },
  { value: 5, label: "5 that fit", hint: "Stop once 5 can do the job" },
];

const PRIORITIES: { value: Priority; label: string; hint: string }[] = [
  { value: "balanced", label: "Balanced", hint: "Price and timing together" },
  { value: "price", label: "Price", hint: "Lowest total first" },
  { value: "speed", label: "Speed", hint: "Soonest first" },
];

const choice = (on: boolean) => cx("block cursor-pointer rounded-xl border px-3 py-2.5 transition-colors", on ? "border-accent bg-accent-soft" : "border-line-strong bg-surface-2 hover:border-accent/50");

/** A typed number, or null when the field is empty or not a positive number. */
const positive = (text: string) => {
  const n = Number(text);
  return text.trim() && Number.isFinite(n) && n > 0 ? n : null;
};

export function NewRun() {
  const s = useApp();
  const router = useRouter();
  const [place, setPlace] = useState("Jacksonville, FL");
  const [radius, setRadius] = useState(40);
  const [setId, setSetId] = useState(QUESTION_SETS[0].id);
  const [qty, setQty] = useState("6");
  const [needs, setNeeds] = useState<string[]>(defaultNeeds(QUESTION_SETS[0]));
  const [maxPrice, setMaxPrice] = useState("");
  const [maxDays, setMaxDays] = useState("");
  const [target, setTarget] = useState(QUESTION_SETS[0].defaultTarget);
  const [priority, setPriority] = useState<Priority>("balanced");
  const [source, setSource] = useState<"demo" | "places">("demo");
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((d: { integrations: { key: string; connected: boolean }[] }) => setConnected(d.integrations.some((i) => i.key === "places" && i.connected)))
      .catch(() => setConnected(false));
  }, []);
  if (!s) return <PageSkeleton />;

  const location = parseLocation(place);
  const set = getSet(setId);
  const count = positive(qty);
  const units = count != null && Number.isInteger(count) && count <= 99 ? count : null;
  const before = location ? s.runs.filter((r) => r.setId === setId && r.location.city === location.city && r.location.state === location.state && r.status !== "draft") : [];
  const pickSet = (id: string) => {
    setSetId(id);
    setNeeds(defaultNeeds(getSet(id)));
    setTarget(getSet(id).defaultTarget);
  };
  const real = source === "places" && connected;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!location || units == null || busy) return;
    const input = { location, radiusMi: radius, setId, qty: units, needs, maxPrice: positive(maxPrice), maxDays: positive(maxDays), target, priority };
    if (!real) {
      router.push(`/runs/${actions.newRun(input)}`);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/vendors/find", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ location: locationLabel(location), questionSet: setId }) });
      const found = (await res.json().catch(() => null)) as (Found & { error?: string }) | null;
      if (!res.ok || !found || !Array.isArray(found.vendors)) setError(found?.error ?? "The search did not go through. Try again, or use the sample vendors.");
      else if (!found.vendors.length) setError(`No business with a phone number was found near ${locationLabel(location)}. Try another city, or use the sample vendors.`);
      else router.push(`/runs/${actions.newRun({ ...input, found })}`);
    } catch {
      setError("The search did not go through. Try again, or use the sample vendors.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageIntro
        title="Search for vendors"
        intro="Pick a US city, what to ask and what the job needs. Nobody is called until you approve the list on the next screen."
      />
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card className="rise">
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
                    ? `${locationLabel(location)} is on ${tzAbbr(location.tz, s.clock)}. Vendors are called ${hourLabel(s.settings.windowStart)} to ${hourLabel(s.settings.windowEnd)} their time${s.settings.weekdaysOnly ? ", Monday to Friday" : ""}, and only while the shop is open.`
                    : "Write it as City, ST with a two-letter state, for example Macon, GA."}
                </p>
                {before.length > 0 && (
                  <p className="mt-2 rounded-lg bg-accent-soft px-3 py-2 text-xs leading-snug text-ink">
                    You have asked this here before ({before[0].name}). Vendors called then come back with their last answer, and dead ends start unticked.
                  </p>
                )}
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
                      <input type="radio" name="set" value={q.id} checked={setId === q.id} onChange={() => pickSet(q.id)} className="sr-only" />
                      <span className="block text-sm font-medium text-ink">{q.name}</span>
                      <span className="mt-1 block text-xs leading-snug text-muted">{q.description}</span>
                      <span className="mt-2 block text-[11px] text-faint">{plural(q.fields.length, "question")}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="text-[13px] font-medium text-ink">Vendors</legend>
                <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className={choice(!real)}>
                    <input type="radio" name="source" value="demo" checked={!real} onChange={() => setSource("demo")} className="sr-only" />
                    <span className="block text-[13px] font-medium text-ink">Sample vendors</span>
                    <span className="block text-xs text-muted">Invented shops, so the calls can be played</span>
                  </label>
                  <label className={cx(choice(real), !connected && "cursor-not-allowed opacity-60")}>
                    <input type="radio" name="source" value="places" checked={real} disabled={!connected} onChange={() => setSource("places")} className="sr-only" />
                    <span className="block text-[13px] font-medium text-ink">Real businesses</span>
                    <span className="block text-xs text-muted">{connected ? "From Google Places. Listed, not called in this demo" : "Google Places is not connected on this server"}</span>
                  </label>
                </div>
              </fieldset>
            </div>
          </Card>

          <Card className="rise">
            <CardHeader title="The job" icon={<Target />} eyebrow="Answers are checked against this, and vendors are ranked by it" />
            <div className="space-y-5 px-5 pb-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="qty" className="text-[13px] font-medium text-ink">
                    Quantity
                  </label>
                  <input id="qty" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} className="field num mt-1.5" aria-invalid={units == null} aria-describedby="qty-help" />
                  <p id="qty-help" className={cx("mt-1.5 text-xs", units == null ? "text-warn" : "text-faint")}>
                    {units == null ? "Enter a whole number from 1 to 99." : `${plural(units, set.unit)}. Totals are for all of them.`}
                  </p>
                </div>
                <div>
                  <label htmlFor="max-price" className="text-[13px] font-medium text-ink">
                    Price limit per {set.unit}
                  </label>
                  <input id="max-price" inputMode="decimal" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} placeholder="No limit" className="field num mt-1.5" aria-describedby="price-help" />
                  <p id="price-help" className="mt-1.5 text-xs text-faint">
                    In dollars. A higher quote is ruled out.
                  </p>
                </div>
                <div>
                  <label htmlFor="max-days" className="text-[13px] font-medium text-ink">
                    Needed within
                  </label>
                  <input id="max-days" inputMode="numeric" value={maxDays} onChange={(e) => setMaxDays(e.target.value)} placeholder="No limit" className="field num mt-1.5" aria-describedby="days-help" />
                  <p id="days-help" className="mt-1.5 text-xs text-faint">
                    Working days. A later start is ruled out.
                  </p>
                </div>
              </div>
              <fieldset>
                <legend className="text-[13px] font-medium text-ink">The vendor has to</legend>
                <div className="mt-1.5 space-y-1.5">
                  {set.requirements.map((r) => {
                    const on = r.locked || needs.includes(r.id);
                    return (
                      <label key={r.id} className={cx("flex min-h-10 items-center gap-3 rounded-xl border px-3 py-2 text-[13px] transition-colors", r.locked ? "cursor-default border-line bg-surface-2/60" : "cursor-pointer", !r.locked && (on ? "border-accent bg-accent-soft" : "border-line-strong bg-surface-2 hover:border-accent/50"))}>
                        <input type="checkbox" checked={on} disabled={r.locked} onChange={(e) => setNeeds(e.target.checked ? [...needs, r.id] : needs.filter((x) => x !== r.id))} className="h-4 w-4 accent-[var(--accent-solid)]" />
                        <span className="min-w-0 flex-1 text-ink">{r.label}</span>
                        {r.locked && <span className="shrink-0 text-[11px] text-faint">Always</span>}
                      </label>
                    );
                  })}
                  <p className="pt-1 text-xs text-faint">A firm price and a date are always needed. A vendor that misses one of these is ruled out, with the answer that did it.</p>
                </div>
              </fieldset>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <fieldset>
                  <legend className="text-[13px] font-medium text-ink">Call until</legend>
                  <div className="mt-1.5 space-y-1.5">
                    {TARGETS.map((t) => (
                      <label key={t.value} className={choice(target === t.value)}>
                        <input type="radio" name="target" value={t.value} checked={target === t.value} onChange={() => setTarget(t.value)} className="sr-only" />
                        <span className="block text-[13px] font-medium text-ink">{t.label}</span>
                        <span className="block text-xs text-muted">{t.hint}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="text-[13px] font-medium text-ink">Rank by</legend>
                  <div className="mt-1.5 space-y-1.5">
                    {PRIORITIES.map((p) => (
                      <label key={p.value} className={choice(priority === p.value)}>
                        <input type="radio" name="priority" value={p.value} checked={priority === p.value} onChange={() => setPriority(p.value)} className="sr-only" />
                        <span className="block text-[13px] font-medium text-ink">{p.label}</span>
                        <span className="block text-xs text-muted">{p.hint}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                <p role="status" className={cx("min-w-0 flex-1 text-xs", error ? "text-warn" : "text-faint")}>
                  {error || (real ? "Real businesses from Google Places. This demo lists them and calls nobody." : "The vendors are invented, so the demo can play their calls.")}
                </p>
                <button type="submit" disabled={!location || units == null || busy} className={primaryButton}>
                  <Search size={16} aria-hidden="true" /> {busy ? "Searching" : "Search vendors"}
                </button>
              </div>
            </div>
          </Card>
        </div>

        <Card className="rise self-start lg:col-span-2">
          <CardHeader title="What the agent will say" icon={<ClipboardList />} />
          <div className="px-5 pb-6">
            <p className="rounded-xl border border-line bg-surface-2/60 p-3.5 text-[13px] leading-relaxed text-muted">
              &ldquo;Hi, this is {s.settings.agentName}
              {s.settings.discloseAi ? ", an AI assistant" : ""} calling for {s.settings.company.replace(/\.$/, "")}.{s.settings.recordingNotice ? " This call may be recorded." : ""} We have a job coming up:{" "}
              <span className="text-ink">{jobLine(set, location?.city ?? "your area", units ?? 1)}</span>. Do you have two minutes for a few questions?&rdquo;
            </p>
            <div className="eyebrow mb-2 mt-5">Then it asks</div>
            <ol className="space-y-2.5">
              {set.fields.map((f, i) => (
                <li key={f.id} className="flex gap-2.5 text-[13px] leading-snug">
                  <span className="num mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">{i + 1}</span>
                  <span className="min-w-0">
                    <span className="text-ink">{fill(f.question, { qty: units ?? 1, city: location?.city ?? "the city" })}</span>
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
