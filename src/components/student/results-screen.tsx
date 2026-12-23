"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, Eye, RotateCcw } from "lucide-react";
import { Alert, Badge, Button, ButtonLink, Card, cn, PageContainer } from "@/components/ui";
import { useDataset } from "@/components/workspace/use-dataset";
import { percentOf, type StudentAttemptView } from "@/lib/assignments/grade";
import type { Answers, AssignmentContent } from "@/lib/assignments/types";
import type { StudentAssignmentView } from "@/lib/server/student";
import { answerTo, formatPoints, numberQuestions, points } from "./answers";
import { DueDate, LocalTime } from "./local-time";
import { outcomeOf, QuestionResultCard } from "./question-result";
import { AssignmentIntro, questionDomId, SectionIntro } from "./question-parts";
import { attemptLabel, whenAnswersShow } from "./rules";
import { percentText, ScoreBar } from "./score";

/** The results of submitted attempts. */
export function ResultsScreen({
  view,
  shown,
  onShow,
  onWork,
  hasDraft,
  justSubmitted,
}: {
  view: StudentAssignmentView;
  /** The attempt on screen. */
  shown: StudentAttemptView;
  onShow: (attempt: number) => void;
  /** Starts or continues the next attempt. */
  onWork: () => void;
  /** The next attempt has already been started. */
  hasDraft: boolean;
  justSubmitted: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!justSubmitted) return;
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [justSubmitted]);

  const questions = numberQuestions(view.content);
  const toImprove = questions.filter(({ question }) =>
    ["partial", "incorrect", "blank"].includes(outcomeOf(shown.questions[question.id], answerTo(question, shown.answers))),
  );
  const canWork = view.blocked === null;
  const percent = percentOf(shown.score, shown.maxScore);
  const perfect = toImprove.length === 0 && shown.pendingManual === 0;
  const counts = shown.attempt === view.bestAttempt;

  const workButton = canWork ? (
    <Button variant={hasDraft || toImprove.length > 0 ? "primary" : "secondary"} onClick={onWork}>
      <RotateCcw className="h-4 w-4" aria-hidden="true" /> {hasDraft ? `Continue attempt ${view.currentAttempt}` : "Try again"}
    </Button>
  ) : null;

  return (
    <PageContainer className="!max-w-3xl">
      <CourseLink course={view.course} />
      <h1 ref={heading} tabIndex={-1} className="text-2xl font-semibold tracking-tight text-slate-900 outline-none">
        {view.title}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        <DueDate iso={view.dueAt} />
      </p>

      {view.attempts.length > 1 ? (
        <div role="group" aria-label="Attempts" className="mt-5 flex flex-wrap gap-2">
          {view.attempts.map((item) => {
            const active = item.attempt === shown.attempt;
            return (
              <button
                key={item.attempt}
                type="button"
                aria-pressed={active}
                onClick={() => onShow(item.attempt)}
                className={cn(
                  "rounded-lg border px-3 py-1.5 text-left text-sm",
                  active ? "border-brand-500 bg-brand-50 text-brand-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                )}
              >
                <span className="font-medium">Attempt {item.attempt}</span>
                <span className="tabular ml-2 text-slate-600">
                  {formatPoints(item.score)}/{formatPoints(item.maxScore)}
                </span>
                {item.attempt === view.bestAttempt ? <span className="ml-2 text-xs font-semibold text-brand-700">Counts</span> : null}
              </button>
            );
          })}
        </div>
      ) : null}

      <Card className="mt-4 px-5 py-5 sm:px-6">
        <div role={justSubmitted ? "status" : undefined}>
          <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <span>{attemptLabel(shown.attempt, view.maxAttempts)}</span>
            {shown.submittedAt ? (
              <span>
                submitted <LocalTime iso={shown.submittedAt} />
              </span>
            ) : null}
            {shown.late ? <Badge tone="amber">Late</Badge> : null}
          </div>
          <p className="mt-2 text-lg font-semibold text-slate-900">
            {perfect
              ? "Everything is right. Well done!"
              : toImprove.length === 0
                ? "Everything graded so far is right."
                : justSubmitted ? "Submitted. Here is how it went." : "Your result"}
          </p>
          <p className="tabular mt-1 flex flex-wrap items-baseline gap-x-3">
            <span className="text-3xl font-semibold tracking-tight">
              {formatPoints(shown.score)} / {points(shown.maxScore)}
            </span>
            {percent !== null ? <span className="text-lg text-slate-600">{percentText(percent)}{shown.pendingManual > 0 ? " so far" : ""}</span> : null}
          </p>
        </div>
        <ScoreBar percent={percent ?? 0} className="mt-3" />

        <div className="mt-4 space-y-2 text-sm text-slate-700">
          {shown.pendingManual > 0 ? (
            <p>
              {shown.pendingManual === 1 ? "One written answer is" : `${shown.pendingManual} written answers are`} waiting for your instructor, so your score
              can still go up.
            </p>
          ) : null}
          {view.attempts.length > 1 ? (
            <p>
              {counts
                ? "This attempt has your best score, so it is the one that counts."
                : `Attempt ${view.bestAttempt} has your best score, so that one counts.`}
            </p>
          ) : null}
          {toImprove.length > 0 ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
              <span>Worth another look:</span>
              {toImprove.map(({ number, question }) => (
                <a
                  key={question.id}
                  href={`#${questionDomId(question.id)}`}
                  className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  Question {number}
                </a>
              ))}
            </div>
          ) : null}
          {shown.revealed === null ? (
            <p className="flex items-start gap-2">
              <Eye className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" /> {whenAnswersShow(view)}
            </p>
          ) : null}
        </div>

        {canWork ? (
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
            {workButton}
            <p className="text-sm text-slate-600">
              {hasDraft ? "You have already started it." : "Your answers are filled in for you, so you only change what you want to improve."}
            </p>
          </div>
        ) : (
          <p className="mt-4 border-t border-slate-200 pt-4 text-sm text-slate-600">{view.blocked}</p>
        )}
      </Card>

      <ReviewQuestions content={view.content} datasetId={view.datasetId} answers={shown.answers} attempt={shown} showReadings={view.showReadings} />

      <div className="mt-6 flex flex-wrap gap-3">
        {workButton}
        <ButtonLink variant="secondary" href={`/student/courses/${view.course.id}`}>
          Back to {view.course.title}
        </ButtonLink>
      </div>
    </PageContainer>
  );
}

