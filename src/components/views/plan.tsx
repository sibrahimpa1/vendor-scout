import { ArrowRight, CalendarRange, CircleDollarSign, ClipboardCheck, Handshake, Hourglass, Layers, ListChecks, PhoneCall, PhoneIncoming, Rocket, Search, ShieldCheck, TableProperties, UserCheck, Wrench } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card, CardHeader, IntroStat, PageIntro, Pill, Td, Th, cx, primaryButton } from "@/components/ui";
import { money } from "@/lib/fmt";
import { AUTHOR, BUILD_COST, BUILD_HOURS, BUILD_RANGE, DEMO_VS_LIVE, GUARDRAILS, HAND, HOURLY_RATE, NEEDS, NEXT_USES, PER_MINUTE, PHASES, PRICES_CHECKED, TOOLS, UNIT, monthCost, runCost, saving } from "@/lib/plan";
import { Payback } from "@/components/payback";

const FLOW: { icon: ReactNode; title: string; who: "Agent" | "Person"; text: string }[] = [
  { icon: <Search />, title: "Search", who: "Agent", text: "Finds vendors near a US location, merges duplicates, scores the match." },
  { icon: <UserCheck />, title: "Approve", who: "Person", text: "A person ticks who to call. Nobody is called before this." },
  { icon: <PhoneCall />, title: "Call", who: "Agent", text: "Several lines at once, inside calling hours, with your questions." },
  { icon: <PhoneIncoming />, title: "Callbacks", who: "Agent", text: "Voicemail, booked callbacks, vendors ringing back, hand-off to a person." },
  { icon: <TableProperties />, title: "Review", who: "Person", text: "A ranked shortlist and one table. Each value links to the vendor's own words." },
];

/** "72 min" under two hours, "83 h" above. */
const hours = (h: number) => (h < 2 ? `${Math.round(h * 60)} min` : `${Math.round(h)} h`);
const cents = (n: number) => `${(n * 100).toFixed(n * 100 < 1 ? 2 : 1).replace(/\.0$/, "")}¢`;

