import type { Metadata } from "next";
import { CopyJoinLink, JoinUrl } from "@/components/instructor/course/join-link";
import { plural } from "@/components/instructor/course/format";
import { Roster } from "@/components/instructor/course/roster";
import { EmptyState, PageContainer } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { getRoster } from "@/lib/server/courses";
import { orNotFound } from "@/lib/server/run";

export const metadata: Metadata = { title: "Roster" };

export default async function RosterPage({ params }: { params: Promise<{ courseId: string }> }) {
  const user = await requireInstructor();
  const { courseId } = await params;
  const { course, students, publishedCount } = await orNotFound(getRoster(await getDb(), user, courseId));

  return (
    <PageContainer className="pt-6">
      <div className="mb-4">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Roster</h1>
        {students.length > 0 ? (
          <p className="mt-1 text-sm text-slate-600">
            {plural(students.length, "student")}. “Average” covers submitted work only; missing work does not lower it.
          </p>
        ) : null}
      </div>
      {students.length > 0 ? (
        <Roster courseId={course.id} students={students} publishedCount={publishedCount} />
      ) : course.archived ? (
        <EmptyState title="No students">This course is archived, so nobody can join it. Unarchive it to let students in.</EmptyState>
      ) : (
        <EmptyState title="No students yet" action={<CopyJoinLink code={course.joinCode} variant="primary" />}>
          <p>Send your students this link:</p>
          <p className="my-2 rounded-lg bg-slate-100 px-3 py-2">
            <JoinUrl code={course.joinCode} />
          </p>
          <p>
            They open it, create an account and are in your course. They can also choose “Join your course” on the sign-in page and
            type the code <span className="font-mono font-semibold">{course.joinCode}</span>.
          </p>
        </EmptyState>
      )}
    </PageContainer>
  );
}
