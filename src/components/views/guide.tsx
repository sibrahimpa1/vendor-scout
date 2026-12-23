"use client";

import { ArrowRight, BookOpen, Compass, LayoutGrid, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { VerdictPill } from "@/components/fit";
import { Card, CardHeader, PageIntro, Td, Th } from "@/components/ui";
import { useApp } from "@/lib/store";

/** Steps one and two point at the finished partner run when the demo still has it. */
const FINISHED = "finished";

const TOUR: { title: string; text: string; href: string; go: string }[] = [
  {
    title: "Read a finished search",
    text: "Open the finished run \"Partner search, Columbus\". The Summary tab says how many vendors can do the job, shows the best three, and lists who was ruled out and why.",
    href: FINISHED,
    go: "Open the run",
  },
  {
    title: "Check an answer",
    text: "In the same run, open the Review table tab and click any value. The vendor's own words open beside it, with a link to that line of the call. Approve the row, or correct the value.",
    href: FINISHED,
    go: "Open the run",
  },
  {
    title: "Watch a call",
    text: "Overview shows the run that is calling now. Click a call on the line to read it as it happens.",
    href: "/overview",
    go: "Open Overview",
  },
  {
    title: "Start your own search",
    text: "Pick a US city, what to ask and what the job needs. Tick who to call on the list that comes back, then press Start calling.",
    href: "/runs/new",
    go: "New run",
  },
  {
    title: "Talk to the agent",
    text: "You play the shop, by microphone or by typing, and the real agent asks you the questions. The row fills in while you answer.",
    href: "/try",
    go: "Talk to it",
  },
];

const SCREENS: { name: string; href: string; text: string }[] = [
  { name: "Overview", href: "/overview", text: "The four steps of a run, what is waiting for a person, the run that is calling now, and the latest results." },
  { name: "Runs", href: "/runs", text: "Every search, with its own page. A run page has four tabs: Summary, Progress (each vendor's state), Review table (every answer) and Call log (every call, with its transcript)." },
  { name: "Callbacks", href: "/callbacks", text: "Calls still owed: a vendor asked to be called at a set time, rang back after a voicemail, or asked for a person." },
  { name: "Talk to it", href: "/try", text: "A live conversation with the real agent, in your browser. No phone number is used." },
  { name: "Plan", href: "/plan", text: "The proposal: game plan, tools, what I need from you, timeline and costs." },
  { name: "Settings", href: "/settings", text: "Calling hours, lines, attempts, the do-not-call list, and a button that starts the demo again." },
];

const WORDS: { group: string; items: { term: ReactNode; text: ReactNode }[] }[] = [
  {
    group: "The search",
    items: [
      { term: "Run", text: "One search in one place: the vendors found, the calls made, and the table of answers." },
      { term: "Question set", text: "The fixed list of questions the agent asks on every call of a run. The demo has three: installer quotes, supplier stock, and partners in a new market." },
      { term: "The job", text: "What you need: the quantity, what the vendor has to be able to do, and an optional price or timing limit. Every answer is checked against it." },
      { term: "Match", text: "A score from 0 to 100 for how well a listing fits the search, before anyone is called. It sets the calling order. For real listings it comes from the name, the category, the rating and the distance." },
      { term: "Sample vendors, real businesses", text: "Sample vendors are invented, with 555 numbers, so the demo can play their calls. Real businesses come from Google Places. They are listed and never called here." },
    ],
  },
  {
    group: "The calls",
    items: [
      { term: "Lines", text: "How many calls the agent makes at the same time. Three by default." },
      { term: "Attempts", text: "How many times one vendor is tried. Three by default, with a wait that starts at 45 minutes and doubles. One voicemail per vendor." },
      { term: "Calling hours", text: "By default the agent calls from 8 AM to 5 PM in the vendor's own timezone, Monday to Friday, and only while the shop's listing says it is open." },
      { term: "Callback", text: "A call still owed. The vendor asked for a time, or rang the number back after a voicemail." },
      { term: "Wants a person", text: "The vendor asked for a human. The agent stops there, and the vendor goes on the list for a person to call." },
      { term: "Do not call", text: "The vendor asked not to be called again. The number is blocked for every later run." },
      { term: "Not needed", text: "The run stopped early because enough vendors can do the job, so this vendor was not called. \"Call them too\" calls the rest." },
    ],
  },
  {
    group: "The results",
    items: [
      { term: <VerdictPill verdict="qualified" />, text: "Every requirement of the job is met, with a firm price and a date." },
      { term: <VerdictPill verdict="open" />, text: "Nothing rules the vendor out, but an answer is missing or not firm, for example a price range." },
      { term: <VerdictPill verdict="out" />, text: "One answer fails a requirement. The row shows which one." },
      { term: "Total", text: "The price for the whole job: the price per unit times the quantity, plus delivery where it applies." },
      { term: "Rank and score", text: "Vendors that can do the job, ordered by the total and by how soon they can start. Balanced, Price and Speed change the weight of each." },
      { term: "To check", text: "A value the agent is not sure it heard right, or a price far below the others. It does not count until a person confirms or corrects it." },
      { term: "Approve, flag", text: "Approve signs a row off as checked. Flag marks it for a second look." },
      { term: "Left for a person", text: "What the agent leaves to you: calling a vendor who wants a human, getting a firm price, sending the order." },
    ],
  },
];

/** How to click through the demo, and what the words on its screens mean. */
export function Guide() {
  const s = useApp();
  const done = s?.runs.find((r) => r.setId === "partner" && r.status === "completed") ?? s?.runs.find((r) => r.status === "completed");
  const finished = done ? `/runs/${done.id}` : "/runs";
  return (
    <>
      <PageIntro
        title="How to use this demo"
        intro="Vendor Scout finds vendors near a US city, phones them with a fixed list of questions, and puts the answers in one table for a person to review. This page gives an order to click through it, and says what each word on the screens means."
      />

      <Card className="rise">
        <CardHeader title="A tour in five steps" icon={<Compass />} eyebrow="About five minutes" />
        <ol className="border-t border-line">
          {TOUR.map((t, i) => (
            <li key={t.title} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-5 py-3.5 last:border-b-0">
              <span className="num flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent" aria-hidden="true">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1 basis-64">
                <h3 className="text-sm font-medium text-ink">{t.title}</h3>
                <p className="mt-0.5 max-w-3xl text-[13px] leading-snug text-muted">{t.text}</p>
              </div>
              <Link href={t.href === FINISHED ? finished : t.href} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-[13px] font-medium text-accent hover:bg-accent-soft">
                {t.go}
                <span className="sr-only">, step {i + 1}</span> <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ol>
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <Card className="rise xl:col-span-3">
          <CardHeader title="The screens" icon={<LayoutGrid />} eyebrow="What each one is for" />
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line">
                  <Th>Screen</Th>
                  <Th>What is on it</Th>
                </tr>
              </thead>
              <tbody className="text-muted">
                {SCREENS.map((sc) => (
                  <tr key={sc.name} className="border-b border-line align-top last:border-b-0">
                    <Td className="whitespace-nowrap">
                      <Link href={sc.href} className="font-medium text-ink hover:text-accent">
                        {sc.name}
                      </Link>
                    </Td>
                    <Td>{sc.text}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="rise xl:col-span-2">
          <CardHeader title="Demo and real" icon={<ShieldCheck />} />
          <dl className="border-t border-line text-[13px]">
            {[
              ["Simulated", "The sample vendors and their calls. No real number is dialled anywhere in this demo."],
              ["Real", "The agent on the Talk to it page, the search for real businesses, and the rules around every call: calling hours, attempts, callbacks, do not call, the fit checks and the ranking."],
              ["The clock", "The demo keeps its own clock, on a weekday inside calling hours, so there is always something to call. A call plays in real time. The wait between calls is skipped. \"Speed\" under the clock plays calls 6 or 20 times faster."],
              ["Your changes", "Runs you start and rows you approve stay in this browser only. Settings has a button that starts the demo again."],
            ].map(([k, v]) => (
              <div key={k} className="border-b border-line px-5 py-3 last:border-b-0">
                <dt className="font-medium text-ink">{k}</dt>
                <dd className="mt-0.5 leading-snug text-muted">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="border-t border-line px-5 py-3 text-xs text-faint">
            The Plan page lists, part by part, what the build replaces.{" "}
            <Link href="/plan" className="font-medium text-accent hover:underline">
              Open the plan
            </Link>
          </p>
        </Card>
      </div>

      <Card className="rise mt-4">
        <CardHeader title="What the words mean" icon={<BookOpen />} />
        <div className="grid grid-cols-1 border-t border-line lg:grid-cols-3">
          {WORDS.map((g) => (
            <section key={g.group} className="min-w-0 border-b border-line px-5 py-4 last:border-b-0 lg:border-b-0 lg:border-l lg:first:border-l-0">
              <h3 className="eyebrow">{g.group}</h3>
              <dl className="mt-2 space-y-3 text-[13px]">
                {g.items.map((it, i) => (
                  <div key={i}>
                    <dt className="font-medium text-ink">{it.term}</dt>
                    <dd className="mt-0.5 leading-snug text-muted">{it.text}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </Card>
    </>
  );
}
