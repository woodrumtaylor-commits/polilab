"use client";

import Link from "next/link";
import { useSelectedLayoutSegment } from "next/navigation";
import { cn } from "@/components/ui";

const TABS = [
  { segment: "assignments", path: "", label: "Assignments" },
  { segment: "roster", path: "/roster", label: "Roster" },
  { segment: "gradebook", path: "/gradebook", label: "Gradebook" },
];

/** Section links of one course. The course page and everything under /assignments count as "Assignments". */
export function CourseTabs({ courseId }: { courseId: string }) {
  const active = useSelectedLayoutSegment() ?? "assignments";
  return (
    <nav aria-label="Course sections" className="-mb-px flex gap-1">
      {TABS.map((tab) => (
        <Link
          key={tab.segment}
          href={`/instructor/courses/${courseId}${tab.path}`}
          aria-current={active === tab.segment ? "page" : undefined}
          className={cn(
            "border-b-2 px-3 py-2 text-sm font-medium transition-colors",
            active === tab.segment ? "border-brand-600 text-brand-700" : "border-transparent text-slate-600 hover:text-slate-900",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
