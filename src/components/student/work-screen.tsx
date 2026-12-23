"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Send } from "lucide-react";
import { Alert, Button, Card } from "@/components/ui";
import { isPastDue, type StudentAttemptView } from "@/lib/assignments/grade";
import type { Answers } from "@/lib/assignments/types";
import { saveDraftAction, submitAttemptAction } from "@/lib/server/actions/student";
import type { StudentAssignmentView } from "@/lib/server/student";
import { answerTo, isAnswered, numberQuestions, questionList } from "./answers";
import { DueDate } from "./local-time";
import { AssignmentIntro } from "./question-parts";
import { afterSubmitting, attemptLabel } from "./rules";
import { SaveRefused, SaveStatus } from "./save-status";
import { SubmitDialog } from "./submit-dialog";
import { useDraft } from "./use-draft";
import { Workbench, type WorkbenchHandle } from "./workbench";

const NO_CONNECTION = "We could not reach PoliLab. Your answers are still here: check your internet connection and try again.";

/** Working on an attempt. Mount with a new `key` for each attempt. */
export function WorkScreen({
  view,
  userId,
  answers,
  previous,
  onSubmitted,
  onShowResults,
}: {
  view: StudentAssignmentView;
  userId: string;
  /** What the attempt starts with: the saved draft, or the answers of the last attempt. */
  answers: Answers;
  previous?: StudentAttemptView;
  onSubmitted: (view: StudentAssignmentView) => void;
  /** Present when there are earlier results to look at. */
  onShowResults?: () => void;
}) {
  const attempt = view.currentAttempt;
  const { draft, saver } = useDraft({
    key: `polilab:unsaved:${userId}:${view.id}:${attempt}`,
    answers,
    savedAt: view.draft?.savedAt ?? null,
    save: (latest) => saveDraftAction(view.id, attempt, latest),
  });

  const [unreadable, setUnreadable] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState<{ after: ReturnType<typeof afterSubmitting>; late: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitting = useRef(false);
  const bench = useRef<WorkbenchHandle>(null);

  const questions = numberQuestions(view.content);
  const unanswered = questions.filter(({ question }) => !isAnswered(answerTo(question, draft.answers)));

  function askToSubmit() {
    const now = new Date();
    setError(null);
    setConfirming({ after: afterSubmitting(view, now), late: isPastDue(view, now) });
    setOpen(true);
  }

  async function submit() {
    if (submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError(null);
    await saver.pause();
    let failure = NO_CONNECTION;
    try {
      const result = await submitAttemptAction(view.id, attempt, saver.getSnapshot().answers);
      if (result.ok) {
        saver.finish();
        onSubmitted(result.view);
        return;
      }
      failure = result.error;
    } catch {
      // No answer from the server: say so below.
    }
    submitting.current = false;
    setPending(false);
    setError(failure);
    setOpen(true); // in case the dialog was closed meanwhile
    // Nothing more can be saved to an attempt that is already in.
    if (/already been submitted/i.test(failure)) saver.finish();
    else saver.resume();
  }

  const retry = () => void saver.flush();

  return (
    <div className="flex h-[calc(100dvh-57px)] min-h-[28rem] flex-col">
      <header className="shrink-0 border-b border-slate-200 bg-white px-4 py-2.5 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs text-slate-600">
              <Link href={`/student/courses/${view.course.id}`} className="rounded hover:text-slate-900 hover:underline">
                {view.course.title}
              </Link>
            </p>
            <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 sm:text-lg" title={view.title}>
              {view.title}
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {onShowResults ? (
              <Button variant="ghost" onClick={onShowResults} className="max-sm:hidden">
                Earlier results
              </Button>
            ) : null}
            <Button onClick={askToSubmit}>
              <Send className="h-4 w-4 max-sm:hidden" aria-hidden="true" /> Submit
            </Button>
          </div>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-0.5 text-xs text-slate-600">
          <span className={view.pastDue ? "font-medium text-amber-800" : undefined}>
            <DueDate iso={view.dueAt} />
          </span>
          <span>{attemptLabel(attempt, view.maxAttempts)}</span>
          <SaveStatus draft={draft} onRetry={retry} />
          {onShowResults ? (
            <button type="button" onClick={onShowResults} className="rounded font-medium text-brand-700 underline sm:hidden">
              Earlier results
            </button>
          ) : null}
        </div>
      </header>

      {draft.status === "refused" && draft.error ? (
        <div className="shrink-0 px-4 pt-3 sm:px-6">
          <SaveRefused error={draft.error} onRetry={retry} />
        </div>
      ) : null}

      <Workbench
        className="flex-1"
        content={view.content}
        datasetId={view.datasetId}
        answers={draft.answers}
        epoch={draft.epoch}
        previous={previous?.questions}
        storageKey={`polilab:workspace:${userId}:${view.id}`}
        showReadings={view.showReadings}
        ref={bench}
        onAnswer={(id, answer) => saver.change(id, answer)}
        onUnreadable={(id, bad) =>
          setUnreadable((current) => {
            if (current.has(id) === bad) return current;
            const next = new Set(current);
            if (bad) next.add(id);
            else next.delete(id);
            return next;
          })
        }
        intro={
          <div className="space-y-3">
            {draft.recovered ? (
              <Alert tone="info">We brought back your latest answers from this browser. They had not been saved yet.</Alert>
            ) : null}
            {previous ? (
              <p className="text-sm text-slate-700">
                We filled in your answers from attempt {previous.attempt}. Change what you want to improve, then submit again. Your best score counts.
              </p>
            ) : null}
            <AssignmentIntro description={view.description} />
            <LateRule view={view} />
          </div>
        }
        outro={
          <Card className="px-5 py-4">
            {unanswered.length === 0 ? (
              <>
                <p className="text-sm font-semibold text-slate-900">You have answered every question.</p>
                <p className="mt-1 text-sm text-slate-600">Look over your answers, then submit them for grading.</p>
              </>
            ) : (
              <>
                <p className="text-sm font-semibold text-slate-900">Still to do: {questionList(unanswered.map((item) => item.number))}</p>
                <p className="mt-1 text-sm text-slate-600">You can leave and come back. Nothing is graded until you submit.</p>
              </>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant={unanswered.length === 0 ? "primary" : "secondary"} onClick={askToSubmit}>
                Submit for grading
              </Button>
              {unanswered.length > 0 ? (
                <Button variant="ghost" onClick={() => bench.current?.showQuestion(unanswered[0].question.id)}>
                  Go to question {unanswered[0].number} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              ) : null}
            </div>
          </Card>
        }
      />

      <SubmitDialog
        open={open}
        onClose={() => setOpen(false)}
        onSubmit={submit}
        onGo={(id) => {
          setOpen(false);
          // After the dialog has closed and given its focus back.
          setTimeout(() => bench.current?.showQuestion(id), 50);
        }}
        pending={pending}
        error={error}
        attempt={attempt}
        maxAttempts={view.maxAttempts}
        total={questions.length}
        unanswered={unanswered}
        unreadable={unreadable}
        late={confirming?.late ?? false}
        after={confirming?.after ?? null}
      />
    </div>
  );
}

function LateRule({ view }: { view: StudentAssignmentView }) {
  if (!view.dueAt) return null;
  if (view.pastDue) return <Alert tone="warning">The due date has passed. You can still submit, and it will be marked late.</Alert>;
  if (view.lockAfterDue)
    return <p className="text-sm font-medium text-slate-900">Submit before the due date: late work is not accepted, and unsubmitted answers are not graded.</p>;
  return null;
}
