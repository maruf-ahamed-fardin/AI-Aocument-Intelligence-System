"use client";

import Link from "next/link";
import { buttonClass, Card } from "@/components/ui";
import { Icon } from "@/components/Icon";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg py-16">
      <Card>
        <div className="space-y-4 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-red-50 text-red-600 ring-1 ring-inset ring-red-200">
            <Icon name="alert" size={22} />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-xl font-bold text-ink-900">Something went wrong</h1>
            <p className="text-sm text-ink-500">
              {error.message || "An unexpected error occurred while rendering this page."}
            </p>
            {error.digest && (
              <p className="font-mono text-xs text-ink-400">Reference: {error.digest}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <button type="button" onClick={reset} className={buttonClass("primary")}>
              Try again
            </button>
            <Link href="/" className={buttonClass("secondary")}>
              Back to documents
            </Link>
          </div>
        </div>
      </Card>
    </div>
  );
}
