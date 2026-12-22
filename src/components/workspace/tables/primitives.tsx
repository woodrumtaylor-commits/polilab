"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/components/ui";

/** One table laid out like a methods textbook: rules above and below, numbers on the right. */
export function StatTable({ caption, notes, narrow, children }: { caption: string; notes?: ReactNode; narrow?: boolean; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setOverflows(element.scrollWidth > element.clientWidth + 1));
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, []);
  return (
    <figure data-table="" className={cn("min-w-0", narrow && "max-w-xl")}>
      {/* Outside the scrolling box, so a long caption wraps instead of scrolling away. */}
      <p aria-hidden="true" className="pb-2 text-sm font-medium text-slate-800">
        {caption}
      </p>
      {overflows ? <p className="pb-1.5 text-xs text-slate-500">Scroll the table sideways to see every column.</p> : null}
      {/* A scrolling region must be reachable by keyboard. */}
      <div ref={box} className="overflow-x-auto rounded-sm" {...(overflows ? { tabIndex: 0, role: "region", "aria-label": caption } : {})}>
        <table className="tabular w-full border-collapse border-y-2 border-slate-800 text-sm">
          <caption className="sr-only">{caption}</caption>
          {children}
        </table>
      </div>
      {notes ? (
        <figcaption data-notes="" className="mt-2 space-y-1 text-xs leading-relaxed text-slate-600">
          {notes}
        </figcaption>
      ) : null}
    </figure>
  );
}

const cell = "px-3 py-2 align-bottom";

export function Head({ children, className, first, span, rows, group }: { children?: ReactNode; className?: string; first?: boolean; span?: number; rows?: number; group?: boolean }) {
  return (
    <th
      scope={group ? "colgroup" : "col"}
      colSpan={span}
      rowSpan={rows}
      className={cn(
        cell,
        "font-semibold text-slate-800",
        first ? "sticky left-0 z-10 bg-white text-left @2xl:min-w-52" : "text-right",
        group ? "border-b border-slate-300 !text-center" : "border-b border-slate-800",
        className,
      )}
    >
      {children}
    </th>
  );
}

export function RowHead({ children, className, indent, span }: { children: ReactNode; className?: string; indent?: boolean; span?: number }) {
  return (
    <th scope={span ? "rowgroup" : "row"} colSpan={span} className={cn("sticky left-0 z-10 min-w-32 bg-white px-3 py-2 text-left align-top font-normal text-slate-900", indent && "!pl-7", className)}>
      {children}
    </th>
  );
}

export function Cell({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("whitespace-nowrap px-3 py-2 text-right align-top text-slate-900", className)}>{children}</td>;
}

export function SignificanceLegend() {
  return <p>* p &lt; .05, ** p &lt; .01, *** p &lt; .001. No star: not statistically significant.</p>;
}
