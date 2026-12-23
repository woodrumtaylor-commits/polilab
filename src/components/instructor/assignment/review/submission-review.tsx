"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, CheckCheck } from "lucide-react";
import { earnedPoints, isPending, percentOf, questionsOf } from "@/lib/assignments/grade";
import { gradeQuestionAction } from "@/lib/server/actions/grading";
import type { SubmissionForGrading } from "@/lib/server/grading";
import type { GradeResult } from "@/lib/assignments/types";
import { useDataset } from "@/components/workspace/use-dataset";
import { Badge, ButtonLink, Card, cn } from "@/components/ui";
import { callAction } from "../call-action";
import { parseNumber } from "../editor/draft";
import { formatNumber, formatPercent, plural } from "../format";
import { LocalTime } from "../local-time";
import { useUnsavedGuard } from "../use-unsaved-guard";
import { QuestionReview, type GradeDraft } from "./question-review";

function savedDraft(result: GradeResult, id: string): GradeDraft {
  const graded = result.questions[id];
  return { score: graded?.manualScore === null || graded?.manualScore === undefined ? "" : String(graded.manualScore), comment: graded?.comment ?? "" };
}

const same = (a: GradeDraft, b: GradeDraft) => a.score.trim() === b.score.trim() && a.comment.trim() === b.comment.trim();

