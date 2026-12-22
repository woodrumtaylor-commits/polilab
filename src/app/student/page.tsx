import type { Metadata } from "next";
import { EmptyState, PageContainer, PageHeader } from "@/components/ui";
import { requireStudent } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { listStudentCourses } from "@/lib/server/enrollment";

export const metadata: Metadata = { title: "My courses" };

// Placeholder: replaced by the real student home.
export default async function StudentHome() {
  const user = await requireStudent();
  const courses = await listStudentCourses(await getDb(), user);
  return (
    <PageContainer>
      <PageHeader title="My courses" />
      {courses.length === 0 ? (
        <EmptyState title="No courses yet">Join a course with the code from your instructor.</EmptyState>
      ) : (
        <ul className="space-y-2 text-sm">
          {courses.map((course) => (
            <li key={course.id}>
              {course.title}, {course.instructorName}
            </li>
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
