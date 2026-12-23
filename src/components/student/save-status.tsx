import { Check, CloudOff } from "lucide-react";
import { Alert, Button, buttonClasses, Spinner } from "@/components/ui";
import type { DraftSnapshot } from "./draft-saver";
import { LocalTime } from "./local-time";

/** One quiet line about whether the student's work is safe. */
export function SaveStatus({ draft, onRetry }: { draft: DraftSnapshot; onRetry: () => void }) {
  const { status, savedAt } = draft;
  return (
    <span className="inline-flex min-h-6 items-center gap-1.5 whitespace-nowrap" data-save-status={status}>
      {status === "idle" ? "Saves as you go" : null}
      {status === "pending" || status === "saving" ? (
        <>
          <Spinner className="!h-3 !w-3" label="Saving" /> <span aria-hidden="true">Saving…</span>
        </>
      ) : null}
      {status === "slow" ? "Still saving. Is your connection working?" : null}
      {status === "saved" && savedAt ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> <span>Saved <LocalTime iso={savedAt} format="recent" /></span>
        </>
      ) : null}
      {status === "offline" ? (
        <>
          <CloudOff className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
          <span className="font-medium text-amber-800">Could not save. Retrying…</span>
          <button type="button" onClick={onRetry} className="rounded font-medium text-brand-700 underline">
            Try now
          </button>
        </>
      ) : null}
      {status === "refused" ? <span className="font-medium text-red-700">Not saved</span> : null}
      <span role="status" className="sr-only">
        {status === "offline" ? "Your answers could not be saved. We keep trying." : ""}
      </span>
    </span>
  );
}

/** The server said no: its own words, and what to do. */
export function SaveRefused({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <Alert tone="error" title="Your latest answers are not saved">
      <p>{error} Your answers are still in this browser.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {/sign in/i.test(error) ? (
          <a href="/login" target="_blank" className={buttonClasses("primary", "sm")}>
            Sign in (new tab)
          </a>
        ) : null}
        <Button size="sm" variant="secondary" onClick={onRetry}>
          Try again
        </Button>
        <Button size="sm" variant="ghost" onClick={() => window.location.reload()}>
          Reload the page
        </Button>
      </div>
    </Alert>
  );
}
