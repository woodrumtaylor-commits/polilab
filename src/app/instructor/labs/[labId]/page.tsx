import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddToCourse } from "@/components/instructor/course/add-to-course";
import { formatPoints, plural } from "@/components/instructor/course/format";
import { LabQuestions } from "@/components/instructor/course/lab-preview";
import { Alert, Badge, Card, CardBody, Markdown, PageContainer, PageHeader } from "@/components/ui";
import { requireInstructor } from "@/lib/auth";
import type { Dataset } from "@/lib/data/dataset";
import { loadPublicDataset } from "@/lib/data/load-node";
import { datasetSummary } from "@/lib/data/registry";
import { getDb } from "@/lib/db/client";
import { getLabTemplate } from "@/lib/labs";
import { listInstructorCourses } from "@/lib/server/courses";

export const metadata: Metadata = { title: "Lab preview" };

export default async function LabPage({ params }: { params: Promise<{ labId: string }> }) {
  // Before anything else: templates carry the answer keys.
  const user = await requireInstructor();
  const { labId } = await params;
  const lab = getLabTemplate(labId);
  if (!lab) notFound();

  const courses = (await listInstructorCourses(await getDb(), user))
    .filter((course) => !course.archived)
    .map((course) => ({ id: course.id, label: course.term ? `${course.title} (${course.term})` : course.title }));
  const questions = lab.content.sections.flatMap((section) => section.questions);
  const points = questions.reduce((sum, question) => sum + question.points, 0);

  return (
    <PageContainer>
      <PageHeader
        title={lab.title}
        eyebrow={
          <Link href="/instructor/labs" className="hover:text-brand-700 hover:underline">
            Lab library
          </Link>
        }
        description={`About ${lab.estimatedMinutes} min · ${plural(questions.length, "question")} · ${formatPoints(points)} points · Data: ${datasetSummary(lab.dataset)?.shortTitle ?? lab.dataset}`}
      />
      <div className="space-y-6">
        <AddToCourse templateId={lab.id} courses={courses} />
        <Alert tone="warning">
          Answer keys and explanations on this page are visible to instructors only. Please do not project or share this page with
          students.
        </Alert>
        <Card>
          <CardBody className="space-y-4">
            <Markdown>{lab.description}</Markdown>
            <div className="text-sm">
              <h2 className="font-medium text-slate-900">Students will learn to</h2>
              <ul className="mt-1 list-disc pl-5 text-slate-600">
                {lab.objectives.map((objective) => (
                  <li key={objective}>{objective}</li>
                ))}
              </ul>
            </div>
            <div className="flex flex-wrap gap-2">
              {lab.topics.map((topic) => (
                <Badge key={topic} tone="brand">
                  {topic}
                </Badge>
              ))}
            </div>
            <p className="text-sm text-slate-600">
              <span className="font-medium text-slate-900">Plain-English readings:</span>{" "}
              {lab.showReadings
                ? "shown when you add this lab, because its instructions send students to “What this shows”."
                : "hidden when you add this lab, so students say what each result shows themselves."}{" "}
              You can change this in the assignment’s settings.
            </p>
          </CardBody>
        </Card>
        <LabQuestions lab={lab} dataset={loadLabels(lab.dataset)} />
      </div>
    </PageContainer>
  );
}

/** For variable labels in analysis keys; without the files the variable names are shown instead. */
function loadLabels(datasetId: string): Dataset | undefined {
  try {
    return loadPublicDataset(datasetId);
  } catch {
    return undefined;
  }
}
