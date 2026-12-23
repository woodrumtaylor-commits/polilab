"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Eye, Inbox, Trash2 } from "lucide-react";
import type { AssignmentSettings } from "@/lib/assignments/types";
import { deleteAssignmentAction, setAssignmentPublishedAction } from "@/lib/server/actions/assignments";
import { Alert, Badge, Button, ButtonLink, Card } from "@/components/ui";
import { callAction } from "../call-action";
import { ConfirmDialog } from "../confirm-dialog";
import { plural } from "../format";
import { LocalTime } from "../local-time";
import { attemptsSentence, revealSentence } from "./settings";

type Dialog = "publish" | "unpublish" | "delete" | "delete-work" | null;

/** Draft or published, and everything that affects the assignment as a whole. */
export function StatusCard({
  assignmentId,
  courseId,
  title,
  published,
  settings,
  questionCount,
  maxScore,
  submissionCount,
  unsaved,
  onLeave,
}: {
  assignmentId: string;
  courseId: string;
  title: string;
  published: boolean;
  settings: AssignmentSettings;
  /** As saved. */
  questionCount: number;
  maxScore: number;
  submissionCount: number;
  unsaved: boolean;
  /** Called just before leaving a deleted assignment, so unsaved edits do not hold the instructor back. */
  onLeave: () => void;
}) {
  const router = useRouter();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [understood, setUnderstood] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const base = `/instructor/courses/${courseId}/assignments/${assignmentId}`;

  function show(next: Dialog) {
    setError(null);
    setUnderstood(false);
    setDialog(next);
  }

  function setPublished(next: boolean) {
    startTransition(async () => {
      const result = await callAction(() => setAssignmentPublishedAction(assignmentId, next));
      if (!result.ok) return setError(result.error);
      setDialog(null);
    });
  }

  function remove(deleteWork: boolean) {
    startTransition(async () => {
      const result = await callAction(() => deleteAssignmentAction(assignmentId, { deleteWork }));
      if (result.ok) {
        onLeave();
        router.replace(`/instructor/courses/${courseId}`);
      } else if (!deleteWork && /submitted work/i.test(result.error)) {
        show("delete-work"); // someone submitted since this page was opened
      } else {
        setError(result.error);
      }
    });
  }

  const cannotPublish = unsaved ? "Save your changes before publishing: students get the saved version." : questionCount === 0 ? "Add and save at least one question before publishing." : null;

  return (
    <Card className="px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <Badge tone={published ? "green" : "neutral"}>{published ? "Published" : "Draft"}</Badge>
          <p className="mt-1 text-sm text-slate-600">
            {published ? "Students in the course can see this assignment." : "Only you can see this assignment."}
            {submissionCount > 0 ? ` ${plural(submissionCount, "attempt")} submitted.` : ""}
          </p>
          {!published && cannotPublish ? <p className="mt-0.5 text-sm text-slate-600">{cannotPublish}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href={`${base}/preview`} variant="secondary">
            <Eye className="h-4 w-4" aria-hidden="true" /> Preview as a student
          </ButtonLink>
          <ButtonLink href={`${base}/submissions`} variant="secondary">
            <Inbox className="h-4 w-4" aria-hidden="true" /> Submissions
          </ButtonLink>
          {published ? (
            <Button variant="secondary" onClick={() => show("unpublish")}>
              Unpublish
            </Button>
          ) : (
            <Button onClick={() => show("publish")} disabled={cannotPublish !== null}>
              Publish
            </Button>
          )}
          <Button variant="ghost" onClick={() => show(submissionCount > 0 ? "delete-work" : "delete")} className="!text-red-700 hover:!bg-red-50">
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={dialog === "publish"}
        title="Publish this assignment?"
        confirmLabel="Publish"
        pending={pending}
        error={error}
        onConfirm={() => setPublished(true)}
        onClose={() => setDialog(null)}
      >
        <p>Every student in the course can open it and submit work right away.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            {plural(questionCount, "question")}, {plural(maxScore, "point")}
          </li>
          <li>
            {settings.dueAt ? (
              <>
                Due <LocalTime value={settings.dueAt} />, {settings.lockAfterDue ? "no late work" : "late work accepted and marked late"}
              </>
            ) : (
              "No due date"
            )}
          </li>
          <li>{attemptsSentence(settings.maxAttempts).replace(/^u/, "U")}, the best one counts</li>
          <li>{revealSentence({ ...settings, hasDue: settings.dueAt !== null })}</li>
          <li>{settings.showReadings ? "Students see the plain-English reading of each result" : "The plain-English reading of each result is hidden from students"}</li>
        </ul>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "unpublish"}
        title="Unpublish this assignment?"
        confirmLabel="Unpublish"
        pending={pending}
        error={error}
        onConfirm={() => setPublished(false)}
        onClose={() => setDialog(null)}
      >
        <p>Students no longer see it, and it leaves the gradebook. Any work and scores are kept, and come back when you publish it again.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "delete"}
        title="Delete this assignment?"
        confirmLabel="Delete assignment"
        danger
        pending={pending}
        error={error}
        onConfirm={() => remove(false)}
        onClose={() => setDialog(null)}
      >
        <p>“{title}” and its questions and answer keys are deleted for good. Nobody has submitted work for it.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "delete-work"}
        title="Delete the assignment and students’ work?"
        confirmLabel="Delete assignment and all work"
        danger
        pending={pending}
        disabled={!understood}
        error={error}
        onConfirm={() => remove(true)}
        onClose={() => setDialog(null)}
      >
        <Alert tone="error" title="Students have submitted work">
          {submissionCount > 0 ? plural(submissionCount, "submitted attempt") : "The submitted attempts"} for “{title}” will be deleted for good, with every score and comment. This cannot
          be undone.
        </Alert>
        <p>To hide the assignment and keep the work, unpublish it instead.</p>
        <label className="flex items-start gap-2.5">
          <input type="checkbox" checked={understood} onChange={(event) => setUnderstood(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-red-600" />
          I want to delete the students’ work too.
        </label>
      </ConfirmDialog>
    </Card>
  );
}
