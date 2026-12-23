import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import { AssignmentPreview } from "@/components/student/assignment-preview";
import { ButtonLink, EmptyState, PageContainer } from "@/components/ui";
import { studentContent } from "@/lib/assignments/grade";
import { requireInstructor } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { getAssignmentForEditing } from "@/lib/server/assignments";
import { orNotFound } from "@/lib/server/run";

export const metadata: Metadata = { title: "Preview assignment" };

export default async function PreviewAssignmentPage({ params }: { params: Promise<{ courseId: string; assignmentId: string }> }) {
  const user = await requireInstructor();
  const { courseId, assignmentId } = await params;
  const assignment = await orNotFound(getAssignmentForEditing(await getDb(), user, assignmentId));
  if (assignment.course.id !== courseId) notFound();
  const { title, description, showReadings } = assignment.settings;
  const content = studentContent(assignment.content);
  const editor = `/instructor/courses/${courseId}/assignments/${assignmentId}`;
  return (
    <PageContainer wide className="!py-4">
      <div role="note" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3">
        <p className="flex min-w-0 flex-1 basis-64 items-start gap-2 text-sm text-brand-900">
          <Eye className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            <strong className="font-semibold">Preview.</strong> This is what students see. You can try every question; nothing is saved or graded.
          </span>
        </p>
        <ButtonLink href={editor} variant="secondary" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to the editor
        </ButtonLink>
      </div>
      {content.sections.some((section) => section.questions.length > 0) ? (
        <AssignmentPreview title={title} description={description} datasetId={assignment.datasetId} content={content} showReadings={showReadings} />
      ) : (
        <EmptyState title="Nothing to preview yet">Add and save a question in the editor, then come back.</EmptyState>
      )}
    </PageContainer>
  );
}
