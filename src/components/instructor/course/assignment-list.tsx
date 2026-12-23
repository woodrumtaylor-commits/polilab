"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Badge, Button, ButtonLink, Card } from "@/components/ui";
import { reorderAssignmentsAction, setAssignmentPublishedAction } from "@/lib/server/actions/assignments";
import type { AssignmentSummary } from "@/lib/server/assignments";
import { ConfirmDialog } from "./confirm-dialog";
import { formatPercent, plural } from "./format";
import { LocalDate } from "./local-date";

export function AssignmentList({ courseId, assignments }: { courseId: string; assignments: AssignmentSummary[] }) {
  const [pending, startTransition] = useTransition();
  const [failure, setFailure] = useState<{ id: string; message: string } | null>(null);
  const [unpublishing, setUnpublishing] = useState<AssignmentSummary | null>(null);
  const [status, setStatus] = useState("");
  const base = `/instructor/courses/${courseId}/assignments`;

  function publish(assignment: AssignmentSummary, published: boolean) {
    setFailure(null);
    startTransition(async () => {
      const result = await setAssignmentPublishedAction(assignment.id, published);
      if (!result.ok) setFailure({ id: assignment.id, message: result.error });
      else {
        setUnpublishing(null);
        setStatus(`${assignment.title} ${published ? "published" : "unpublished"}.`);
      }
    });
  }

  function move(index: number, step: -1 | 1) {
    const ids = assignments.map((assignment) => assignment.id);
    const [id] = ids.splice(index, 1);
    ids.splice(index + step, 0, id);
    setFailure(null);
    startTransition(async () => {
      const result = await reorderAssignmentsAction(courseId, ids);
      if (!result.ok) setFailure({ id, message: result.error });
      else setStatus(`${assignments[index].title} moved to position ${index + step + 1}.`);
    });
  }

  return (
    <>
      <p role="status" className="sr-only">
        {status}
      </p>
      <Card>
        <ol className="divide-y divide-slate-200">
          {assignments.map((assignment, index) => {
            const published = assignment.status === "published";
            return (
              <li key={assignment.id} className="flex gap-3 px-3 py-4 sm:px-4">
                <div className="flex flex-col gap-1">
                  <MoveButton
                    label={`Move ${assignment.title} up`}
                    disabled={pending || index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </MoveButton>
                  <MoveButton
                    label={`Move ${assignment.title} down`}
                    disabled={pending || index === assignments.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </MoveButton>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <h3 className="font-semibold text-slate-900">
                          <Link href={`${base}/${assignment.id}`} className="rounded hover:text-brand-700 hover:underline">
                            {assignment.title}
                          </Link>
                        </h3>
                        <Badge tone={published ? "green" : "neutral"}>{published ? "Published" : "Draft"}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-slate-600">
                        {assignment.dueAt ? (
                          <>
                            Due <LocalDate value={assignment.dueAt} withTime />
                          </>
                        ) : (
                          "No due date"
                        )}
                        {" · "}
                        {plural(assignment.questionCount, "question")}
                      </p>
                      <p className="text-sm text-slate-600">
                        {published || assignment.submittedCount > 0 ? (
                          <>
                            {assignment.submittedCount} of {assignment.studentCount} submitted
                            {" · "}
                            Average {formatPercent(assignment.averagePercent)}
                          </>
                        ) : (
                          "Students cannot see this yet"
                        )}
                      </p>
                      {assignment.awaitingGrading > 0 ? (
                        <Link
                          href={`${base}/${assignment.id}/submissions`}
                          className="mt-2 inline-flex rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-200"
                        >
                          {assignment.awaitingGrading} to grade
                        </Link>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant={published ? "secondary" : "primary"}
                        size="sm"
                        disabled={pending}
                        aria-label={`${published ? "Unpublish" : "Publish"} ${assignment.title}`}
                        onClick={() => {
                          setFailure(null);
                          if (published) setUnpublishing(assignment);
                          else publish(assignment, true);
                        }}
                      >
                        {published ? "Unpublish" : "Publish"}
                      </Button>
                      <ButtonLink href={`${base}/${assignment.id}/submissions`} variant="secondary" size="sm">
                        Submissions
                      </ButtonLink>
                    </div>
                  </div>
                  {failure?.id === assignment.id && !unpublishing ? (
                    <p role="alert" className="mt-2 text-sm text-red-700">
                      {failure.message}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      </Card>

      <ConfirmDialog
        open={unpublishing !== null}
        title="Unpublish this assignment?"
        confirmLabel="Unpublish"
        pending={pending}
        error={failure && failure.id === unpublishing?.id ? failure.message : null}
        onClose={() => {
          setUnpublishing(null);
          setFailure(null);
        }}
        onConfirm={() => unpublishing && publish(unpublishing, false)}
      >
        <p>
          Students will no longer see <strong>{unpublishing?.title}</strong>, and it leaves the gradebook until you publish it again.
        </p>
      </ConfirmDialog>
    </>
  );
}

function MoveButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded-md border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}
