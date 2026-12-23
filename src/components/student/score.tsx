import { cn } from "@/components/ui";

/** Whole percent, but never "100%" for less than everything. */
export function percentText(percent: number): string {
  const rounded = Math.round(percent);
  return `${rounded === 100 && percent < 100 ? 99 : rounded}%`;
}

/** Decorative: the score is always written next to it. */
export function ScoreBar({ percent, className }: { percent: number; className?: string }) {
  return (
    <div aria-hidden="true" className={cn("h-2 overflow-hidden rounded-full bg-slate-200", className)}>
      <div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
    </div>
  );
}
