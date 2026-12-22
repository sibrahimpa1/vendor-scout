"use client";

/**
 * An inline script that runs while the HTML is parsed (e.g. the theme, before first paint).
 * On the client it renders as text/plain, so React does not warn about a script tag
 * (the pattern from Next's "Preventing flash before hydration" guide).
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
