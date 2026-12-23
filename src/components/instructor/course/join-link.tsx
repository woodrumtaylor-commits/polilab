"use client";

import { useState, useSyncExternalStore } from "react";
import { Check, Link2 } from "lucide-react";
import { buttonClasses } from "@/components/ui";

const subscribe = () => () => {};

function useJoinUrl(code: string): string {
  return useSyncExternalStore(
    subscribe,
    () => `${window.location.origin}/join/${code}`,
    () => `/join/${code}`,
  );
}

export function CopyJoinLink({ code, variant = "secondary" }: { code: string; variant?: "primary" | "secondary" }) {
  const url = useJoinUrl(code);
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <>
      <button
        type="button"
        className={buttonClasses(variant, "sm")}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setState("copied");
            setTimeout(() => setState("idle"), 1500);
          } catch {
            setState("failed");
          }
        }}
      >
        {state === "copied" ? <Check className="h-4 w-4" aria-hidden="true" /> : <Link2 className="h-4 w-4" aria-hidden="true" />}
        <span aria-live="polite">{state === "copied" ? "Link copied" : "Copy join link"}</span>
      </button>
      {state === "failed" ? (
        <p role="alert" className="w-full break-all text-sm text-red-700">
          Your browser would not copy. Select this link instead: {url}
        </p>
      ) : null}
    </>
  );
}

/** The full join link as selectable text. */
export function JoinUrl({ code }: { code: string }) {
  return <span className="break-all font-mono text-slate-900">{useJoinUrl(code)}</span>;
}
