"use client";

import { Info } from "lucide-react";
import { useId, useState } from "react";

/**
 * A small "i" that explains a number. Hover or focus shows the text, Escape hides it.
 * The bubble is out of the layout while hidden, so it never widens the page on a phone.
 */
export function HelpTip({ text, label }: { text: string; label?: string }) {
  const id = useId();
  const [hidden, setHidden] = useState(false);
  return (
    <span
      className="group/tip relative inline-flex normal-case tracking-normal"
      onMouseLeave={() => setHidden(false)}
      onBlur={() => setHidden(false)}
      onKeyDown={(e) => {
        if (e.key === "Escape") setHidden(true);
      }}
    >
      <button type="button" className="-m-1.5 p-1.5 text-faint hover:text-ink" aria-label={label ? `About ${label}` : "More information"} aria-describedby={id}>
        <Info size={12} aria-hidden="true" />
      </button>
      <span
        id={id}
        role="tooltip"
        className={[
          "pointer-events-none z-40 hidden rounded-lg border border-line-strong bg-surface-2 px-3 py-2 font-sans text-xs font-normal leading-snug text-ink shadow-xl",
          // Phone: a strip near the bottom of the screen. From sm: a bubble under the icon.
          "max-sm:fixed max-sm:inset-x-4 max-sm:bottom-24 sm:absolute sm:left-1/2 sm:top-full sm:mt-1 sm:w-56 sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2",
          hidden ? "" : "group-hover/tip:block group-focus-within/tip:block",
        ].join(" ")}
      >
        {text}
      </span>
    </span>
  );
}
