"use client";

import { BookOpen, ChevronRight, ClipboardList, FastForward, LayoutDashboard, Mic, Pause, PhoneCall, PhoneIncoming, PhoneOutgoing, Play, Route, Settings2, Undo2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { isLive, nextEventAt } from "@/lib/engine";
import { clockLen } from "@/lib/fmt";
import { tzAbbr } from "@/lib/geo";
import { formatDay, formatTime, formatWhen } from "@/lib/rules";
import { actions, useApp } from "@/lib/store";
import type { AppState } from "@/lib/types";
import { callSeconds } from "@/lib/view";
import { LogoMark, cx } from "./ui";

const NAV = [
  { href: "/", label: "How to use", short: "Guide", icon: BookOpen },
  { href: "/overview", label: "Overview", icon: LayoutDashboard },
  { href: "/runs", label: "Runs", icon: ClipboardList },
  { href: "/callbacks", label: "Callbacks", icon: Undo2 },
  { href: "/try", label: "Talk to it", icon: Mic },
  { href: "/plan", label: "Plan", icon: Route },
  { href: "/settings", label: "Settings", icon: Settings2, bar: false },
] as { href: string; label: string; short?: string; icon: typeof Mic; bar?: boolean }[];

/** Runs also own the pages of their vendors and calls. */
function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/runs") return path.startsWith("/runs") || path.startsWith("/vendors") || path.startsWith("/calls");
  return path.startsWith(href);
}

/** Open callbacks a person has to act on. */
function handoffs(s: AppState | null) {
  return s ? s.callbacks.filter((c) => c.status === "open" && c.kind === "handoff").length : 0;
}

