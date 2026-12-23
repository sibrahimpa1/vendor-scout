"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { primaryButton, secondaryButton } from "@/components/ui";
import { actions } from "@/lib/store";

/**
 * Shown when a page fails to draw. The usual cause in this demo is saved data the page cannot
 * read, so the way out is to clear it and start from the first screen.
 */
export default function PageError({ retry }: { error: unknown; retry: () => void }) {
  const router = useRouter();
  const startAgain = () => {
    actions.reset();
    router.push("/overview");
    retry();
  };
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4">
      <section className="card w-full max-w-xl px-6 py-10 text-center">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-warn-soft text-warn" aria-hidden="true">
          <TriangleAlert size={20} />
        </span>
        <h1 className="display mt-4 text-[28px] leading-tight text-ink">This page could not be shown</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">Try again. If it stays like this, start the demo again: that clears the demo data saved in this browser.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => retry()} className={primaryButton}>
            <RotateCcw size={15} aria-hidden="true" /> Try again
          </button>
          <button type="button" onClick={startAgain} className={secondaryButton}>
            Start the demo again
          </button>
        </div>
      </section>
    </main>
  );
}