export function Plan() {
  const company = (process.env.NEXT_PUBLIC_COMPANY_NAME || "your company").replace(/\.$/, "");
  const pilot = monthCost(300);
  const regular = monthCost(1000, true);
  const back = [
    { label: "One run", v: saving(12, runCost(12)) },
    { label: "Pilot month", v: saving(pilot.vendors, pilot.total) },
    { label: "Regular month", v: saving(regular.vendors, regular.total) },
  ];
  const weeks = PHASES.length - 1;
  const start = PHASES.reduce<number[]>((acc, p, i) => [...acc, (acc[i - 1] ?? 0) + (PHASES[i - 1]?.hours ?? 0)], []);

  return (
    <>
      <PageIntro
        title="A working MVP in three weeks"
        intro={
          <>
            For {company}, from {AUTHOR}: the game plan, the tools, what I need from you, the timeline and the cost of an agent that calls real vendors.
          </>
        }
        stats={
          <>
            <IntroStat label="Timeline" value={`${weeks} weeks`} help="Two days to agree the calls, then three working weeks at 35 to 40 hours a week." />
            <IntroStat label="Build" value={money(BUILD_COST)} help={`${BUILD_HOURS} hours at $${HOURLY_RATE} an hour. The range is ${BUILD_RANGE.low} to ${BUILD_RANGE.high} hours.`} />
            <IntroStat label="Per minute" value={cents(PER_MINUTE)} help="Cost of one minute on a call: voice, phone line, recording and the model during the call, added up from list prices." />
          </>
        }
      />

      {/* How it works */}
      <Card className="rise">
        <CardHeader title="How it works" icon={<Layers />} eyebrow="The agent does the calling. A person decides at both ends" />
        <ol className="grid grid-cols-1 gap-3 px-5 pb-5 md:grid-cols-5">
          {FLOW.map((f, i) => (
            <li key={f.title} className="relative rounded-xl border border-line bg-surface-2/60 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className={cx("flex h-9 w-9 items-center justify-center rounded-lg [&>svg]:h-[18px] [&>svg]:w-[18px]", f.who === "Agent" ? "bg-accent-soft text-accent" : "bg-good-soft text-good")} aria-hidden="true">
                  {f.icon}
                </span>
                <Pill tone={f.who === "Agent" ? "accent" : "good"}>{f.who}</Pill>
              </div>
              <div className="display mt-3 text-[15px] text-ink">
                <span className="num mr-1.5 text-faint">{i + 1}</span>
                {f.title}
              </div>
              <p className="mt-1 text-xs leading-snug text-muted">{f.text}</p>
              {i < FLOW.length - 1 && <ArrowRight size={14} className="absolute -right-[11px] top-1/2 z-10 hidden -translate-y-1/2 rounded-full bg-surface text-faint md:block" aria-hidden="true" />}
            </li>
          ))}
        </ol>
      </Card>

      {/* Game plan */}
      <Card className="rise mt-4">
        <CardHeader title="Game plan" icon={<CalendarRange />} eyebrow={`${BUILD_HOURS} hours in four steps`} />
        <div className="px-5 pb-2">
          <div className="flex h-2.5 overflow-hidden rounded-full bg-surface-3" role="img" aria-label={`Hours by phase: ${PHASES.map((p) => `${p.title} ${p.hours}`).join(", ")}`}>
            {PHASES.map((p, i) => (
              <span key={p.title} className={cx("h-full border-r-2 border-surface last:border-r-0", i % 2 ? "bg-accent/60" : "bg-accent")} style={{ width: `${(p.hours / BUILD_HOURS) * 100}%` }} />
            ))}
          </div>
        </div>
        <ol>
          {PHASES.map((p, i) => (
            <li key={p.title} className="grid grid-cols-1 gap-x-8 gap-y-3 border-t border-line px-5 py-5 first:border-t-0 lg:grid-cols-[220px_1fr_260px]">
              <div>
                <div className="eyebrow">{p.when}</div>
                <h3 className="display mt-1 text-lg leading-tight text-ink">{p.title}</h3>
                <div className="num mt-1.5 text-xs text-faint">
                  {p.hours} hours · hours {start[i] + 1} to {start[i] + p.hours}
                </div>
              </div>
              <div>
                <p className="text-[13px] leading-relaxed text-ink">{p.goal}</p>
                <ul className="mt-2 space-y-1.5">
                  {p.items.map((it) => (
                    <li key={it} className="flex gap-2 text-[13px] leading-snug text-muted">
                      <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
                      {it}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-xl border border-line bg-good-soft/50 p-3.5 lg:self-start">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-good">
                  <ClipboardCheck size={13} aria-hidden="true" /> You can check
                </div>
                <p className="mt-1.5 text-[13px] leading-snug text-ink">{p.done}</p>
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
        {/* Tools */}
        <Card className="rise lg:col-span-3">
          <CardHeader title="Tools" icon={<Wrench />} eyebrow={`List prices checked ${PRICES_CHECKED}`} />
          <ul>
            {TOOLS.map((t) => (
              <li key={t.name} className="border-t border-line px-5 py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <span className="text-sm font-medium text-ink">{t.name}</span>
                  <span className="num text-xs text-muted">{t.price}</span>
                </div>
                <p className="mt-1 text-[13px] leading-snug text-muted">
                  {t.job}. {t.note && <span className="text-faint">{t.note}</span>}
                </p>
              </li>
            ))}
          </ul>
        </Card>

        {/* What I need */}
        <Card className="rise lg:col-span-2">
          <CardHeader title="What I need from you" icon={<Handshake />} />
          <ol>
            {NEEDS.map((n, i) => (
              <li key={n.title} className="flex gap-3 border-t border-line px-5 py-3.5">
                <span className="num mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">{i + 1}</span>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink">{n.title}</div>
                  <p className="mt-0.5 text-[13px] leading-snug text-muted">{n.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      {/* Costs */}
      <Card className="rise mt-4">
        <CardHeader title="Costs" icon={<CircleDollarSign />} eyebrow="One build cost, then a running cost that follows the minutes" />
        <div className="grid grid-cols-1 gap-4 px-5 pb-5 lg:grid-cols-3">
          <div className="hero-card p-5">
            <div className="text-xs text-[var(--on-hero-muted)]">Build the MVP</div>
            <div className="display mt-1 text-[34px] leading-none">{money(BUILD_COST)}</div>
            <p className="mt-2 text-[13px] leading-snug text-[var(--on-hero-muted)]">
              {BUILD_HOURS} hours at ${HOURLY_RATE} an hour, billed hourly through Upwork. Range {money(BUILD_RANGE.low * HOURLY_RATE)} to {money(BUILD_RANGE.high * HOURLY_RATE)} if the pilot calls for more script work.
            </p>
          </div>
          {[
            { label: "Pilot month", m: pilot },
            { label: "Regular month", m: regular },
          ].map(({ label, m }) => (
            <div key={label} className="rounded-2xl border border-line bg-surface-2/60 p-5">
              <div className="flex items-baseline justify-between gap-2 text-xs text-muted">
                <span>{label}</span>
                <span className="num">{m.vendors.toLocaleString("en-US")} vendors</span>
              </div>
              <div className="display mt-1 text-[34px] leading-none text-ink">
                {money(Math.round(m.total / 5) * 5)}
                <span className="ml-1.5 font-sans text-sm font-normal text-muted">a month</span>
              </div>
              <dl className="num mt-3 space-y-1 text-xs text-muted">
                {[
                  [`Voice (${m.voicePlan} plan)`, m.voice],
                  ["Phone line and recording", m.phone],
                  ["Models, in the call and for the table", m.llm],
                  ["Hosting and database", m.hosting],
                ].map(([k, v]) => (
                  <div key={k as string} className="flex justify-between gap-3">
                    <dt>{k}</dt>
                    <dd>{money(Math.round(v as number))}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 border-t border-line pt-3 text-xs leading-snug text-faint">
                About {m.calls.toLocaleString("en-US")} calls and {m.minutes.toLocaleString("en-US")} minutes: {cents(m.perVendor)} a vendor.
              </p>
            </div>
          ))}
        </div>
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead>
              <tr className="border-b border-line">
                <Th>One minute on the phone</Th>
                <Th>Paid to</Th>
                <Th right>Cost</Th>
              </tr>
            </thead>
            <tbody className="text-muted">
              {[
                ["The voice agent", "ElevenLabs", UNIT.voicePerMin],
                ["The agent's reasoning during the call", "Claude API, through ElevenLabs", UNIT.llmPerMin],
                ["The outgoing call", "Twilio", UNIT.phoneOutPerMin],
                ["Recording", "Twilio", UNIT.recordingPerMin],
              ].map(([k, who, v]) => (
                <tr key={k as string} className="border-b border-line">
                  <Td>{k}</Td>
                  <Td>{who}</Td>
                  <Td right>
                    <span className="num">{cents(v as number)}</span>
                  </Td>
                </tr>
              ))}
              <tr>
                <Td className="font-medium text-ink">Total</Td>
                <Td />
                <Td right>
                  <span className="num font-medium text-ink">{cents(PER_MINUTE)}</span>
                </Td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-5 py-3 text-xs leading-snug text-faint">
          Estimates from list prices, at {UNIT.callsPerVendor} calls a vendor and {UNIT.minutesPerCall} minutes a call, as in the demo runs. The pilot month uses the free database plan, and the regular month the paid one. The model cost during the call is my estimate: ElevenLabs bills it separately, by token, and the rate depends on the model chosen. The pilot gives the real numbers.
        </p>
      </Card>

      {/* What it gives back */}
      <Card className="rise mt-4">
        <CardHeader title="What it gives back" icon={<Hourglass />} eyebrow="A person's time on the phone, against what the services cost" />
        <div className="overflow-x-auto border-t border-line">
          <table className="w-full min-w-[680px] text-[13px]">
            <thead>
              <tr className="border-b border-line">
                <Th>Workload</Th>
                <Th right>By hand</Th>
                <Th right>With the agent</Th>
                <Th right>Time back</Th>
                <Th right>Services</Th>
                <Th right>Per hour back</Th>
              </tr>
            </thead>
            <tbody className="text-muted">
              {back.map(({ label, v }) => (
                <tr key={label} className="border-b border-line last:border-b-0">
                  <Td>
                    <span className="text-ink">{label}</span> <span className="num text-faint">{v.vendors.toLocaleString("en-US")} vendors</span>
                  </Td>
                  <Td right>
                    <span className="num">{hours(v.byHand)}</span>
                  </Td>
                  <Td right>
                    <span className="num">{hours(v.review)}</span>
                  </Td>
                  <Td right>
                    <span className="num font-medium text-ink">{hours(v.hoursBack)}</span>
                  </Td>
                  <Td right>
                    <span className="num">{v.services < 20 ? `$${v.services.toFixed(2)}` : money(Math.round(v.services / 5) * 5)}</span>
                  </Td>
                  <Td right>
                    <span className="num">${v.perHourBack.toFixed(2)}</span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Payback month={back[2].v} start={HAND.hourValue} />
        <p className="border-t border-line px-5 py-3 text-xs leading-snug text-faint">
          By hand is {HAND.callMinutes} minutes a vendor: dialling, waiting, voicemail, the call back and typing the answer up. With the agent it is {HAND.reviewMinutes} minute a vendor to read the row and approve it. Both are my estimates, and the pilot measures yours. One run counts only its minutes and calls. A month also counts the plans and hosting.
        </p>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Guardrails */}
        <Card className="rise">
          <CardHeader title="Guardrails" icon={<ShieldCheck />} />
          <ul>
            {GUARDRAILS.map((g) => (
              <li key={g.title} className="border-t border-line px-5 py-3">
                <div className="text-sm font-medium text-ink">{g.title}</div>
                <p className="mt-0.5 text-[13px] leading-snug text-muted">{g.detail}</p>
              </li>
            ))}
          </ul>
          <p className="border-t border-line px-5 py-3 text-xs leading-snug text-faint">Confirm these with your counsel. Rules for AI calls and for recording differ by state, and calls to mobile numbers are treated more strictly than calls to business lines.</p>
        </Card>

        {/* Demo vs live */}
        <Card className="rise">
          <CardHeader title="What is real in this demo" icon={<ListChecks />} eyebrow="And what the build replaces" />
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[520px] text-[13px]">
              <thead>
                <tr className="border-b border-line">
                  <Th>Part</Th>
                  <Th>In this demo</Th>
                  <Th>After the build</Th>
                </tr>
              </thead>
              <tbody>
                {DEMO_VS_LIVE.map((r) => (
                  <tr key={r.part} className="border-b border-line align-top last:border-b-0">
                    <Td className="font-medium text-ink">{r.part}</Td>
                    <Td className={cx("leading-snug", r.demo.startsWith("Real") ? "text-good" : "text-muted")}>{r.demo}</Td>
                    <Td className="leading-snug text-muted">{r.live}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {/* After the MVP */}
      <Card className="rise mt-4">
        <CardHeader title="After the MVP" icon={<Rocket />} eyebrow="The same building blocks, pointed at the rest of the business" />
        <ul className="grid grid-cols-1 gap-3 px-5 pb-5 sm:grid-cols-2 lg:grid-cols-4">
          {NEXT_USES.map((n) => (
            <li key={n.title} className="rounded-xl border border-line bg-surface-2/60 p-4">
              <div className="text-sm font-medium text-ink">{n.title}</div>
              <p className="mt-1 text-[13px] leading-snug text-muted">{n.detail}</p>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-4">
          <p className="text-[13px] text-muted">The fastest way to judge the approach is to start a run and watch the agent work.</p>
          <Link href="/runs/new" className={primaryButton}>
            Start a run <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </Card>
    </>
  );
}
