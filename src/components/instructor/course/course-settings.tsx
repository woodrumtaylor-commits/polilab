"use client";

import { useState, useTransition } from "react";
import { Settings } from "lucide-react";
import { Button, Card, Field, FieldError, Input } from "@/components/ui";
import {
  regenerateJoinCodeAction,
  setCourseArchivedAction,
  updateCourseAction,
} from "@/lib/server/actions/courses";
import { ConfirmDialog } from "./confirm-dialog";

export function CourseSettings({
  course,
}: {
  course: { id: string; title: string; term: string; joinCode: string; archived: boolean };
}) {
  const [pending, startTransition] = useTransition();
  const [title, setTitle] = useState(course.title);
  const [term, setTerm] = useState(course.term);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<"archive" | "code" | null>(null);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setConfirming(null);
    setError(null);
  }

  function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) setConfirming(null);
      else setError(result.error);
    });
  }

  return (
    <Card className="mt-8">
      <details>
        <summary className="flex cursor-pointer items-center gap-2 rounded-xl px-5 py-4 text-base font-semibold text-slate-900">
          <Settings className="h-4 w-4 text-slate-500" aria-hidden="true" />
          Course settings
        </summary>
        <div className="divide-y divide-slate-200 border-t border-slate-200">
          <form
            className="space-y-3 px-5 py-4"
            onSubmit={(event) => {
              event.preventDefault();
              setSaveError(null);
              setSaved(false);
              startTransition(async () => {
                const result = await updateCourseAction(course.id, { title, term });
                if (result.ok) setSaved(true);
                else setSaveError(result.error);
              });
            }}
          >
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <Field label="Course title" htmlFor="course-title">
                <Input
                  id="course-title"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setSaved(false);
                  }}
                />
              </Field>
              <Field label="Term" htmlFor="course-term">
                <Input
                  id="course-term"
                  maxLength={60}
                  value={term}
                  onChange={(event) => {
                    setTerm(event.target.value);
                    setSaved(false);
                  }}
                />
              </Field>
            </div>
            <div className="flex items-center gap-3">
              <Button type="submit" size="sm" disabled={pending}>
                Save changes
              </Button>
              <span role="status" className="text-sm text-emerald-700">
                {saved ? "Saved." : ""}
              </span>
            </div>
            <FieldError>{saveError}</FieldError>
          </form>

          {course.archived ? null : (
            <Row
              title="New join code"
              text={`Replace ${course.joinCode} if it has been shared too widely. The old code and link stop working.`}
            >
              <Button variant="secondary" size="sm" onClick={() => setConfirming("code")}>
                Get a new code
              </Button>
            </Row>
          )}
          <Row
            title={course.archived ? "Unarchive course" : "Archive course"}
            text={
              course.archived
                ? "Move this course back to your active courses, so students can join and submit work again."
                : "For courses that have ended. Everything stays readable, but nobody can join or submit new work."
            }
          >
            <Button variant="secondary" size="sm" onClick={() => setConfirming("archive")}>
              {course.archived ? "Unarchive" : "Archive"}
            </Button>
          </Row>
        </div>
      </details>

      <ConfirmDialog
        open={confirming === "code"}
        title="Get a new join code?"
        confirmLabel="Replace the code"
        danger
        pending={pending}
        error={error}
        onClose={close}
        onConfirm={() => run(() => regenerateJoinCodeAction(course.id))}
      >
        <p>
          The code <strong>{course.joinCode}</strong> and its join link stop working at once. Students who have already joined stay
          in the course. Send the new link to anyone who has not joined yet.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirming === "archive"}
        title={course.archived ? "Unarchive this course?" : "Archive this course?"}
        confirmLabel={course.archived ? "Unarchive" : "Archive course"}
        pending={pending}
        error={error}
        onClose={close}
        onConfirm={() => run(() => setCourseArchivedAction(course.id, !course.archived))}
      >
        <p>
          {course.archived
            ? "Students will be able to join with the code and submit work again."
            : "Students can still read their work, but nobody can join or submit anything new. You can unarchive it at any time."}
        </p>
      </ConfirmDialog>
    </Card>
  );
}

function Row({ title, text, children }: { title: string; text: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
      <div className="min-w-0 flex-1 basis-60">
        <h3 className="text-sm font-medium text-slate-900">{title}</h3>
        <p className="text-sm text-slate-600">{text}</p>
      </div>
      {children}
    </div>
  );
}
