import type { Metadata } from "next";
import Link from "next/link";
import { Alert, EmptyState, PageContainer, PageHeader } from "@/components/ui";
import { AssignmentRow } from "@/components/student/assignment-list";
import { requireStudent } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { orNotFound } from "@/lib/server/run";
import { listStudentAssignments } from "@/lib/server/student";

export const metadata: Metadata = { title: "Course" };

export default async function StudentCoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const user = await requireStudent();
  const { courseId } = await params;
  const { course, assignments } = await orNotFound(listStudentAssignments(await getDb(), user, courseId));
  return (
    <PageContainer>
      <PageHeader
        eyebrow={
          <Link href="/student" className="rounded hover:text-slate-900 hover:underline">
            My courses
          </Link>
        }
        title={course.title}
        description={[course.instructorName, course.term].filter(Boolean).join(" · ")}
      />
      {course.archived ? (
        <Alert className="mb-4">This course has finished. You can still look at your work, but it no longer accepts submissions.</Alert>
      ) : null}
      {assignments.length === 0 ? (
        <EmptyState title="No assignments yet">
          Your instructor has not published any assignments. They will appear here. Meanwhile you can{" "}
          <Link href="/explore" className="font-medium text-brand-700 underline">
            explore the survey data
          </Link>
          .
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {assignments.map((item) => (
            <li key={item.id}>
              <AssignmentRow item={item} />
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