/** One submitted attempt: every answer beside its key, with the instructor's scores and comments. */
export function SubmissionReview({ submission }: { submission: SubmissionForGrading }) {
  const { assignment, course, student, attempts, nextToGrade } = submission;
  const router = useRouter();
  const data = useDataset(assignment.datasetId);
  const [result, setResult] = useState(submission.result);
  /** Only questions whose score or comment is being changed. */
  const [drafts, setDrafts] = useState<Record<string, GradeDraft>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savedId, setSavedId] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  const questions = questionsOf(assignment.content);
  const base = `/instructor/courses/${course.id}/assignments/${assignment.id}/submissions`;
  const draftOf = (id: string) => drafts[id] ?? savedDraft(result, id);
  const isDirty = (id: string) => id in drafts && !same(drafts[id], savedDraft(result, id));
  const dirtyIds = questions.map((question) => question.id).filter(isDirty);
  const waiting = questions.filter((question) => result.questions[question.id] && isPending(result.questions[question.id]));
  const guard = useUnsavedGuard(dirtyIds.length > 0, "You typed a score or comment but did not save it.");

  // Grading a class: start at the first answer that needs a score, ready to type.
  // The analyses above it load a moment later and push it down, so keep it in view until the instructor does something.
  const firstWaiting = useRef(waiting[0]?.id);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = firstWaiting.current;
    if (!id || !page.current) return;
    focusScore(id);
    const observer = new ResizeObserver(() => scrollToQuestion(id));
    observer.observe(page.current);
    const stop = () => observer.disconnect();
    const events = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    for (const name of events) window.addEventListener(name, stop, { once: true, passive: true });
    return () => {
      stop();
      for (const name of events) window.removeEventListener(name, stop);
    };
  }, []);

  /** Saves the given questions one after another. Returns the new result, or null after showing an error. */
  async function save(ids: string[]): Promise<GradeResult | null> {
    let latest = result;
    for (const id of ids) {
      const { score, comment } = draftOf(id);
      const manualScore = score.trim() === "" ? null : parseNumber(score);
      const max = latest.questions[id]?.maxPoints ?? 0;
      if (score.trim() !== "" && (manualScore === null || manualScore < 0 || manualScore > max)) {
        return fail(id, `Enter a number from 0 to ${formatNumber(max)}, or leave the score empty.`);
      }
      const response = await callAction(() => gradeQuestionAction(submission.id, { questionId: id, manualScore, comment }));
      if (!response.ok) return fail(id, response.error);
      latest = response.result;
      setResult(latest);
      setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([key]) => key !== id)));
      setErrors((all) => ({ ...all, [id]: "" }));
      setSavedId(id);
    }
    return latest;
  }

  function fail(id: string, text: string): null {
    setErrors((all) => ({ ...all, [id]: text }));
    requestAnimationFrame(() => focusScore(id));
    return null;
  }

  function saveOne(id: string) {
    startTransition(async () => {
      await save([id]);
    });
  }

  /** Saves everything typed on this page, then goes to the next written answer: in this attempt, or the next student's. */
  function saveAndNext(id: string) {
    const graded = result.questions[id];
    if (graded && isPending(graded) && draftOf(id).score.trim() === "") {
      fail(id, `Enter a score from 0 to ${formatNumber(graded.maxPoints)} first.`);
      return;
    }
    startTransition(async () => {
      const latest = await save(dirtyIds);
      if (!latest) return;
      const at = questions.findIndex((question) => question.id === id);
      const left = [...questions.slice(at + 1), ...questions.slice(0, at)].find((question) => {
        const item = latest.questions[question.id];
        return item && isPending(item);
      });
      if (left) {
        requestAnimationFrame(() => focusScore(left.id));
      } else if (nextToGrade) {
        guard.release();
        startTransition(() => router.push(`${base}/${nextToGrade}`));
      } else {
        setDone(true);
      }
    });
  }

  const percent = percentOf(result.score, result.maxScore);
  const thisAttempt = attempts.find((attempt) => attempt.submissionId === submission.id);

  return (
    <div ref={page} className="space-y-4">
      <div className="sticky top-0 z-30 -mx-4 border-b border-slate-200 bg-slate-50/95 px-4 pb-3 pt-2 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-slate-900">{student.name}</h1>
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
              <span>
                Attempt {submission.attempt}
                {submission.submittedAt ? (
                  <>
                    , submitted <LocalTime value={submission.submittedAt} />
                  </>
                ) : null}
              </span>
              {submission.late ? <Badge tone="amber">Late</Badge> : null}
            </p>
          </div>
          <div aria-live="polite" className="sm:text-right">
            <p className="tabular text-2xl font-semibold tracking-tight text-slate-900">
              {formatNumber(result.score)} <span className="text-base font-normal text-slate-500">/ {formatNumber(result.maxScore)}</span>
              <span className="ml-2 text-base font-medium text-slate-600">{formatPercent(percent)}</span>
            </p>
            {waiting.length > 0 ? (
              <p className="text-sm font-medium text-amber-800">{plural(waiting.length, "answer")} waiting for your grade</p>
            ) : (
              <p className="text-sm text-slate-600">Fully graded</p>
            )}
          </div>
        </div>
      </div>

      {attempts.length > 1 ? (
        <nav aria-label={`Attempts by ${student.name}`} className="flex flex-wrap items-center gap-2">
          {attempts.map((attempt) => {
            const current = attempt.submissionId === submission.id;
            return (
              <Link
                key={attempt.submissionId}
                href={`${base}/${attempt.submissionId}`}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "tabular inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm",
                  current ? "border-brand-500 bg-brand-50 font-medium text-brand-900" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
                )}
              >
                Attempt {attempt.attempt}: {formatNumber(current ? result.score : attempt.score)} / {formatNumber(attempt.maxScore)}
                {attempt.isBest ? <Badge tone="green">Counts</Badge> : null}
                {attempt.late ? <Badge tone="amber">Late</Badge> : null}
              </Link>
            );
          })}
          <p className="text-xs text-slate-500">
            {thisAttempt?.isBest ? "The best attempt counts. You are looking at it." : "The best attempt counts. This is not the one that counts now."}
          </p>
        </nav>
      ) : null}

      {done && waiting.length === 0 ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4">
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-900">
            <CheckCheck className="h-5 w-5" aria-hidden="true" /> Saved. No more written answers are waiting for you.
          </p>
          <ButtonLink href={base} size="sm">
            See the class results
          </ButtonLink>
        </div>
      ) : null}

      {assignment.content.sections.map((section) =>
          section.questions.length === 0 ? null : (
            <section key={section.id} aria-label={section.title || "Questions"} className="space-y-3">
              {section.title ? <h2 className="pt-2 text-lg font-semibold tracking-tight text-slate-900">{section.title}</h2> : null}
              {section.questions.map((question) => {
                const graded = result.questions[question.id];
                const othersWaiting = waiting.some((item) => item.id !== question.id);
                return (
                  <QuestionReview
                    key={question.id}
                    question={question}
                    number={questions.indexOf(question) + 1}
                    answer={Object.hasOwn(submission.answers, question.id) ? submission.answers[question.id] : undefined}
                    answerKey={Object.hasOwn(assignment.keys, question.id) ? assignment.keys[question.id] : undefined}
                    graded={graded}
                    earned={graded ? earnedPoints(graded) : 0}
                    datasetId={assignment.datasetId}
                    dataset={data.status === "ready" ? data.dataset : null}
                    draft={draftOf(question.id)}
                    dirty={isDirty(question.id)}
                    error={errors[question.id] || undefined}
                    justSaved={savedId === question.id && !isDirty(question.id)}
                    pending={pending}
                    nextLabel={othersWaiting ? "Save and next answer" : nextToGrade ? "Save and next student" : "Save and finish"}
                    onChange={(change) => {
                      setDrafts({ ...drafts, [question.id]: { ...draftOf(question.id), ...change } });
                      setErrors({ ...errors, [question.id]: "" });
                      setSavedId(null);
                    }}
                    onSave={() => saveOne(question.id)}
                    onSaveAndNext={() => saveAndNext(question.id)}
                  />
                );
              })}
            </section>
          ),
      )}

      {nextToGrade && waiting.length === 0 ? (
        <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <p className="text-sm text-slate-600">Another student has written answers waiting for you.</p>
          <ButtonLink href={`${base}/${nextToGrade}`} variant="secondary">
            Next to grade <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </Card>
      ) : null}
      {guard.dialog}
    </div>
  );
}

function scrollToQuestion(questionId: string) {
  document.getElementById(`review-${questionId}`)?.scrollIntoView({ block: "center" });
}

function focusScore(questionId: string) {
  const input = document.getElementById(`score-${questionId}`);
  if (input instanceof HTMLInputElement) {
    input.focus({ preventScroll: true });
    input.select();
  }
  scrollToQuestion(questionId);
}
