"use client";

import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { Button, Card } from "@/components/ui";
import type { Answers, AssignmentContent } from "@/lib/assignments/types";
import { AssignmentIntro } from "./question-parts";
import { Workbench } from "./workbench";

export interface AssignmentPreviewProps {
  title: string;
  description: string;
  /** The assignment's dataset: the workspace loads this one. */
  datasetId: string;
  /** Student-safe content: no answer keys. */
  content: AssignmentContent;
  /** The assignment's setting, so the preview shows the workspace as students will get it. */
  showReadings: boolean;
}

/**
 * What a student sees when doing an assignment, for an instructor to try out: the questions beside the
 * workspace, with every input working, but nothing is saved, submitted or graded.
 */
export function AssignmentPreview({ title, description, datasetId, content, showReadings }: AssignmentPreviewProps) {
  const [answers, setAnswers] = useState<Answers>({});
  const [round, setRound] = useState(0);
  return (
    <section aria-label={`Preview of ${title}`} className="flex h-[calc(100dvh-9rem)] min-h-[34rem] flex-col overflow-hidden rounded-xl border border-slate-300 bg-slate-50 shadow-sm">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
        <h2 className="min-w-0 truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg" title={title}>
          {title}
        </h2>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            setAnswers({});
            setRound(round + 1);
          }}
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" /> Start over
        </Button>
      </header>
      <Workbench
        key={round}
        className="flex-1"
        content={content}
        datasetId={datasetId}
        answers={answers}
        showReadings={showReadings}
        onAnswer={(id, answer) => setAnswers((current) => ({ ...current, [id]: answer }))}
        intro={<AssignmentIntro description={description} />}
        outro={
          <Card className="px-5 py-4 text-sm text-slate-600">
            Students see a <span className="font-semibold text-slate-900">Submit for grading</span> button here.
          </Card>
        }
      />
    </section>
  );
}
