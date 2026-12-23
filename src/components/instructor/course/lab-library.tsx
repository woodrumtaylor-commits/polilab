"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge, Card, Label, Select } from "@/components/ui";
import type { LabTemplateSummary } from "@/lib/assignments/types";
import { formatPoints, plural } from "./format";

/** Summaries only: templates with their keys never reach this component. */
export function LabLibrary({ labs, datasetNames }: { labs: LabTemplateSummary[]; datasetNames: Record<string, string> }) {
  const [dataset, setDataset] = useState("all");
  const used = [...new Set(labs.map((lab) => lab.dataset))];
  const shown = labs.filter((lab) => dataset === "all" || lab.dataset === dataset);

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Label htmlFor="dataset-filter">Dataset</Label>
        <div className="w-52">
        <Select id="dataset-filter" value={dataset} onChange={(event) => setDataset(event.target.value)}>
          <option value="all">All datasets</option>
          {used.map((id) => (
            <option key={id} value={id}>
              {datasetNames[id] ?? id}
            </option>
          ))}
        </Select>
        </div>
        <p role="status" className="text-sm text-slate-500">
          {plural(shown.length, "lab")}
        </p>
      </div>
      <ol className="space-y-4">
        {shown.map((lab) => (
          <li key={lab.id}>
            <Card className="relative px-5 py-4 transition-colors hover:border-brand-300">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 className="text-base font-semibold text-slate-900">
                  <Link href={`/instructor/labs/${lab.id}`} className="after:absolute after:inset-0 after:rounded-xl">
                    <span className="mr-2 text-brand-600">Lab {lab.order}</span>
                    {lab.title}
                  </Link>
                </h2>
                <p className="text-sm text-slate-500">
                  About {lab.estimatedMinutes} min · {plural(lab.questionCount, "question")} · {formatPoints(lab.totalPoints)} points
                </p>
              </div>
              <p className="mt-1 text-sm text-slate-600">{lab.summary}</p>
              <div className="mt-3 text-sm">
                <p className="font-medium text-slate-700">Students will learn to</p>
                <ul className="mt-1 list-disc pl-5 text-slate-600">
                  {lab.objectives.map((objective) => (
                    <li key={objective}>{objective}</li>
                  ))}
                </ul>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {lab.topics.map((topic) => (
                  <Badge key={topic} tone="brand">
                    {topic}
                  </Badge>
                ))}
                <span className="ml-auto text-xs text-slate-500">Data: {datasetNames[lab.dataset] ?? lab.dataset}</span>
              </div>
            </Card>
          </li>
        ))}
      </ol>
    </>
  );
}
