"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown, CircleCheck, CircleDashed, CircleMinus, CircleX, Clock, MessageSquareText, type LucideIcon } from "lucide-react";
import { Button, cn, Markdown } from "@/components/ui";
import { AnalysisView } from "@/components/workspace";
import type { RevealedAnswer, StudentQuestionResult } from "@/lib/assignments/grade";
import { describeRequirement } from "@/lib/assignments/requirement";
import type { Answer, ChoiceQuestion, Question } from "@/lib/assignments/types";
import type { Dataset } from "@/lib/data/dataset";
import { summarizeSpec } from "@/lib/stats/spec";
import type { AnalysisSpec } from "@/lib/stats/types";
import { formatPoints, isAnswered, points } from "./answers";
import { withUnit } from "./parse-number";
import { QuestionFrame } from "./question-parts";
import { OptionText } from "./question-card";

export type Outcome = "correct" | "partial" | "incorrect" | "blank" | "waiting" | "none";

export function outcomeOf(result: StudentQuestionResult | undefined, answer: Answer | undefined): Outcome {
  if (!result) return "none";
  if (result.score === null) return "waiting";
  if (result.correct) return "correct";
  if (result.score > 0) return "partial";
  return isAnswered(answer) ? "incorrect" : "blank";
}

const LOOK: Record<Exclude<Outcome, "none">, { icon: LucideIcon; label: string; graded: string; className: string }> = {
  correct: { icon: CircleCheck, label: "Correct", graded: "Full points", className: "bg-emerald-100 text-emerald-900" },
  partial: { icon: CircleMinus, label: "Partly correct", graded: "Some points", className: "bg-amber-100 text-amber-900" },
  incorrect: { icon: CircleX, label: "Incorrect", graded: "No points", className: "bg-red-100 text-red-900" },
  blank: { icon: CircleDashed, label: "Not answered", graded: "Not answered", className: "bg-slate-200 text-slate-800" },
  waiting: { icon: Clock, label: "Waiting for your instructor", graded: "Waiting for your instructor", className: "bg-sky-100 text-sky-900" },
};

export function OutcomeBadge({ outcome, written = false }: { outcome: Outcome; written?: boolean }) {
  if (outcome === "none") return null;
  const { icon: Icon, label, graded, className } = LOOK[outcome];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full py-0.5 pr-2.5 pl-1.5 text-xs font-semibold", className)}>
      <Icon className="h-4 w-4" aria-hidden="true" /> {written ? graded : label}
    </span>
  );
}

/** One question after submitting: the student's answer, how it went, and the correct answer once it may be shown. */
export function QuestionResultCard({
  question,
  number,
  answer,
  result,
  revealed,
  datasetId,
  dataset,
  showReadings,
}: {
  question: Question;
  number: number;
  answer: Answer | undefined;
  /** Absent when nothing was submitted. */
  result?: StudentQuestionResult;
  revealed?: RevealedAnswer;
  datasetId: string;
  dataset: Dataset | null;
  /** The assignment's setting: whether an attached analysis is shown with its plain-English reading. */
  showReadings: boolean;
}) {
  const outcome = outcomeOf(result, answer);
  return (
    <QuestionFrame
      question={question}
      number={number}
      status={
        result ? (
          <>
            <OutcomeBadge outcome={outcome} written={question.type === "text"} />
            <span className="tabular text-xs font-medium text-slate-600">
              {result.score === null ? points(result.maxPoints) : `${formatPoints(result.score)} / ${points(result.maxPoints)}`}
            </span>
          </>
        ) : undefined
      }
    >
      <div className="space-y-3">
        <GivenAnswer question={question} answer={answer} revealed={revealed} datasetId={datasetId} dataset={dataset} showReadings={showReadings} />
        {result?.feedback && outcome !== "blank" ? <p className="text-sm font-medium text-slate-900">{result.feedback}</p> : null}
        {result?.comment ? (
          <div className="rounded-lg border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-slate-900">
            <p className="flex items-center gap-1.5 font-semibold text-brand-900">
              <MessageSquareText className="h-4 w-4" aria-hidden="true" /> Comment from your instructor
            </p>
            <p className="mt-1 break-words whitespace-pre-wrap">{result.comment}</p>
          </div>
        ) : null}
        {revealed ? <CorrectAnswer question={question} revealed={revealed} outcome={outcome} dataset={dataset} /> : null}
      </div>
    </QuestionFrame>
  );
}

function Labelled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-xs font-semibold text-slate-600">{label}</p>
      <div className="mt-1 text-sm text-slate-900">{children}</div>
    </div>
  );
}

