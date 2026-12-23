import type { Metadata } from "next";
import Link from "next/link";
import { Badge, ButtonLink, Card, PageContainer } from "@/components/ui";
import { DueDate } from "@/components/student/local-time";
import { JoinCourse } from "@/components/student/join-course";
import { requireStudent } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { listStudentCourses } from "@/lib/server/enrollment";
import { listStudentToDo } from "@/lib/server/student";

export const metadata: Metadata = { title: "My courses" };

export default async function StudentHome() {
  const user = await requireStudent();
  const db = await getDb();
  const [courses, toDo] = await Promise.all([listStudentCourses(db, user), listStudentToDo(db, user)]);

  if (courses.length === 0) {
    return (
      <PageContainer className="!max-w-lg">
        <h1 className="text-2xl font-semibold tracking-tight">Welcome to PoliLab</h1>
        <p className="mt-2 text-[15px] text-slate-700">
          Join your course to see its labs. Your instructor has the course code: look in the syllabus, or in their first email.
        </p>
        <Card className="mt-6 px-5 py-5">
          <JoinCourse />
        </Card>
        <p className="mt-6 text-sm text-slate-600">
          No code yet? You can already{" "}
          <Link href="/explore" className="font-medium text-brand-700 underline">
            explore the survey data
          </Link>
          .
        </p>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <h1 className="text-2xl font-semibold tracking-tight">To do</h1>
      {toDo.length === 0 ? (
        <Card className="mt-4 px-5 py-6">
          <p className="font-medium text-slate-900">You are all caught up.</p>
          <p className="mt-1 text-sm text-slate-600">New assignments appear here. Open a course below to see your results.</p>
        </Card>
      ) : (
        <ul className="mt-4 space-y-3">
          {toDo.map((item, index) => (
            <li key={item.id}>
              <Card className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm text-slate-600">{item.courseTitle}</p>
                  <h2 className="text-base font-semibold">
                    <Link href={`/student/assignments/${item.id}`} className="rounded hover:text-brand-700 hover:underline">
                      {item.title}
                    </Link>
                  </h2>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
                    <span>
                      <DueDate iso={item.dueAt?.toISOString() ?? null} />
                    </span>
                    {item.overdue ? <Badge tone="red">Overdue: you can still submit late</Badge> : null}
                    {item.hasDraft ? <Badge tone="brand">In progress</Badge> : null}
                  </div>
                </div>
                <ButtonLink href={`/student/assignments/${item.id}`} variant={index === 0 ? "primary" : "secondary"} className="shrink-0 sm:w-32">
                  {item.hasDraft ? "Continue" : "Start"}
                  <span className="sr-only">: {item.title}</span>
                </ButtonLink>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-10 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="my-courses">
          <h2 id="my-courses" className="text-lg font-semibold tracking-tight">
            My courses
          </h2>
          <ul className="mt-3 space-y-3">
            {courses.map((course) => (
              <li key={course.id}>
                <Link
                  href={`/student/courses/${course.id}`}
                  className="block rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm transition-colors hover:border-brand-300"
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-900">{course.title}</span>
                    {course.archived ? <Badge>Finished</Badge> : null}
                  </span>
                  <span className="mt-0.5 block text-sm text-slate-600">{[course.instructorName, course.term].filter(Boolean).join(" · ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="join">
          <h2 id="join" className="text-lg font-semibold tracking-tight">
            Join a course
          </h2>
          <Card className="mt-3 px-5 py-4">
            <JoinCourse />
          </Card>
        </section>
      </div>
    </PageContainer>
  );
}
