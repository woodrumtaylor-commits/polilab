import type { Metadata } from "next";
import { AssignmentList } from "@/components/instructor/course/assignment-list";
import { CourseSettings } from "@/components/instructor/course/course-settings";
import { ButtonLink, EmptyState, PageContainer } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { getCourseOverview } from "@/lib/server/courses";
import { orNotFound } from "@/lib/server/run";

export const metadata: Metadata = { title: "Assignments" };

export default async function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const user = await requireInstructor();
  const { courseId } = await params;
  const { course, assignments } = await orNotFound(getCourseOverview(await getDb(), user, courseId));
  const newAssignment = `/instructor/courses/${course.id}/assignments/new`;

  return (
    <PageContainer className="pt-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Assignments</h1>
        {assignments.length > 0 ? <ButtonLink href={newAssignment}>Add assignment</ButtonLink> : null}
      </div>
      {assignments.length > 0 ? (
        <AssignmentList courseId={course.id} assignments={assignments} />
      ) : (
        <EmptyState
          title="No assignments yet"
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <ButtonLink href="/instructor/labs">Browse the lab library</ButtonLink>
              <ButtonLink href={newAssignment} variant="secondary">
                Add assignment
              </ButtonLink>
            </div>
          }
        >
          Start with a ready-made lab from the library. It is added as a draft, so you can read it over before students see it.
        </EmptyState>
      )}
      <CourseSettings course={course} />
    </PageContainer>
  );
}
