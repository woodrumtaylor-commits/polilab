import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/instructor/assignment/breadcrumb";
import { formatPercent, plural } from "@/components/instructor/assignment/format";
import { ItemAnalysisCard } from "@/components/instructor/assignment/submissions/item-analysis";
import { SubmissionsTable } from "@/components/instructor/assignment/submissions/submissions-table";
import { ButtonLink, Card, EmptyState, PageContainer, PageHeader } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { getItemAnalysis, listSubmissions } from "@/lib/server/grading";
import { orNotFound } from "@/lib/server/run";

export const metadata: Metadata = { title: "Submissions" };

export default async function SubmissionsPage({ params }: { params: Promise<{ courseId: string; assignmentId: string }> }) {
  const user = await requireInstructor();
  const { courseId, assignmentId } = await params;
  const db = await getDb();
  const [{ assignment, course, students }, items] = await orNotFound(
    Promise.all([listSubmissions(db, user, assignmentId), getItemAnalysis(db, user, assignmentId)]),
  );
  if (course.id !== courseId) notFound();

  const editor = `/instructor/courses/${courseId}/assignments/${assignmentId}`;
  const base = `${editor}/submissions`;
  const submitted = students.filter((row) => row.best);
  const percents = submitted.flatMap((row) => (row.best!.percent === null ? [] : [row.best!.percent]));
  const average = percents.length > 0 ? percents.reduce((sum, value) => sum + value, 0) / percents.length : null;
  const queue = students.flatMap((row) => row.needsGrading);
  const waiting = students.filter((row) => row.needsGrading.length > 0).length;

  return (
    <PageContainer className="pt-6">
      <PageHeader
        eyebrow={
          <Breadcrumb
            items={[
              { href: `/instructor/courses/${courseId}`, label: "Assignments" },
              { href: editor, label: assignment.title },
            ]}
          />
        }
        title="Submissions"
        actions={
          <>
            <ButtonLink href={editor} variant="secondary">
              Edit assignment
            </ButtonLink>
            {queue.length > 0 ? <ButtonLink href={`${base}/${queue[0]}`}>Start grading</ButtonLink> : null}
          </>
        }
      />
      {students.length === 0 ? (
        <EmptyState title="No students in this course yet">Share the course’s join code. Students appear here as soon as they join.</EmptyState>
      ) : (
        <div className="space-y-6">
          <dl className="grid gap-3 sm:grid-cols-3">
            <Stat label="Submitted" value={`${submitted.length} of ${students.length}`} note="enrolled students" />
            <Stat
              label="Average score"
              value={formatPercent(average)}
              note={average === null ? "nothing submitted yet" : waiting > 0 ? "ungraded answers count as 0 for now" : "of each student’s best attempt"}
            />
            <Stat
              label="Waiting for you to grade"
              value={waiting === 0 ? "None" : plural(waiting, "student")}
              note={waiting === 0 ? "no written answers are waiting" : "with written answers that could change their score"}
            />
          </dl>
          <section aria-labelledby="students-heading">
            <h2 id="students-heading" className="mb-3 text-lg font-semibold tracking-tight">
              Students
            </h2>
            <SubmissionsTable students={students} base={base} />
          </section>
          {items.submittedCount > 0 ? (
            <ItemAnalysisCard questions={items.questions} />
          ) : (
            <EmptyState title="No results to analyze yet">Once students submit, you will see which questions they found hard.</EmptyState>
          )}
        </div>
      )}
    </PageContainer>
  );
}

function Stat({ label, value, note }: { label: string; value: ReactNode; note: string }) {
  return (
    <Card className="px-5 py-4">
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className="tabular mt-1 text-2xl font-semibold tracking-tight text-slate-900">{value}</dd>
      <dd className="mt-0.5 text-xs text-slate-500">{note}</dd>
    </Card>
  );
}
