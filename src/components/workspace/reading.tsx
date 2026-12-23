import { AlertTriangle } from "lucide-react";
import type { Interpretation } from "@/lib/interpret";
import { Markdown } from "@/components/ui";

/** The plain-English interpretation of a result. */
export function Reading({ reading, compact }: { reading: Interpretation; compact?: boolean }) {
  return (
    <div data-reading className="space-y-3">
      <p className={compact ? "text-base font-semibold leading-snug text-slate-900" : "max-w-3xl text-lg font-semibold leading-snug tracking-tight text-slate-900"}>{reading.headline}</p>
      {!compact && reading.details.length > 0 ? (
        <div className="max-w-3xl space-y-2">
          {reading.details.map((detail, i) => (
            <Markdown key={i}>{detail}</Markdown>
          ))}
        </div>
      ) : null}
      {!compact && reading.cautions.length > 0 ? (
        <div className="max-w-3xl rounded-lg bg-amber-50 px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" /> Keep in mind
          </p>
          <ul className="mt-1.5 list-disc space-y-1 pl-9 text-amber-950">
            {reading.cautions.map((caution, i) => (
              <li key={i}>
                <Markdown className="!text-amber-950">{caution}</Markdown>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
