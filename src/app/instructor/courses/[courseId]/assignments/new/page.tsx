import type { Metadata } from "next";
import Link from "next/link";
import { Clock, Database } from "lucide-react";
import { AddLabButton, BlankAssignmentForm } from "@/components/instructor/assignment/add-assignment";
import { Breadcrumb } from "@/components/instructor/assignment/breadcrumb";
import { plural } from "@/components/instructor/assignment/format";
import { Badge, ButtonLink, Card, CardBody, CardHeader, CardTitle, EmptyState, Markdown, PageContainer, PageHeader } from "@/components/ui";
import type { LabTemplate } from "@/lib/assignments/types";
import { maxScoreOf, questionsOf } from "@/lib/assignments/grade";
import { requireInstructor } from "@/lib/auth";
import { datasetSummary } from "@/lib/data/registry";
import { getDb } from "@/lib/db/client";
import { getLabTemplate, listLabTemplates } from "@/lib/labs";
import { getCourseOverview } from "@/lib/server/courses";
import { orNotFound } from "@/lib/server/run";

export const metadata: Metadata = { title: "Add an assignment" };

export default async function NewAssignmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ courseId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireInstructor();
  const { courseId } = await params;
  const { template: requested } = await searchParams;
  const { course } = await orNotFound(getCourseOverview(await getDb(), user, courseId));
  const templateId = Array.isArray(requested) ? requested[0] : requested;
  const template = templateId ? getLabTemplate(templateId) : undefined;
  const here = `/instructor/courses/${course.id}/assignments/new`;
  const datasetName = (id: string) => datasetSummary(id)?.shortTitle ?? id;

  if (template) {
    return (
      <PageContainer className="pt-6">
        <PageHeader
          eyebrow={<Breadcrumb items={[{ href: `/instructor/courses/${course.id}`, label: "Assignments" }, { href: here, label: "Add an assignment" }]} />}
          title="Add this lab?"
        />
        <LabConfirmation template={template} courseId={course.id} here={here} datasetName={datasetName(template.dataset)} />
      </PageContainer>
    );
  }

  const labs = listLabTemplates();
  return (
    <PageContainer className="pt-6">
      <PageHeader
        eyebrow={<Breadcrumb items={[{ href: `/instructor/courses/${course.id}`, label: "Assignments" }]} />}
        title="Add an assignment"
        description="Start from a ready-made lab or write your own. Either way it begins as a draft that only you can see."
      />
      {templateId ? (
        <div className="mb-6">
          <EmptyState title="We could not find that lab">It may have been renamed or removed. Choose another one below.</EmptyState>
        </div>
      ) : null}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="library-heading">
          <h2 id="library-heading" className="mb-3 text-lg font-semibold tracking-tight">
            From the lab library
          </h2>
          {labs.length === 0 ? (
            <EmptyState title="No labs in the library yet">Ready-made labs with questions and answer keys will appear here. For now, start from scratch.</EmptyState>
          ) : (
            <ul className="space-y-3">
              {labs.map((lab) => (
                <li key={lab.id}>
                  <Card className="flex flex-wrap items-start justify-between gap-4 px-5 py-4">
                    <div className="min-w-0 flex-1 basis-72">
                      <h3 className="text-base font-semibold">
                        <Link href={`${here}?template=${encodeURIComponent(lab.id)}`} className="rounded hover:text-brand-700 hover:underline">
                          {lab.title}
                        </Link>
                      </h3>
                      <p className="mt-1 text-sm text-slate-600">{lab.summary}</p>
                      <LabFacts minutes={lab.estimatedMinutes} questions={lab.questionCount} points={lab.totalPoints} dataset={datasetName(lab.dataset)} />
                    </div>
                    <AddLabButton courseId={course.id} templateId={lab.id} labTitle={lab.title} />
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
        <Card>
          <CardHeader>
            <CardTitle>Start from scratch</CardTitle>
          </CardHeader>
          <CardBody className="space-y-4">
            <p className="text-sm text-slate-600">Write your own questions and answer keys. The assignment uses the course dataset, {datasetName(course.datasetId)}.</p>
            <BlankAssignmentForm courseId={course.id} />
          </CardBody>
        </Card>
      </div>
    </PageContainer>
  );
}

function LabFacts({ minutes, questions, points, dataset }: { minutes: number; questions: number; points: number; dataset: string }) {
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
      <span className="inline-flex items-center gap-1">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" /> About {minutes} minutes
      </span>
      <span>{plural(questions, "question")}</span>
      <span>{plural(points, "point")}</span>
      <span className="inline-flex items-center gap-1">
        <Database className="h-3.5 w-3.5" aria-hidden="true" /> {dataset}
      </span>
    </p>
  );
}

function LabConfirmation({ template, courseId, here, datasetName }: { template: LabTemplate; courseId: string; here: string; datasetName: string }) {
  return (
    <Card>
      <CardBody className="space-y-5 !py-5">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{template.title}</h2>
          <p className="mt-1 text-sm text-slate-600">{template.summary}</p>
          <LabFacts
            minutes={template.estimatedMinutes}
            questions={questionsOf(template.content).length}
            points={maxScoreOf(template.content)}
            dataset={datasetName}
          />
        </div>
        {template.objectives.length > 0 ? (
          <div>
            <h3 className="text-sm font-semibold">What students practice</h3>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
              {template.objectives.map((objective) => (
                <li key={objective}>{objective}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {template.topics.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {template.topics.map((topic) => (
              <Badge key={topic}>{topic}</Badge>
            ))}
          </div>
        ) : null}
        {template.description ? (
          <div>
            <h3 className="mb-1 text-sm font-semibold">What students read first</h3>
            <Markdown>{template.description}</Markdown>
          </div>
        ) : null}
        <p className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
          Adding it makes your own copy, as a draft. You can edit the questions and set a due date before publishing.
        </p>
      </CardBody>
      <div className="flex flex-wrap gap-2 border-t border-slate-200 px-5 py-4">
        <AddLabButton courseId={courseId} templateId={template.id} label="Add to course" labTitle={template.title} />
        <ButtonLink href={here} variant="ghost">
          Choose another
        </ButtonLink>
      </div>
    </Card>
  );
}
