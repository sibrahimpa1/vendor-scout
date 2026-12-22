import { PhoneCall } from "lucide-react";
import type { ReactNode } from "react";
import { HelpTip } from "./help-tip";

export { HelpTip };

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/** The top of a page: title, one line on what the page is for, its key numbers, and one action. */
export function PageIntro({ title, intro, stats, action, children }: { title: string; intro: ReactNode; stats?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <header className="card rise mb-5">
      <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4 p-5 sm:p-6">
        <div className="min-w-0 max-w-2xl">
          <h1 className="display text-[28px] leading-tight text-ink">{title}</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted">{intro}</p>
          {action && <div className="mt-4">{action}</div>}
        </div>
        {stats && <div className="grid w-full grid-cols-3 gap-2 sm:w-auto sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none sm:gap-2.5 max-sm:[&:has(>:nth-child(4))]:grid-cols-2">{stats}</div>}
      </div>
      {children && <div className="border-t border-line">{children}</div>}
    </header>
  );
}

/** A small number inside a page intro, e.g. "Critical 1". */
export function IntroStat({
  label,
  value,
  pill,
  tone = "neutral",
  valueTone = "neutral",
  help,
  note,
}: {
  label: string;
  value: ReactNode;
  pill?: ReactNode;
  /** A short line under the number, e.g. what a change is compared with. */
  note?: ReactNode;
  /** Colour of the pill. */
  tone?: "neutral" | "good" | "warn" | "bad" | "accent";
  /** Colour of the number itself; ink unless it is the warning. */
  valueTone?: "neutral" | "warn" | "bad";
  help?: string;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface-2/60 px-3 py-3 sm:min-w-[104px] sm:px-4">
      <div className="flex min-w-0 items-center gap-1.5 text-xs text-muted">
        <span className="truncate whitespace-nowrap">{label}</span>
        {help && <HelpTip text={help} label={label} />}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={cx("display text-2xl leading-none", valueTone === "bad" ? "text-bad" : valueTone === "warn" ? "text-warn" : "text-ink")}>{value}</span>
        {pill != null && <Pill tone={tone}>{pill}</Pill>}
      </div>
      {note && <div className="mt-1.5 text-[11px] leading-tight text-faint">{note}</div>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={cx("card", className)}>{children}</section>;
}

/** The one card header style: the title in a chip (with an icon when given) and a short note beside it. */
export function CardHeader({ title, eyebrow, right, icon }: { title: ReactNode; eyebrow?: ReactNode; right?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 pb-3 pt-5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h2 className={cx("chip", !icon && "!pl-3")}>
          {icon && <span className="chip-icon" aria-hidden="true">{icon}</span>}
          {title}
        </h2>
        {eyebrow && <span className="text-xs text-faint">{eyebrow}</span>}
      </div>
      {right}
    </div>
  );
}

/** The one secondary button / link look (outline on a soft fill). */
export const secondaryButton =
  "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-line-strong bg-surface-2 px-3 text-xs text-ink transition-colors hover:border-accent/60 hover:text-accent";

type Tone = "neutral" | "good" | "warn" | "bad" | "accent";
const TONE_TEXT: Record<Tone, string> = { neutral: "text-ink", good: "text-good", warn: "text-warn", bad: "text-bad", accent: "accent-text" };

export function Kpi({ label, value, hint, tone = "neutral", help, className }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone; /** One plain sentence on what the number means. */ help?: string; className?: string }) {
  return (
    <div className={cx("card flex flex-col justify-between gap-4 p-4 sm:p-5", className)}>
      <span className="eyebrow inline-flex items-center gap-1.5">
        {label}
        {help && <HelpTip text={help} label={label} />}
      </span>
      <div className="min-w-0">
        <div className={cx("display text-[32px] leading-none sm:text-[36px]", TONE_TEXT[tone])}>{value}</div>
        {hint && <div className="mt-2 text-xs text-muted">{hint}</div>}
      </div>
    </div>
  );
}

/** Bullet bar: fill toward a target, accent when on pace, amber when behind. */
export function Bar({ value, max = 1, tone = "accent", label }: { value: number | null; max?: number; tone?: "accent" | "good" | "warn" | "bad"; label?: string }) {
  const pct = value == null ? 0 : Math.max(0, Math.min(1, value / max)) * 100;
  const fill = {
    accent: "bg-gradient-to-r from-accent-deep to-accent-bright",
    good: "bg-good",
    warn: "bg-warn",
    bad: "bg-bad",
  }[tone];
  return (
    <div
      className="relative h-1.5 w-full min-w-16 overflow-hidden rounded-full bg-surface-3"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={cx("grow-x h-full rounded-full", fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Ring({ value, size = 132, stroke = 10, children }: { value: number | null; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value ?? 0));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <defs>
          <linearGradient id="ring-accent" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: "var(--accent-bright)" }} />
            <stop offset="1" style={{ stopColor: "var(--accent-deep)" }} />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#ring-accent)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * v} ${c}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

export function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" | "accent" }) {
  const cls = {
    neutral: "bg-surface-3 text-muted",
    good: "bg-good-soft text-good",
    warn: "bg-warn-soft text-warn",
    bad: "bg-bad-soft text-bad",
    accent: "bg-accent-soft text-accent",
  }[tone];
  return <span className={cx("inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium", cls)}>{children}</span>;
}

export function Th({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) {
  return (
    <th scope="col" className={cx("eyebrow whitespace-nowrap px-3 py-2.5 font-normal first:pl-5 last:pr-5", right ? "text-right" : "text-left", className)}>
      {children}
    </th>
  );
}

export function Td({ children, right, className }: { children?: ReactNode; right?: boolean; className?: string }) {
  return <td className={cx("px-3 py-3 first:pl-5 last:pr-5", right && "text-right", className)}>{children}</td>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-faint">{children}</p>;
}

/** The app mark: a handset with a call going out, in the current text colour. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return <PhoneCall size={size} strokeWidth={1.8} aria-hidden="true" />;
}

/** The one primary button look: solid accent, white text. */
export const primaryButton =
  "inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-xl bg-accent-solid px-4 text-sm font-medium text-white shadow-[0_8px_20px_-10px_var(--accent-solid)] transition-[filter,transform] hover:brightness-110 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50";

/** A quiet button for a row action. */
export const ghostButton =
  "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs text-muted transition-colors hover:bg-surface-2 hover:text-ink";

/** A row of choices where one is on, e.g. the tabs of a run. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: ReactNode; count?: number }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="num inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full border border-line bg-surface p-1 text-xs">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cx(
            "inline-flex min-h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-3 transition-colors duration-150 max-lg:min-h-10",
            o.value === value ? "bg-accent-solid text-white" : "text-muted hover:bg-surface-3 hover:text-ink",
          )}
        >
          {o.label}
          {o.count != null && <span className={cx("rounded-full px-1.5 text-[11px]", o.value === value ? "bg-white/20" : "bg-surface-3")}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}
