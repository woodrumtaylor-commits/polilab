import type { Metadata } from "next";
import { EmptyState, PageContainer, PageHeader } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { listInstructorCourses } from "@/lib/server/courses";

export const metadata: Metadata = { title: "My courses" };

// Placeholder: replaced by the real instructor home.
export default async function InstructorHome() {
  const user = await requireInstructor();
  const courses = await listInstructorCourses(await getDb(), user);
  return (
    <PageContainer>
      <PageHeader title="My courses" />
      {courses.length === 0 ? (
        <EmptyState title="No courses yet">Your courses will appear here.</EmptyState>
      ) : (
        <ul className="space-y-2 text-sm">
          {courses.map((course) => (
            <li key={course.id}>
              {course.title} ({course.joinCode}): {course.studentCount} students, {course.assignmentCount} assignments
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
