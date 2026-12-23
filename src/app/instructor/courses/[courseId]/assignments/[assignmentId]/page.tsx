import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumb } from "@/components/instructor/assignment/breadcrumb";
import { AssignmentEditor } from "@/components/instructor/assignment/editor/assignment-editor";
import { PageContainer, PageHeader } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { getAssignmentForEditing } from "@/lib/server/assignments";
import { orNotFound } from "@/lib/server/run";

export const metadata: Metadata = { title: "Edit assignment" };

export default async function EditAssignmentPage({ params }: { params: Promise<{ courseId: string; assignmentId: string }> }) {
  const user = await requireInstructor();
  const { courseId, assignmentId } = await params;
  const assignment = await orNotFound(getAssignmentForEditing(await getDb(), user, assignmentId));
  if (assignment.course.id !== courseId) notFound();
  return (
    <PageContainer className="pt-6">
      <PageHeader eyebrow={<Breadcrumb items={[{ href: `/instructor/courses/${courseId}`, label: "Assignments" }]} />} title={assignment.settings.title} />
      <AssignmentEditor key={assignment.id} assignment={assignment} />
    </PageContainer>
  );
}