function Nav({ s }: { s: AppState | null }) {
  const path = usePathname();
  const n = handoffs(s);
  return (
    <nav className="hidden flex-col gap-1 lg:flex" aria-label="Main">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = isActive(path, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "group relative mx-3 flex min-h-11 items-center gap-3 whitespace-nowrap rounded-xl px-2 text-sm transition-all duration-150",
              active ? "bg-accent-soft font-medium text-ink" : "text-muted hover:bg-surface-2 hover:text-ink",
            )}
          >
            <span
              className={cx(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-150",
                active ? "bg-accent-solid text-white shadow-[0_6px_16px_-6px_var(--accent-solid)]" : "bg-surface-2 text-faint group-hover:text-ink",
              )}
            >
              <Icon size={16} aria-hidden="true" />
            </span>
            {label}
            {href === "/callbacks" && n > 0 && (
              <span className="num ml-auto min-w-6 rounded-md bg-warn-soft px-1.5 py-0.5 text-center text-[11px] font-medium text-warn">
                <span aria-hidden="true">{n}</span>
                <span className="sr-only">, {n} for a person</span>
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

function TabBar({ s }: { s: AppState | null }) {
  const path = usePathname();
  const n = handoffs(s);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden" aria-label="Main">
      <div className="mx-auto grid max-w-lg grid-cols-6">
        {NAV.filter((n) => n.bar !== false).map(({ href, label, short, icon: Icon }) => {
          const active = isActive(path, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cx("relative flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] transition-colors duration-150", active ? "text-ink" : "text-faint hover:text-muted")}
            >
              {active && <span className="absolute inset-x-6 top-0 h-0.5 rounded-full bg-accent" />}
              <span className="relative">
                <Icon size={20} className={active ? "text-accent" : undefined} aria-hidden="true" />
                {href === "/callbacks" && n > 0 && <span className="num absolute -right-3 -top-1.5 min-w-4 rounded-full bg-warn-soft px-1 text-center text-[11px] leading-4 text-warn">{n}</span>}
              </span>
              {short ?? label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

/** The phone lines: who the agent is talking to right now. */
function Lines({ s }: { s: AppState }) {
  const live = s.calls.filter(isLive);
  const outbound = live.filter((c) => c.direction === "outbound").length;
  const next = nextEventAt(s);
  return (
    <div className="mx-4 mt-6 hidden rounded-2xl border border-line bg-surface-2/50 p-4 lg:block">
      <div className="flex items-center justify-between text-[11px] text-faint">
        <span>Lines in use</span>
        <span className="num">
          {outbound} of {s.settings.lines}
        </span>
      </div>
      <div className="mt-2 flex gap-1" aria-hidden="true">
        {Array.from({ length: s.settings.lines }, (_, i) => (
          <span key={i} className={cx("h-1.5 flex-1 rounded-full", i < outbound ? "bg-accent" : "bg-surface-3")} />
        ))}
      </div>
      {live.length > 0 ? (
        <ul className="mt-3 space-y-0.5">
          {live.map((c) => {
            const v = s.vendors.find((x) => x.id === c.vendorId)!;
            const Icon = c.direction === "inbound" ? PhoneIncoming : PhoneOutgoing;
            return (
              <li key={c.id}>
                <Link href={`/calls/${c.id}`} className="-mx-2 flex min-h-9 items-center gap-2 rounded-lg px-2 text-[13px] text-muted transition-colors hover:bg-surface-2 hover:text-ink">
                  <Icon size={13} className={c.direction === "inbound" ? "text-good" : "text-accent"} aria-label={c.direction === "inbound" ? "Incoming" : "Outgoing"} />
                  <span className="min-w-0 flex-1 truncate">{v.name}</span>
                  <span className="num text-[11px] text-faint">{c.shown === 0 ? "ringing" : clockLen(callSeconds(c, s.clock))}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-3 text-[12px] leading-snug text-faint">{next != null ? `No call on the line. Next: ${formatWhen(next, s.clock, "America/New_York")} ET.` : "No call on the line."}</p>
      )}
    </div>
  );
}

const SPEEDS = [1, 6, 20];

/** The demo clock: the time in the simulation and pause. Speed and skip sit behind a disclosure. */
function DemoClock({ s, compact = false }: { s: AppState; compact?: boolean }) {
  const tz = "America/New_York";
  const waiting = nextEventAt(s) != null;
  if (compact)
    return (
      <button
        type="button"
        onClick={() => actions.setPaused(!s.paused)}
        aria-label={s.paused ? "Resume the demo clock" : "Pause the demo clock"}
        className="flex h-11 items-center gap-1.5 rounded-xl px-2 text-[11px] text-faint transition-colors hover:bg-surface-2 hover:text-ink"
      >
        {s.paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}
        <span className="num whitespace-nowrap">{formatTime(s.clock, tz)}</span>
      </button>
    );
  const speedLabel = (x: number) => (x === 1 ? "Real time" : `${x}×`);
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] text-faint">Simulated time</div>
          <div className="num whitespace-nowrap text-sm font-medium text-ink">
            {formatDay(s.clock, tz).split(",")[0]} {formatTime(s.clock, tz)} <span className="text-[11px] font-normal text-faint">{tzAbbr(tz, s.clock)}</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => actions.setPaused(!s.paused)}
          title={s.paused ? "Resume the simulation" : "Pause the simulation"}
          aria-label={s.paused ? "Resume the demo clock" : "Pause the demo clock"}
          className={cx(
            "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors",
            s.paused ? "border-transparent bg-accent-solid text-white" : "border-line text-faint hover:border-line-strong hover:text-ink",
          )}
        >
          {s.paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
        </button>
      </div>
      <details className="group mt-1.5">
        <summary className="flex min-h-8 cursor-pointer list-none items-center gap-1 text-[11px] text-faint transition-colors hover:text-ink [&::-webkit-details-marker]:hidden">
          <ChevronRight size={12} className="transition-transform duration-150 group-open:rotate-90" aria-hidden="true" />
          Speed: {speedLabel(s.speed)}
        </summary>
        <div role="group" aria-label="How fast the simulated calls play" className="mt-1 grid grid-cols-3 gap-0.5 rounded-xl border border-line bg-surface p-1">
          {SPEEDS.map((x) => (
            <button
              key={x}
              type="button"
              aria-pressed={s.speed === x}
              onClick={() => actions.setSpeed(x)}
              className={cx("num min-h-8 cursor-pointer rounded-lg text-xs transition-colors duration-150", s.speed === x ? "bg-surface-3 text-ink" : "text-faint hover:text-ink")}
            >
              {speedLabel(x)}
              {x !== 1 && <span className="sr-only"> faster</span>}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => actions.skip()}
          disabled={!waiting}
          className="mt-2 flex min-h-8 w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-line text-[11px] text-muted transition-colors hover:border-line-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
        >
          <FastForward size={12} aria-hidden="true" /> Skip to the next call
        </button>
      </details>
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const s = useApp();
  const path = usePathname();
  const live = s ? s.calls.filter(isLive).length : 0;
  return (
    <div className="min-h-screen lg:flex">
      <a href="#main" className="sr-only z-[60] rounded-lg bg-accent-solid px-4 py-2 text-sm font-medium text-white focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>
      <aside className="sidebar sticky top-0 z-20 border-b border-line bg-bg/85 backdrop-blur lg:h-screen lg:w-[264px] lg:shrink-0 lg:overflow-y-auto lg:border-b-0 lg:border-r lg:bg-panel lg:backdrop-blur-none">
        <div className="flex h-full flex-col lg:h-auto lg:min-h-full">
          <div className="flex items-center justify-between pr-3 lg:pr-0">
            <Link href="/" aria-label="Vendor Scout, first screen" className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-5 lg:pb-5 lg:pt-6">
              <span className="hero-card flex h-10 w-10 shrink-0 items-center justify-center !rounded-xl text-white">
                <LogoMark size={20} />
              </span>
              <div className="leading-tight max-[379px]:hidden">
                <div className="display whitespace-nowrap text-[17px] text-ink">Vendor Scout</div>
                <div className="hidden whitespace-nowrap text-[11px] text-faint sm:block">Voice agent for sourcing</div>
              </div>
            </Link>
            <div className="flex items-center gap-1 lg:hidden">
              <span className="rounded-full bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-muted" title="The vendors are invented and the calls are simulated. No real number is dialled.">
                Demo
              </span>
              {live > 0 && (
                <span className="flex items-center gap-1.5 px-1 text-[11px] text-muted max-[429px]:hidden">
                  <span className="live-dot" />
                  <span className="num">{live}</span>
                  <span className="sr-only">calls on the line</span>
                </span>
              )}
              {s && <DemoClock s={s} compact />}
              <Link href="/settings" aria-label="Settings" aria-current={path.startsWith("/settings") ? "page" : undefined} className="flex h-11 w-9 items-center justify-center rounded-xl text-faint transition-colors hover:bg-surface-2 hover:text-ink">
                <Settings2 size={17} aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="eyebrow mb-2 mt-2 hidden px-6 lg:block">Menu</div>
          <Nav s={s} />
          {s && <Lines s={s} />}
          <div className="mt-auto hidden p-4 pt-6 lg:block">
            <div className="rounded-2xl border border-line bg-surface-2/50 p-4">
              {s ? <DemoClock s={s} /> : <div className="h-[76px]" />}
              <p className="mt-3 flex items-start gap-2 text-[11px] leading-snug text-faint">
                <PhoneCall size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
                Demo. The vendors are invented and their calls are simulated, on the demo&rsquo;s own clock. No real number is dialled.
              </p>
            </div>
          </div>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-6 focus:outline-none sm:px-6 lg:px-10 lg:pb-16 lg:pt-12">
        <div className="mx-auto max-w-[1360px]">{children}</div>
      </main>
      <TabBar s={s} />
    </div>
  );
}

/** Shown until the demo state has loaded in this browser: the shape of an intro card and two blocks. */
export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading" className="motion-safe:animate-pulse">
      <div className="card mb-5 h-[216px] max-lg:h-[260px]">
        <div className="space-y-3 p-6">
          <div className="h-6 w-40 rounded-full bg-surface-3" />
          <div className="h-8 w-56 rounded-lg bg-surface-3" />
          <div className="h-4 w-full max-w-md rounded bg-surface-2" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <div className="card h-72 lg:col-span-2" />
        <div className="card h-72 lg:col-span-3" />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}
