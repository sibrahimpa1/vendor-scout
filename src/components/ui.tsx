import { ArrowDownRight, ArrowUpRight, ChevronDown, ExternalLink as ExternalIcon, Minus, PhoneCall } from "lucide-react";
import type { ReactNode } from "react";
import { HelpTip } from "./help-tip";

export { HelpTip };

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

/** One number in a page header's stats strip, with a short status pill. */
export function HeaderStat({ label, value, pill, tone = "neutral", help }: { label: string; value: ReactNode; pill?: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" | "accent"; help?: string }) {
  return (
    <div className="min-w-0 px-3 first:pl-0 sm:px-5 sm:first:pl-5">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        {label}
        {help && <HelpTip text={help} label={label} />}
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="display text-[26px] leading-none text-ink sm:text-[30px]">{value}</span>
        {pill != null && <Pill tone={tone}>{pill}</Pill>}
      </div>
    </div>
  );
}

/**
 * The intro at the top of every page in the sidebar: label, title, one-line summary,
 * the page's key numbers, and a short "How to use" list. Same height on every page.
 */
export function PageIntro({
  eyebrow,
  icon,
  title,
  intro,
  steps,
  stats,
}: {
  eyebrow: string;
  icon: ReactNode;
  title: string;
  intro: ReactNode;
  steps: ReactNode[];
  stats?: ReactNode;
}) {
  return (
    <header className="card rise mb-5 lg:min-h-[216px]">
      <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-4 p-5 pb-4 sm:p-6 sm:pb-5">
        <div className="min-w-0 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent">
            <span className="[&>svg]:h-3.5 [&>svg]:w-3.5" aria-hidden="true">{icon}</span>
            {eyebrow}
          </div>
          <h1 className="display mt-3 text-[28px] leading-tight text-ink">{title}</h1>
          <p className="mt-1 text-sm leading-relaxed text-muted">{intro}</p>
        </div>
        {stats && <div className="grid w-full grid-cols-3 gap-2 sm:w-auto sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none sm:gap-2.5 max-sm:[&:has(>:nth-child(4))]:grid-cols-2">{stats}</div>}
      </div>
      {/* Phone and tablet: the steps fold away so the page content starts on the first screen. */}
      <details className="group/how border-t border-line lg:hidden">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink sm:px-6 [&::-webkit-details-marker]:hidden">
          How to use
          <ChevronDown size={14} className="text-faint transition-transform group-open/how:rotate-180" aria-hidden="true" />
        </summary>
        <div className="px-5 pb-4 sm:px-6">
          <Steps steps={steps} />
        </div>
      </details>
      <div className="hidden gap-8 border-t border-line px-6 py-4 lg:flex lg:items-start">
        <div className="w-24 shrink-0 pt-px text-[11px] font-semibold uppercase tracking-[0.06em] text-ink">How to use</div>
        <Steps steps={steps} />
      </div>
    </header>
  );
}

function Steps({ steps }: { steps: ReactNode[] }) {
  return (
    <ol className="grid flex-1 gap-x-8 gap-y-2 sm:grid-cols-3">
      {steps.map((step, i) => (
        <li key={i} className="flex gap-2.5 text-[13px] leading-snug text-muted">
          <span className="num mt-px flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold text-accent">{i + 1}</span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

/** Filters and date range under a page intro, always in the same place. */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div className="rise mb-4 flex flex-wrap items-center gap-2">{children}</div>;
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

export function PageHeader({ eyebrow, title, sub, right }: { eyebrow?: string; title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="rise mb-8 flex flex-wrap items-end justify-between gap-5">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
        <h1 className="display text-[28px] leading-tight text-ink">{title}</h1>
        {sub && <p className="mt-3 max-w-2xl text-sm text-muted">{sub}</p>}
      </div>
      {right}
    </header>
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

export function Kpi({
  label,
  value,
  suffix,
  hint,
  delta,
  invertDelta,
  deltaContext,
  tone = "neutral",
  icon,
  spark,
  help,
  className,
}: {
  label: string;
  /** One plain sentence on what the number means, shown on hover and read by screen readers. */
  help?: string;
  value: ReactNode;
  suffix?: ReactNode;
  hint?: ReactNode;
  delta?: number | null;
  invertDelta?: boolean;
  /** What the change compares with, e.g. "the same days last week". */
  deltaContext?: string;
  tone?: Tone;
  icon?: ReactNode;
  spark?: number[];
  className?: string;
}) {
  return (
    <div className={cx("card flex flex-col justify-between gap-4 p-4 sm:p-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow inline-flex items-center gap-1.5">
          {label}
          {help && <HelpTip text={help} label={label} />}
        </span>
        {icon && <span className="text-faint">{icon}</span>}
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className={cx("display text-[32px] leading-none sm:text-[36px]", TONE_TEXT[tone])}>
            {value}
            {suffix && <span className="ml-1 font-sans text-base text-muted">{suffix}</span>}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
            {delta !== undefined && <Delta value={delta} invert={invertDelta} context={deltaContext} />}
            {hint}
          </div>
        </div>
        {spark && spark.length > 1 && (
          <span className="hidden shrink-0 sm:block">
            <Sparkline values={spark} tone={tone === "bad" ? "bad" : "accent"} />
          </span>
        )}
      </div>
    </div>
  );
}

/** A change chip with an arrow, so the direction never depends on colour alone. */
export function Delta({ value, invert = false, context }: { value: number | null; invert?: boolean; context?: string }) {
  const vs = context ? ` vs ${context}` : "";
  if (value == null)
    return (
      <span className="rounded-full bg-surface-3 px-1.5 py-0.5 text-[11px] text-muted" title={context ? `Nothing to compare with (${context})` : undefined}>
        new
      </span>
    );
  const flat = Math.abs(value) < 0.005;
  const up = value > 0;
  const good = invert ? !up : up;
  const cls = flat ? "bg-surface-3 text-muted" : good ? "bg-good-soft text-good" : "bg-bad-soft text-bad";
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const n = `${Math.abs(Math.round(value * 100))}%`;
  const said = flat ? `No change${vs}` : `${up ? "Up" : "Down"} ${n}${vs}`;
  return (
    <span className={cx("num inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium", cls)} title={said}>
      <Icon size={12} aria-hidden="true" />
      <span aria-hidden="true">{flat ? "0%" : n}</span>
      <span className="sr-only">{said}</span>
    </span>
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

export function Sparkline({
  values,
  tone = "accent",
  width = 96,
  height = 36,
  fit = false,
}: {
  values: number[];
  tone?: "accent" | "bad" | "good";
  width?: number;
  height?: number;
  /** Scale to the values' own range instead of 0..max, for small moves such as a TrustScore. */
  fit?: boolean;
}) {
  let lo = fit ? Math.min(...values) : 0;
  let hi = fit ? Math.max(...values) : Math.max(1, ...values);
  if (hi - lo < 1e-9) {
    lo -= 1;
    hi += 1;
  }
  const step = width / Math.max(1, values.length - 1);
  const pts = values.map((v, i) => [i * step, height - 3 - ((v - lo) / (hi - lo)) * (height - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const color = { accent: "var(--accent)", bad: "var(--bad)", good: "var(--good)" }[tone];
  const id = `sp-${tone}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: color }} stopOpacity="0.35" />
          <stop offset="1" style={{ stopColor: color }} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${width},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.5" fill={color} />
    </svg>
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

export function Avatar({ name, size = 28 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center rounded-full border border-line-strong bg-surface-3 text-[11px] font-medium text-muted"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

/** Position in a ranking. The top three are highlighted only when they have a result (`scored`). */
export function Rank({ n, scored = true }: { n: number; scored?: boolean }) {
  const top = n <= 3 && scored;
  return (
    <span
      className={cx(
        "num inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px]",
        top && n === 1 ? "bg-accent-solid text-white" : top ? "border border-accent/50 text-accent" : "text-faint",
      )}
    >
      {n}
    </span>
  );
}

export function ExternalLink({ href, children }: { href: string | null; children: ReactNode }) {
  if (!href) return <span className="text-faint">—</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer noopener"
      className="-my-1.5 inline-flex min-h-8 items-center gap-1 py-1.5 text-muted transition-colors hover:text-accent"
    >
      {children}
      <ExternalIcon size={11} aria-hidden="true" />
    </a>
  );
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

export function pct(n: number | null, digits = 0): string {
  return n == null ? "—" : `${(n * 100).toFixed(digits)}%`;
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
