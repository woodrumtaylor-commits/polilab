import Link from "next/link";
import type { ReactNode } from "react";
import { CourseTabs } from "@/components/instructor/course/course-tabs";
import { CopyJoinLink } from "@/components/instructor/course/join-link";
import { Badge, CopyButton } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { datasetSummary } from "@/lib/data/registry";
import { getDb } from "@/lib/db/client";
import { getCourseOverview } from "@/lib/server/courses";
import { orNotFound } from "@/lib/server/run";

/** Compact course header and section tabs. It also wraps the assignment pages. */
export default async function CourseLayout({ children, params }: { children: ReactNode; params: Promise<{ courseId: string }> }) {
  const user = await requireInstructor();
  const { courseId } = await params;
  const { course } = await orNotFound(getCourseOverview(await getDb(), user, courseId));

  return (
    <>
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto w-full max-w-5xl px-4 pt-4 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 pb-2">
            <div className="min-w-0">
              <p className="text-sm text-slate-500">
                <Link href="/instructor" className="hover:text-brand-700 hover:underline">
                  My courses
                </Link>
              </p>
              <p className="text-xl font-semibold tracking-tight text-slate-900">{course.title}</p>
              <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                {course.term ? <span>{course.term}</span> : null}
                <span>Data: {datasetSummary(course.datasetId)?.shortTitle ?? course.datasetId}</span>
                {course.archived ? <Badge tone="amber">Archived</Badge> : null}
              </p>
            </div>
            {course.archived ? (
              <p className="max-w-xs text-sm text-slate-500">This course is archived. Nobody can join it or submit new work.</p>
            ) : (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2">
                <p className="mr-1 text-sm text-slate-600">
                  Join code <span className="font-mono text-lg font-semibold tracking-wider text-brand-800">{course.joinCode}</span>
                </p>
                <CopyButton text={course.joinCode} label="Copy code" />
                <CopyJoinLink code={course.joinCode} />
              </div>
            )}
          </div>
          <CourseTabs courseId={course.id} />
        </div>
      </div>
      {children}
    </>
  );
}
