import { SearchX } from "lucide-react";
import Link from "next/link";
import { secondaryButton } from "@/components/ui";

/** Any unknown URL: themed instead of the stock Next 404. */
export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg px-4">
      <section className="card w-full max-w-xl px-6 py-10 text-center">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-accent-soft text-accent" aria-hidden="true">
          <SearchX size={20} />
        </span>
        <h1 className="display mt-4 text-[28px] leading-tight text-ink">Page not found</h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted">This page does not exist, or the link is wrong.</p>
        <div className="mt-6 flex justify-center">
          <Link href="/overview" className={secondaryButton}>
            Back to Overview
          </Link>
        </div>
      </section>
    </main>
  );
}
