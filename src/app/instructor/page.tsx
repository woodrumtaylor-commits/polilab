import type { Metadata } from "next";
import Link from "next/link";
import { plural } from "@/components/instructor/course/format";
import { Badge, ButtonLink, Card, CardBody, CopyButton, PageContainer, PageHeader } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { datasetSummary } from "@/lib/data/registry";
import { getDb } from "@/lib/db/client";
import { listInstructorCourses, type CourseSummary } from "@/lib/server/courses";

export const metadata: Metadata = { title: "My courses" };

const STEPS = [
  { title: "Create a course", text: "Give it a title and a term and choose the data your students will work with." },
  { title: "Add labs from the library", text: "Ready-made labs are graded automatically. Publish each one when you want students to see it." },
  { title: "Share the join link", text: "Put it in your syllabus or email it. Students create their own account and land in your course." },
];

export default async function InstructorHome() {
  const user = await requireInstructor();
  const courses = await listInstructorCourses(await getDb(), user);
  const active = courses.filter((course) => !course.archived);
  const archived = courses.filter((course) => course.archived);

  if (courses.length === 0) {
    return (
      <PageContainer>
        <PageHeader title={`Welcome, ${user.name}`} description="Your statistics lab is three steps from ready." />
        <Card>
          <CardBody className="py-6">
            <ol className="grid gap-6 sm:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title}>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">
                    {index + 1}
                  </span>
                  <h2 className="mt-3 text-base font-semibold text-slate-900">{step.title}</h2>
                  <p className="mt-1 text-sm text-slate-600">{step.text}</p>
                </li>
              ))}
            </ol>
            <div className="mt-6 flex flex-wrap gap-2 border-t border-slate-200 pt-5">
              <ButtonLink href="/instructor/courses/new">Create your first course</ButtonLink>
              <ButtonLink href="/instructor/labs" variant="secondary">
                Look at the lab library
              </ButtonLink>
            </div>
          </CardBody>
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      <PageHeader title="My courses" actions={<ButtonLink href="/instructor/courses/new">New course</ButtonLink>} />
      {active.length > 0 ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {active.map((course) => (
            <li key={course.id}>
              <CourseCard course={course} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-8 text-center text-sm text-slate-600">
          You have no active courses. Create a new one, or open an archived course below to unarchive it.
        </p>
      )}

      {archived.length > 0 ? (
        <section className="mt-10" aria-labelledby="archived">
          <h2 id="archived" className="mb-2 text-sm font-semibold text-slate-500">
            Archived courses
          </h2>
          <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white">
            {archived.map((course) => (
              <li key={course.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <Link href={`/instructor/courses/${course.id}`} className="font-medium text-slate-700 hover:text-brand-700 hover:underline">
                  {course.title}
                </Link>
                <span className="text-slate-500">
                  {course.term ? `${course.term} · ` : ""}
                  {plural(course.studentCount, "student")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageContainer>
  );
}

function CourseCard({ course }: { course: CourseSummary }) {
  return (
    <Card className="relative flex h-full flex-col transition-colors hover:border-brand-300">
      <CardBody className="flex-1">
        <h2 className="text-base font-semibold text-slate-900">
          <Link href={`/instructor/courses/${course.id}`} className="after:absolute after:inset-0 after:rounded-xl">
            {course.title}
          </Link>
        </h2>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          {course.term ? <span>{course.term}</span> : null}
          <Badge tone="brand">{datasetSummary(course.datasetId)?.shortTitle ?? course.datasetId}</Badge>
        </div>
        <dl className="mt-4 flex gap-8">
          <div>
            <dt className="text-xs text-slate-500">Students</dt>
            <dd className="tabular text-xl font-semibold text-slate-900">{course.studentCount}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-500">Assignments published</dt>
            <dd className="tabular text-xl font-semibold text-slate-900">
              {course.publishedCount} <span className="text-sm font-normal text-slate-500">of {course.assignmentCount}</span>
            </dd>
          </div>
        </dl>
      </CardBody>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-5 py-3">
        <p className="text-sm text-slate-600">
          Join code <span className="font-mono font-semibold tracking-wider text-slate-900">{course.joinCode}</span>
        </p>
        <div className="relative z-10">
          <CopyButton text={course.joinCode} label="Copy code" />
        </div>
      </div>
    </Card>
  );
}
