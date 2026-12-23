import { Download } from "lucide-react";
import type { Metadata } from "next";
import { GradebookTable } from "@/components/instructor/course/gradebook-table";
import { Badge, ButtonLink, buttonClasses, EmptyState, PageContainer } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { getGradebook } from "@/lib/server/grading";
import { orNotFound } from "@/lib/server/run";

export const metadata: Metadata = { title: "Gradebook" };

export default async function GradebookPage({ params }: { params: Promise<{ courseId: string }> }) {
  const user = await requireInstructor();
  const { courseId } = await params;
  const now = new Date();
  const gradebook = await orNotFound(getGradebook(await getDb(), user, courseId, now));
  const base = `/instructor/courses/${gradebook.course.id}`;
  const ready = gradebook.assignments.length > 0 && gradebook.students.length > 0;

  return (
    <PageContainer wide className="pt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Gradebook</h1>
        {ready ? (
          // A plain link: the response is a file download, not a page.
          <a href={`${base}/gradebook/csv`} download className={buttonClasses("secondary")}>
            <Download className="h-4 w-4" aria-hidden="true" />
            Download CSV
          </a>
        ) : null}
      </div>

      {ready ? (
        <>
          <GradebookTable gradebook={gradebook} now={now} />
          <div className="mt-3 space-y-2 text-sm text-slate-600">
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>Each cell shows the points from the student’s best attempt.</span>
              <span>
                <Badge tone="amber">Late</Badge> submitted after the due date
              </span>
              <span>
                <Badge tone="blue">To grade</Badge> written answers waiting for you
              </span>
              <span>
                <Badge tone="red">Missing</Badge> past due, nothing submitted
              </span>
              <span>— not submitted, not yet due</span>
            </p>
            <p>
              <strong>Average on submitted work</strong> ignores anything a student has not turned in.{" "}
              <strong>Grade to date</strong> counts missing past-due work as zero.
            </p>
          </div>
        </>
      ) : gradebook.assignments.length === 0 ? (
        <EmptyState title="Nothing to grade yet" action={<ButtonLink href={base}>Go to assignments</ButtonLink>}>
          Grades appear here once you publish an assignment.
        </EmptyState>
      ) : (
        <EmptyState title="No students yet" action={<ButtonLink href={`${base}/roster`}>Invite students</ButtonLink>}>
          Grades appear here once students join your course and submit work.
        </EmptyState>
      )}
    </PageContainer>
  );
}