/** Nothing was submitted and nothing can be any more: says why, and shows the questions with any saved answers. */
export function ClosedScreen({ view }: { view: StudentAssignmentView }) {
  return (
    <PageContainer className="!max-w-3xl">
      <CourseLink course={view.course} />
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{view.title}</h1>
      <p className="mt-1 text-sm text-slate-600">
        <DueDate iso={view.dueAt} />
      </p>
      <Alert tone="warning" title="You can no longer submit this assignment" className="mt-5">
        <p>{view.blocked}</p>
        <p className="mt-1">
          You did not submit an attempt{view.draft ? ", but the answers you saved are below" : ""}. If you think this is a mistake, talk to your instructor.
        </p>
      </Alert>
      <div className="mt-6">
        <AssignmentIntro description={view.description} />
      </div>
      <ReviewQuestions content={view.content} datasetId={view.datasetId} answers={view.draft?.answers ?? {}} showReadings={view.showReadings} />
    </PageContainer>
  );
}

function CourseLink({ course }: { course: StudentAssignmentView["course"] }) {
  return (
    <p className="mb-1 text-sm">
      <Link href={`/student/courses/${course.id}`} className="inline-flex items-center gap-1 rounded text-slate-600 hover:text-slate-900 hover:underline">
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> {course.title}
      </Link>
    </p>
  );
}

function ReviewQuestions({
  content,
  datasetId,
  answers,
  attempt,
  showReadings,
}: {
  content: AssignmentContent;
  datasetId: string;
  answers: Answers;
  attempt?: StudentAttemptView;
  showReadings: boolean;
}) {
  const data = useDataset(datasetId);
  const numbers = new Map(numberQuestions(content).map(({ number, question }) => [question.id, number]));
  return (
    <div className="mt-8 space-y-8">
      {content.sections.map((section) => (
        <section key={section.id} className="space-y-4">
          <SectionIntro section={{ ...section, body: undefined }} />
          {section.questions.map((question) => (
            <QuestionResultCard
              key={`${attempt?.attempt ?? 0}:${question.id}`}
              question={question}
              number={numbers.get(question.id)!}
              answer={answerTo(question, answers)}
              result={attempt?.questions[question.id]}
              revealed={attempt?.revealed?.[question.id]}
              datasetId={datasetId}
              dataset={data.status === "ready" ? data.dataset : null}
              showReadings={showReadings}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
