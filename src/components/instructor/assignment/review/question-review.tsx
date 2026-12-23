"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, CircleDashed, Clock, Minus, X } from "lucide-react";
import { AnalysisView } from "@/components/workspace";
import { describeRequirement } from "@/lib/assignments/requirement";
import { isPending } from "@/lib/assignments/grade";
import type { Answer, AnswerKey, Question, QuestionResult } from "@/lib/assignments/types";
import type { Dataset } from "@/lib/data/dataset";
import { Badge, Button, Card, cn, Input, Markdown, Spinner, Textarea } from "@/components/ui";
import { describe, LabeledField } from "../field";
import { describeNumericKey, formatExact, formatNumber, plural } from "../format";

export interface GradeDraft {
  /** Empty means: no score set by hand. */
  score: string;
  comment: string;
}

export function QuestionReview({
  question,
  number,
  answer,
  answerKey,
  graded,
  earned,
  datasetId,
  dataset,
  draft,
  dirty,
  error,
  justSaved,
  pending,
  nextLabel,
  onChange,
  onSave,
  onSaveAndNext,
}: {
  question: Question;
  number: number;
  answer: Answer | undefined;
  answerKey: AnswerKey | undefined;
  graded: QuestionResult | undefined;
  earned: number;
  datasetId: string;
  dataset: Dataset | null;
  draft: GradeDraft;
  dirty: boolean;
  error?: string;
  justSaved: boolean;
  pending: boolean;
  nextLabel: string;
  onChange: (change: Partial<GradeDraft>) => void;
  onSave: () => void;
  onSaveAndNext: () => void;
}) {
  const waiting = graded ? isPending(graded) : false;
  const byHand = graded?.manualScore !== null && graded?.manualScore !== undefined;
  const wrote = question.type === "text" && answer?.type === "text" && answer.text.trim() !== "";
  // Written answers are graded by hand, so their form is always there. Elsewhere it is an exception, opened on request.
  const [opened, setOpened] = useState(byHand || Boolean(graded?.comment));
  const grading = wrote || waiting || opened;

  return (
    <Card id={`review-${question.id}`} className={cn("scroll-mt-28", waiting && "border-amber-300 ring-1 ring-amber-300")}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Question {number}</h3>
          {graded ? <Verdict graded={graded} waiting={waiting} earned={earned} /> : null}
          {byHand ? <Badge tone="brand">Score set by you</Badge> : null}
        </div>
        <p className="tabular text-sm text-slate-600">
          {waiting ? (
            <>Worth {plural(question.points, "point")}</>
          ) : (
            <>
              <span className="font-semibold text-slate-900">{formatNumber(earned)}</span> / {plural(graded?.maxPoints ?? question.points, "point")}
            </>
          )}
        </p>
      </div>

      <div className="space-y-4 px-5 py-4">
        <Markdown>{question.prompt}</Markdown>
        <div className={cn("grid gap-4", question.type !== "analysis" && "md:grid-cols-2")}>
          <Panel
            title="Student’s answer"
            className={waiting ? "border-amber-200 bg-amber-50/60" : question.type === "analysis" ? "!border-0 !p-0" : "border-slate-200 bg-white"}
          >
            <StudentAnswer question={question} answer={answer} datasetId={datasetId} />
            {graded?.feedback && graded.feedback !== "No answer given." ? (
              <p className="mt-3 text-sm text-slate-600">
                <span className="font-medium text-slate-700">Feedback the student saw:</span> {graded.feedback}
              </p>
            ) : null}
          </Panel>
          <Panel title={question.type === "text" ? "What to look for" : "Answer key"} className="border-slate-200 bg-slate-50">
            <KeyView question={question} answerKey={answerKey} dataset={dataset} />
          </Panel>
        </div>

        {graded && grading ? (
          <GradeForm
            id={question.id}
            graded={graded}
            draft={draft}
            dirty={dirty}
            error={error}
            justSaved={justSaved}
            pending={pending}
            nextLabel={nextLabel}
            onChange={onChange}
            onSave={onSave}
            onSaveAndNext={onSaveAndNext}
          />
        ) : graded ? (
          <Button variant="ghost" size="sm" className="-ml-3 !text-brand-700" onClick={() => setOpened(true)}>
            Change the score or leave a comment
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

function Verdict({ graded, waiting, earned }: { graded: QuestionResult; waiting: boolean; earned: number }) {
  const icon = "mr-1 h-3.5 w-3.5";
  if (waiting) {
    return (
      <Badge tone="amber">
        <Clock className={icon} aria-hidden="true" /> Waiting for your grade
      </Badge>
    );
  }
  if (graded.feedback === "No answer given.") {
    return (
      <Badge tone={graded.correct ? "green" : "neutral"}>
        <CircleDashed className={icon} aria-hidden="true" /> No answer
      </Badge>
    );
  }
  if (graded.correct) {
    return (
      <Badge tone="green">
        <Check className={icon} aria-hidden="true" /> {graded.autoScore === null ? "Full marks" : "Correct"}
      </Badge>
    );
  }
  if (earned > 0) {
    return (
      <Badge tone="amber">
        <Minus className={icon} aria-hidden="true" /> {graded.autoScore === null ? "Partial marks" : "Partly correct"}
      </Badge>
    );
  }
  return (
    <Badge tone="red">
      <X className={icon} aria-hidden="true" /> {graded.autoScore === null ? "No marks" : "Incorrect"}
    </Badge>
  );
}

function Panel({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("min-w-0 rounded-lg border px-4 py-3", className)}>
      <h4 className="mb-1.5 text-xs font-semibold text-slate-600">{title}</h4>
      {children}
    </div>
  );
}

function StudentAnswer({ question, answer, datasetId }: { question: Question; answer: Answer | undefined; datasetId: string }) {
  const blank = <p className="text-sm italic text-slate-500">Left blank</p>;
  if (!answer || answer.type !== question.type) return blank;
  switch (answer.type) {
    case "numeric": {
      if (answer.value === null) return blank;
      const unit = question.type === "numeric" ? question.unit : undefined;
      return (
        <p className="tabular text-lg font-semibold text-slate-900">
          {formatExact(answer.value)}
          {unit ? <span className="text-sm font-normal text-slate-600">{unit === "%" ? "%" : ` ${unit}`}</span> : null}
        </p>
      );
    }
    case "choice": {
      if (answer.optionId === null) return blank;
      const option = question.type === "choice" ? question.options.find((item) => item.id === answer.optionId) : undefined;
      return <p className="text-sm font-medium text-slate-900">{option ? option.text : "An option you have since removed"}</p>;
    }
    case "analysis":
      return answer.spec ? <AnalysisView datasetId={datasetId} spec={answer.spec} /> : blank;
    case "text":
      return answer.text.trim() ? <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">{answer.text}</p> : blank;
  }
}

function KeyView({ question, answerKey, dataset }: { question: Question; answerKey: AnswerKey | undefined; dataset: Dataset | null }) {
  if (!answerKey) return <p className="text-sm text-slate-600">This question has no answer key.</p>;
  if (answerKey.type === "text") {
    return (
      <div className="space-y-3">
        {answerKey.rubric ? <Markdown>{answerKey.rubric}</Markdown> : <p className="text-sm text-slate-500">You did not write a rubric for this question.</p>}
        {answerKey.sampleAnswer ? (
          <div>
            <h5 className="mb-1 text-xs font-semibold text-slate-600">Sample answer</h5>
            <Markdown>{answerKey.sampleAnswer}</Markdown>
          </div>
        ) : null}
      </div>
    );
  }
  let correct: string;
  if (answerKey.type === "numeric") {
    correct = describeNumericKey(answerKey, question.type === "numeric" ? question.unit : undefined);
  } else if (answerKey.type === "choice") {
    correct = (question.type === "choice" && question.options.find((option) => option.id === answerKey.optionId)?.text) || "No correct option is set";
  } else {
    correct = describeRequirement(answerKey.requirement, dataset ?? undefined);
  }
  return (
    <div className="space-y-2">
      <p className="tabular text-sm font-medium text-slate-900">{correct.replace(/^exactly/, "Exactly")}</p>
      {answerKey.explanation ? <Markdown className="!text-slate-600">{answerKey.explanation}</Markdown> : null}
    </div>
  );
}

function GradeForm({
  id,
  graded,
  draft,
  dirty,
  error,
  justSaved,
  pending,
  nextLabel,
  onChange,
  onSave,
  onSaveAndNext,
}: {
  id: string;
  graded: QuestionResult;
  draft: GradeDraft;
  dirty: boolean;
  error?: string;
  justSaved: boolean;
  pending: boolean;
  nextLabel: string;
  onChange: (change: Partial<GradeDraft>) => void;
  onSave: () => void;
  onSaveAndNext: () => void;
}) {
  const written = graded.autoScore === null;
  const primaryNext = written;
  const submit = primaryNext ? onSaveAndNext : onSave;

  function onCommentKey(event: KeyboardEvent) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (!pending) submit();
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) submit();
      }}
      className="space-y-3 border-t border-slate-200 pt-4"
    >
      <div className="grid gap-4 sm:grid-cols-[9rem_minmax(0,1fr)]">
        <LabeledField
          id={`score-${id}`}
          label={`Score out of ${formatNumber(graded.maxPoints)}`}
          error={error}
          help={written ? "Empty: still to be graded." : `Empty: keep the automatic score (${formatNumber(graded.autoScore!)}).`}
        >
          <Input
            {...describe(`score-${id}`, error)}
            inputMode="decimal"
            autoComplete="off"
            readOnly={pending}
            value={draft.score}
            onChange={(event) => onChange({ score: event.target.value })}
            className="tabular"
          />
        </LabeledField>
        <LabeledField id={`comment-${id}`} label="Comment for the student" optional>
          <Textarea
            {...describe(`comment-${id}`)}
            rows={2}
            maxLength={5000}
            readOnly={pending}
            value={draft.comment}
            onChange={(event) => onChange({ comment: event.target.value })}
            onKeyDown={onCommentKey}
            className="field-sizing-content max-h-60"
          />
        </LabeledField>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {primaryNext ? (
          <Button type="submit" disabled={pending}>
            {pending ? <Spinner label="Saving" /> : null}
            {nextLabel}
          </Button>
        ) : null}
        <Button type={primaryNext ? "button" : "submit"} variant="secondary" disabled={pending || !dirty} onClick={primaryNext ? onSave : undefined}>
          Save
        </Button>
        <p role="status" className="text-sm">
          {dirty ? <span className="text-slate-600">Not saved yet</span> : justSaved ? <span className="font-medium text-emerald-800">Saved</span> : null}
        </p>
        {primaryNext ? <p className="ml-auto hidden text-xs text-slate-500 sm:block">Press Enter in the score box, or Ctrl+Enter in the comment, to save and go on.</p> : null}
      </div>
    </form>
  );
}
