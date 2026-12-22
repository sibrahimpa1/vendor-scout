"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cx } from "./ui";

type Choice = "system" | "light" | "dark";
const KEY = "theme";

/** Runs in <head> before first paint so the page never flashes the wrong theme. */
export const themeScript = `(function(){try{var c=localStorage.getItem("${KEY}")||"system";var d=c==="dark"||(c==="system"&&!matchMedia("(prefers-color-scheme: light)").matches);document.documentElement.dataset.theme=d?"dark":"light";}catch(e){document.documentElement.dataset.theme="dark";}})();`;

/** Browser chrome colour per theme: the same as --bg in globals.css. */
const THEME_COLOR = { dark: "#0b0a13", light: "#f7f3ec" };

/** The saved choice. Storage can be blocked (private mode, a strict setting): then it follows the device. */
function saved(): Choice {
  try {
    const c = localStorage.getItem(KEY);
    return c === "light" || c === "dark" ? c : "system";
  } catch {
    return "system";
  }
}

function apply(choice: Choice) {
  const dark = choice === "dark" || (choice === "system" && !matchMedia("(prefers-color-scheme: light)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  // Follow the chosen theme, not only the device setting.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", THEME_COLOR[dark ? "dark" : "light"]));
}

const OPTIONS: { value: Choice; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Auto", icon: Monitor },
];

function subscribe(cb: () => void) {
  const mq = matchMedia("(prefers-color-scheme: light)");
  const onSystem = () => {
    if (saved() === "system") apply("system");
    cb();
  };
  mq.addEventListener("change", onSystem);
  window.addEventListener("themechange", cb);
  // Turn on colour transitions only after the first paint, and match the browser chrome to the theme.
  requestAnimationFrame(() => {
    document.documentElement.classList.add("theme-ready");
    apply(saved());
  });
  return () => {
    mq.removeEventListener("change", onSystem);
    window.removeEventListener("themechange", cb);
  };
}
const snapshot = () => `${saved()}|${document.documentElement.dataset.theme === "light" ? "light" : "dark"}`;
const serverSnapshot = () => "system|dark";

/** Light / dark / follow the device. Saved in this browser only. */
export function ThemeToggle({ compact = false, iconsOnly = false }: { compact?: boolean; iconsOnly?: boolean }) {
  const [choice, resolved] = useSyncExternalStore(subscribe, snapshot, serverSnapshot).split("|") as [Choice, "light" | "dark"];
  const dark = resolved === "dark";

  const pick = (c: Choice) => {
    try {
      localStorage.setItem(KEY, c);
    } catch {
      // Not saved: the choice still holds for this visit.
    }
    apply(c);
    window.dispatchEvent(new Event("themechange"));
  };

  if (compact) {
    // One button that flips between light and dark, for the phone header.
    return (
      <button
        type="button"
        onClick={() => pick(dark ? "light" : "dark")}
        aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-faint transition-colors hover:bg-surface-2 hover:text-ink"
      >
        {dark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
      </button>
    );
  }

  return (
    <div role="group" aria-label="Theme" className={cx("grid grid-cols-3 gap-0.5 rounded-xl border border-line bg-surface p-1", iconsOnly && "w-[120px]")}>
      {OPTIONS.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-pressed={choice === value}
          aria-label={value === "system" ? "Auto (follow the device)" : `${label} theme`}
          title={label}
          onClick={() => pick(value)}
          className={cx(
            "flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs transition-colors duration-150",
            choice === value ? "bg-surface-3 text-ink" : "text-faint hover:text-ink",
          )}
        >
          <Icon size={13} aria-hidden="true" />
          {!iconsOnly && label}
        </button>
      ))}
    </div>
  );
}
