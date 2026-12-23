import type { Metadata } from "next";
import Link from "next/link";
import { NewCourseForm } from "@/components/instructor/course/new-course-form";
import { PageContainer, PageHeader } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import { DEFAULT_DATASET_ID } from "@/lib/config";
import { DATASETS } from "@/lib/data/registry";

export const metadata: Metadata = { title: "New course" };

export default async function NewCoursePage() {
  await requireInstructor();
  const datasets = DATASETS.filter((dataset) => process.env.NODE_ENV !== "production" || !dataset.devOnly).map((dataset) => ({
    id: dataset.id,
    title: dataset.title,
    description: dataset.description,
    testOnly: dataset.devOnly === true,
  }));
  return (
    <PageContainer className="max-w-2xl">
      <PageHeader
        title="New course"
        eyebrow={
          <Link href="/instructor" className="hover:text-brand-700 hover:underline">
            My courses
          </Link>
        }
      />
      <NewCourseForm datasets={datasets} defaultDatasetId={DEFAULT_DATASET_ID} />
    </PageContainer>
  );
}
