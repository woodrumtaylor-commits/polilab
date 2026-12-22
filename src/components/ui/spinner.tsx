import { cn } from "./cn";

export function Spinner({ className, label = "Loading" }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-label={label} className={cn("inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600", className)} />
  );
}
