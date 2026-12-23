"use client";

import { CircleCheck, Clock, Eye, RotateCcw, TriangleAlert, type LucideIcon } from "lucide-react";
import { Alert, Button, Modal } from "@/components/ui";
import type { NumberedQuestion } from "./answers";
import { attemptLabel } from "./rules";

export function SubmitDialog({
  open,
  onClose,
  onSubmit,
  onGo,
  pending,
  error,
  attempt,
  maxAttempts,
  total,
  unanswered,
  unreadable,
  late,
  after,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: () => void;
  /** Close and show this question. */
  onGo: (questionId: string) => void;
  pending: boolean;
  error: string | null;
  attempt: number;
  maxAttempts: number | null;
  total: number;
  unanswered: NumberedQuestion[];
  /** Question ids whose number box holds something that is not a number. */
  unreadable: ReadonlySet<string>;
  late: boolean;
  after: { attempts: string; answers: string } | null;
}) {
  // The attempt went through but its reply got lost on the way.
  const alreadyIn = error !== null && /already been submitted/i.test(error);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={alreadyIn ? attemptLabel(attempt, maxAttempts) : `Submit ${attemptLabel(attempt, maxAttempts).toLowerCase()}?`}
      footer={
        alreadyIn ? (
          <Button onClick={() => window.location.reload()}>See my result</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={pending}>
              Keep working
            </Button>
            <Button onClick={onSubmit} disabled={pending}>
              {pending ? "Submitting…" : unanswered.length > 0 ? "Submit anyway" : "Submit"}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4 text-sm text-slate-800">
        {error ? (
          <Alert tone={alreadyIn ? "info" : "error"} title={alreadyIn ? "This attempt is already in" : "Not submitted yet"}>
            {alreadyIn ? "It was submitted a moment ago." : error}
          </Alert>
        ) : null}

        {alreadyIn ? null : unanswered.length === 0 ? (
          <Line icon={CircleCheck} tone="text-emerald-700">
            You answered {total === 1 ? "the question" : `all ${total} questions`}.
          </Line>
        ) : (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
            <p className="flex items-center gap-2 font-semibold">
              <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              {unanswered.length === total ? "You have not answered anything yet" : `${unanswered.length} of ${total} questions ${unanswered.length === 1 ? "has" : "have"} no answer`}
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {unanswered.map(({ number, question }) => (
                <li key={question.id}>
                  <Button size="sm" variant="secondary" onClick={() => onGo(question.id)} disabled={pending}>
                    Question {number}
                    {unreadable.has(question.id) ? <span className="font-normal text-slate-600">(not a number)</span> : null}
                  </Button>
                </li>
              ))}
            </ul>
            <p className="mt-2">Unanswered questions earn no points.</p>
          </div>
        )}

        {after && !alreadyIn ? (
          <>
            <Line icon={RotateCcw}>{after.attempts}</Line>
            <Line icon={Eye}>{after.answers}</Line>
          </>
        ) : null}
        {late && !alreadyIn ? <Line icon={Clock}>The due date has passed, so this will be marked late.</Line> : null}
      </div>
    </Modal>
  );
}

function Line({ icon: Icon, tone = "text-slate-500", children }: { icon: LucideIcon; tone?: string; children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2.5">
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone}`} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
