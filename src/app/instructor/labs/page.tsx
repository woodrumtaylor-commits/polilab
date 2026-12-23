import type { Metadata } from "next";
import { LabLibrary } from "@/components/instructor/course/lab-library";
import { ButtonLink, EmptyState, PageContainer, PageHeader } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { DATASETS } from "@/lib/data/registry";
import { listLabTemplates } from "@/lib/labs";

export const metadata: Metadata = { title: "Lab library" };

export default async function LabLibraryPage() {
  await requireInstructor();
  const labs = listLabTemplates();
  const datasetNames = Object.fromEntries(DATASETS.map((dataset) => [dataset.id, dataset.shortTitle]));
  return (
    <PageContainer>
      <PageHeader
        title="Lab library"
        description="Ready-made labs with automatic grading. Open one to read every question and answer, then add it to a course."
      />
      {labs.length > 0 ? (
        <LabLibrary labs={labs} datasetNames={datasetNames} />
      ) : (
        <EmptyState title="No ready-made labs yet" action={<ButtonLink href="/instructor">Go to my courses</ButtonLink>}>
          The library is empty for now. You can still write your own: open a course and choose “Add assignment”.
        </EmptyState>
      )}
    </PageContainer>
  );
}
