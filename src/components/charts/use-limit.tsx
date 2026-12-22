"use client";

import { useState } from "react";

/** Keeps very long charts short until the reader asks for everything. */
export function useLimit(total: number, limit: number, noun: string) {
  const [all, setAll] = useState(false);
  const limited = total > limit + 3;
  const shown = limited && !all ? limit : total;
  const control = limited ? (
    <p className="mt-2 text-xs text-slate-600">
      {all ? `Showing all ${total} ${noun}.` : `Showing ${limit} of ${total} ${noun}.`}{" "}
      <button type="button" onClick={() => setAll(!all)} className="font-medium text-brand-700 underline underline-offset-2">
        {all ? "Show fewer" : "Show all in the chart"}
      </button>
    </p>
  ) : null;
  return { shown, limited: limited && !all, control };
}