function GivenAnswer({
  question,
  answer,
  revealed,
  datasetId,
  dataset,
  showReadings,
}: {
  question: Question;
  answer: Answer | undefined;
  revealed?: RevealedAnswer;
  datasetId: string;
  dataset: Dataset | null;
  showReadings: boolean;
}) {
  if (question.type === "choice") {
    return (
      <ChoiceReview
        question={question}
        chosen={answer?.type === "choice" ? answer.optionId : null}
        right={revealed?.type === "choice" ? revealed.optionId : null}
      />
    );
  }
  if (!answer || !isAnswered(answer)) return <p className="text-sm text-slate-600">You did not answer this question.</p>;
  if (answer.type === "numeric") {
    return (
      <Labelled label="Your answer">
        <span className="tabular text-base font-semibold">{withUnit(answer.value ?? 0, question.type === "numeric" ? question.unit : undefined)}</span>
      </Labelled>
    );
  }
  if (answer.type === "text") {
    return (
      <Labelled label="Your answer">
        <p className="rounded-lg bg-slate-50 px-3 py-2 leading-relaxed break-words whitespace-pre-wrap">{answer.text}</p>
      </Labelled>
    );
  }
  if (answer.type === "analysis" && answer.spec) return <AttachedAnalysis spec={answer.spec} datasetId={datasetId} dataset={dataset} showReadings={showReadings} />;
  return null;
}

function ChoiceReview({ question, chosen, right }: { question: ChoiceQuestion; chosen: string | null; right: string | null }) {
  return (
    <div>
      <ul className="space-y-1.5">
        {question.options.map((option) => {
          const mine = option.id === chosen;
          const correct = option.id === right;
          return (
            <li
              key={option.id}
              className={cn(
                "flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border px-3 py-2 text-sm",
                correct ? "border-emerald-400 bg-emerald-50" : mine ? "border-slate-400 bg-slate-100" : "border-slate-200 text-slate-600",
              )}
            >
              <span className="min-w-0">
                <OptionText text={option.text} />
              </span>
              {mine || correct ? (
                <span className="flex items-center gap-1 text-xs font-semibold text-slate-800">
                  {correct ? <CircleCheck className="h-4 w-4 text-emerald-700" aria-hidden="true" /> : null}
                  {mine && correct ? "Your answer, correct" : mine ? "Your answer" : "Correct answer"}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {chosen === null ? <p className="mt-2 text-sm text-slate-600">You did not choose an option.</p> : null}
    </div>
  );
}

function AttachedAnalysis({ spec, datasetId, dataset, showReadings }: { spec: AnalysisSpec; datasetId: string; dataset: Dataset | null; showReadings: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Labelled label="The analysis you attached">
      <p className="break-words">{summarizeSpec(spec, dataset ?? undefined)}</p>
      <Button size="sm" variant="secondary" className="mt-2" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? "Hide this analysis" : "Show this analysis"}
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </Button>
      {open ? (
        <div className="mt-3">
          <AnalysisView datasetId={datasetId} spec={spec} showReading={showReadings} />
        </div>
      ) : null}
    </Labelled>
  );
}

function CorrectAnswer({
  question,
  revealed,
  outcome,
  dataset,
}: {
  question: Question;
  revealed: RevealedAnswer;
  outcome: Outcome;
  dataset: Dataset | null;
}) {
  const explanation = revealed.type === "text" ? undefined : revealed.explanation;
  let answer: ReactNode = null;
  let title = "Correct answer";
  switch (revealed.type) {
    case "numeric": {
      const unit = question.type === "numeric" ? question.unit : undefined;
      const tidy = (value: number) => withUnit(Number(value.toPrecision(12)), unit);
      answer = (
        <p>
          <span className="tabular text-base font-semibold">{tidy(revealed.value)}</span>
          {revealed.tolerance > 0 ? (
            <span className="text-slate-600">
              {" "}
              (anything from {tidy(revealed.value - revealed.tolerance)} to {tidy(revealed.value + revealed.tolerance)} is right)
            </span>
          ) : null}
        </p>
      );
      break;
    }
    case "analysis":
      title = "What the question asked for";
      answer = <p>{describeRequirement(revealed.requirement, dataset ?? undefined)}</p>;
      break;
    case "text":
      if (!revealed.sampleAnswer) return null;
      title = "Example of a good answer";
      answer = <Markdown>{revealed.sampleAnswer}</Markdown>;
      break;
    case "choice":
      // The right option is marked in the list above.
      if (!explanation) return null;
      title = "Why";
      break;
  }
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900">
      <p className="text-xs font-semibold text-slate-600">{title}</p>
      <div className="mt-1 space-y-1.5">
        {answer}
        {explanation ? <Markdown className={outcome === "correct" ? "text-slate-700" : undefined}>{explanation}</Markdown> : null}
      </div>
    </div>
  );
}
