"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Badge, Button, ButtonLink, Card, CardBody, Field, Input } from "@/components/ui";
import { createCourseAction } from "@/lib/server/actions/courses";

export interface DatasetChoice {
  id: string;
  title: string;
  description: string;
  testOnly: boolean;
}

export function NewCourseForm({ datasets, defaultDatasetId }: { datasets: DatasetChoice[]; defaultDatasetId: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const [term, setTerm] = useState("");
  const [datasetId, setDatasetId] = useState(defaultDatasetId);
  const [error, setError] = useState<string | null>(null);

  return (
    <Card>
      <CardBody>
        <form
          className="space-y-5"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            startTransition(async () => {
              const result = await createCourseAction({ title, term, datasetId });
              if (result.ok) router.push(`/instructor/courses/${result.courseId}`);
              else setError(result.error);
            });
          }}
        >
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <Field label="Course title" htmlFor="title">
              <Input
                id="title"
                required
                maxLength={200}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="POLS 201: Research Methods"
              />
            </Field>
            <Field label="Term (optional)" htmlFor="term">
              <Input id="term" maxLength={60} value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Spring 2027" />
            </Field>
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Dataset</legend>
            <p className="mb-2 text-xs text-slate-500">
              The survey or table students analyze in assignments you write yourself. Labs from the library bring their own.
            </p>
            <div className="space-y-2">
              {datasets.map((dataset) => (
                <label
                  key={dataset.id}
                  className="flex cursor-pointer gap-3 rounded-lg border border-slate-200 p-3 hover:bg-slate-50 has-checked:border-brand-500 has-checked:bg-brand-50"
                >
                  <input
                    type="radio"
                    name="dataset"
                    value={dataset.id}
                    checked={datasetId === dataset.id}
                    onChange={() => setDatasetId(dataset.id)}
                    className="mt-1 accent-brand-600"
                  />
                  <span className="min-w-0 text-sm">
                    <span className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                      {dataset.title}
                      {dataset.testOnly ? <Badge tone="amber">Test data</Badge> : null}
                    </span>
                    <span className="mt-0.5 block text-slate-600">{dataset.description}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {error ? <Alert tone="error">{error}</Alert> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <ButtonLink href="/instructor" variant="secondary">
              Cancel
            </ButtonLink>
            <Button type="submit" disabled={pending}>
              {pending ? "Creating…" : "Create course"}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
