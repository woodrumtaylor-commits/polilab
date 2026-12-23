import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/instructor/assignment/breadcrumb";
import { SubmissionReview } from "@/components/instructor/assignment/review/submission-review";
import { PageContainer } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { getSubmission } from "@/lib/server/grading";
import { orNotFound } from "@/lib/server/run";

export const metadata: Metadata = { title: "Review a submission" };

export default async function SubmissionPage({ params }: { params: Promise<{ courseId: string; assignmentId: string; submissionId: string }> }) {
  const user = await requireInstructor();
  const { courseId, assignmentId, submissionId } = await params;
  const submission = await orNotFound(getSubmission(await getDb(), user, submissionId));
  if (submission.course.id !== courseId || submission.assignment.id !== assignmentId) notFound();
  const editor = `/instructor/courses/${courseId}/assignments/${assignmentId}`;
  return (
    <PageContainer className="pt-6">
      <div className="mb-1 text-sm text-slate-500">
        <Breadcrumb
          items={[
            { href: `/instructor/courses/${courseId}`, label: "Assignments" },
            { href: editor, label: submission.assignment.title },
            { href: `${editor}/submissions`, label: "Submissions" },
          ]}
        />
      </div>
      <SubmissionReview key={submission.id} submission={submission} />
    </PageContainer>
  );
}
