"use client";

import { Ban, Bot, Clock, PlugZap, RotateCcw, Settings2, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { PageSkeleton } from "@/components/shell";
import { Card, CardHeader, Empty, PageIntro, Pill, ghostButton, secondaryButton } from "@/components/ui";
import { ago } from "@/lib/fmt";
import { hourLabel } from "@/lib/rules";
import { actions, useApp } from "@/lib/store";
import type { Settings } from "@/lib/types";

function Row({ label, help, children, htmlFor }: { label: string; help: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="grid grid-cols-1 items-center gap-x-6 gap-y-2 border-t border-line px-5 py-4 first:border-t-0 sm:grid-cols-[1fr_minmax(200px,260px)]">
      <div>
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink">
          {label}
        </label>
        <p className="mt-0.5 text-xs leading-snug text-muted">{help}</p>
      </div>
      <div>{children}</div>
    </div>
  );
}

function Toggle({ id, checked, onChange, label }: { id: string; checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-center justify-end gap-2.5 text-xs text-muted">
      {checked ? "On" : "Off"}
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-label={label} className="peer sr-only" />
      <span className="relative h-6 w-11 rounded-full bg-surface-3 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-accent-solid peer-checked:after:translate-x-5 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" />
    </label>
  );
}

const HOURS = Array.from({ length: 15 }, (_, i) => i + 6);

interface Integration {
  key: string;
  name: string;
  role: string;
  connected: boolean;
}

export function SettingsView() {
  const s = useApp();
  const [integrations, setIntegrations] = useState<Integration[] | null>(null);
  useEffect(() => {
    fetch("/api/status")
      .then((r) => r.json())
      .then((d: { integrations: Integration[] }) => setIntegrations(d.integrations))
      .catch(() => setIntegrations([]));
  }, []);
  if (!s) return <PageSkeleton />;
  const st = s.settings;
  const set = (patch: Partial<Settings>) => actions.settings(patch);

  return (
    <>
      <PageIntro
        eyebrow="Settings"
        icon={<Settings2 />}
        title="Rules the agent cannot break"
        intro="These are checked in code before every dial, not left to the model: when a vendor may be called, how often, what the agent must say, and who is never called again."
        steps={[
          <>
            <b className="font-medium text-ink">Calling hours</b> are read in the vendor&apos;s own timezone, so a West Coast shop is not called at 5 in the morning.
          </>,
          <>
            <b className="font-medium text-ink">Attempts and lines</b> cap how hard the agent tries and how many calls run at once.
          </>,
          <>
            A vendor who says <b className="font-medium text-ink">do not call</b> goes on a list that blocks every later run.
          </>,
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card className="rise">
            <CardHeader title="When and how often" icon={<Clock />} />
            <div className="border-t border-line">
              <Row label="Calling hours" help="Local time of the vendor being called. Calls outside the window wait for it.">
                <div className="flex items-center gap-2">
                  <select aria-label="Calling hours start" value={st.windowStart} onChange={(e) => set({ windowStart: Math.min(Number(e.target.value), st.windowEnd - 1) })} className="field">
                    {HOURS.map((h) => (
                      <option key={h} value={h}>
                        {hourLabel(h)}
                      </option>
                    ))}
                  </select>
                  <span className="text-xs text-faint">to</span>
                  <select aria-label="Calling hours end" value={st.windowEnd} onChange={(e) => set({ windowEnd: Math.max(Number(e.target.value), st.windowStart + 1) })} className="field">
                    {HOURS.map((h) => (
                      <option key={h} value={h}>
                        {hourLabel(h)}
                      </option>
                    ))}
                  </select>
                </div>
              </Row>
              <Row label="Weekdays only" help="No calls on Saturday or Sunday." htmlFor="weekdays">
                <Toggle id="weekdays" checked={st.weekdaysOnly} onChange={(v) => set({ weekdaysOnly: v })} label="Weekdays only" />
              </Row>
              <Row label="Attempts per vendor" help="After the last attempt the vendor is marked unreachable and shown to a person." htmlFor="attempts">
                <select id="attempts" value={st.maxAttempts} onChange={(e) => set({ maxAttempts: Number(e.target.value) })} className="field">
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Row>
              <Row label="Wait between attempts" help="How long the agent waits before it tries a vendor again." htmlFor="gap">
                <select id="gap" value={st.retryGapMin} onChange={(e) => set({ retryGapMin: Number(e.target.value) })} className="field">
                  {[30, 45, 60, 120, 240].map((n) => (
                    <option key={n} value={n}>
                      {n < 60 ? `${n} minutes` : `${n / 60} ${n === 60 ? "hour" : "hours"}`}
                    </option>
                  ))}
                </select>
              </Row>
              <Row label="Calls at the same time" help="Outgoing lines. A vendor ringing back is answered even when all lines are busy." htmlFor="lines">
                <select id="lines" value={st.lines} onChange={(e) => set({ lines: Number(e.target.value) })} className="field">
                  {[1, 2, 3, 5, 8].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </Row>
            </div>
          </Card>

          <Card className="rise">
            <CardHeader title="What the agent says" icon={<Bot />} />
            <div className="border-t border-line">
              <Row label="Company name" help="Who the agent says it is calling for." htmlFor="company">
                <input id="company" value={st.company} onChange={(e) => set({ company: e.target.value })} className="field" />
              </Row>
              <Row label="Agent name" help="The name it gives at the start of a call." htmlFor="agent">
                <input id="agent" value={st.agentName} onChange={(e) => set({ agentName: e.target.value })} className="field" />
              </Row>
              <Row label="Callback number" help="Left on voicemail. Calls to it are answered by the agent." htmlFor="number">
                <input id="number" value={st.callbackNumber} onChange={(e) => set({ callbackNumber: e.target.value })} className="field num" />
              </Row>
              <Row label="Say it is an AI assistant" help="The agent introduces itself as an AI in its first sentence, and confirms it when asked." htmlFor="disclose">
                <Toggle id="disclose" checked={st.discloseAi} onChange={(v) => set({ discloseAi: v })} label="Say it is an AI assistant" />
              </Row>
              <Row label="Recording notice" help="The agent says the call may be recorded before any question." htmlFor="rec">
                <Toggle id="rec" checked={st.recordingNotice} onChange={(v) => set({ recordingNotice: v })} label="Recording notice" />
              </Row>
              <Row label="Leave a voicemail" help="With the callback number and a reference that ties a call back to its run." htmlFor="vm">
                <Toggle id="vm" checked={st.leaveVoicemail} onChange={(v) => set({ leaveVoicemail: v })} label="Leave a voicemail" />
              </Row>
            </div>
            <p className="flex items-start gap-2 border-t border-line px-5 py-3 text-xs leading-snug text-faint">
              <ShieldCheck size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
              Changes apply to calls that start after the change. Disclosure and recording rules differ by US state: confirm them with counsel before the first live calls.
            </p>
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <Card className="rise">
            <CardHeader title="Do not call" icon={<Ban />} eyebrow={`${s.dnc.length} on the list`} />
            {s.dnc.length ? (
              <ul className="border-t border-line">
                {s.dnc.map((d) => (
                  <li key={d.phone} className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-b-0">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] text-ink">{d.name}</div>
                      <div className="num text-[11px] text-faint">
                        {d.phone} · added {ago(d.at, s.clock)}
                      </div>
                    </div>
                    <button type="button" onClick={() => actions.removeDnc(d.phone)} className={ghostButton} aria-label={`Remove ${d.name} from the do-not-call list`}>
                      <Trash2 size={13} aria-hidden="true" /> Remove
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty>No number is blocked. A vendor who asks not to be called is added here by the agent.</Empty>
            )}
          </Card>

          <Card className="rise">
            <CardHeader title="Connections" icon={<PlugZap />} eyebrow="What a live build plugs into" />
            <ul className="border-t border-line">
              {(integrations ?? []).map((i) => (
                <li key={i.key} className="flex items-center justify-between gap-3 border-b border-line px-5 py-3 last:border-b-0">
                  <div className="min-w-0">
                    <div className="text-[13px] text-ink">{i.name}</div>
                    <div className="text-xs leading-snug text-muted">{i.role}</div>
                  </div>
                  <Pill tone={i.connected ? "good" : "neutral"}>{i.connected ? "Key set" : "Demo"}</Pill>
                </li>
              ))}
              {integrations == null && <li className="px-5 py-6 text-center text-sm text-faint">Checking…</li>}
            </ul>
            <p className="border-t border-line px-5 py-3 text-xs leading-snug text-faint">This demo runs without keys: search and calls are simulated. With keys on the server the same screens run on real searches and real calls.</p>
          </Card>

          <Card className="rise">
            <CardHeader title="Demo data" icon={<RotateCcw />} />
            <div className="px-5 pb-5">
              <p className="text-[13px] leading-snug text-muted">Everything you see is kept in this browser only. Start again from the first screen: one finished run and one run in progress.</p>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm("Start the demo again? Runs you created in this browser are removed.")) actions.reset();
                }}
                className={secondaryButton + " mt-3"}
              >
                <RotateCcw size={13} aria-hidden="true" /> Start the demo again
              </button>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
