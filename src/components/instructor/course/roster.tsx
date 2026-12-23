"use client";

import { useState, useTransition } from "react";
import { Alert, Button, CopyButton, Modal, Table, TableWrap, Td, Th } from "@/components/ui";
import { removeStudentAction, setTemporaryPasswordAction } from "@/lib/server/actions/courses";
import type { RosterStudent } from "@/lib/server/courses";
import { ConfirmDialog } from "./confirm-dialog";
import { formatPercent } from "./format";
import { LocalDate } from "./local-date";

type Dialog = { kind: "remove" | "password"; student: RosterStudent };

export function Roster({ courseId, students, publishedCount }: { courseId: string; students: RosterStudent[]; publishedCount: number }) {
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function open(next: Dialog | null) {
    setDialog(next);
    setPassword(null);
    setError(null);
  }

  return (
    <>
      <TableWrap className="relative" tabIndex={0} role="region" aria-label="Students">
        <Table className="min-w-[44rem]">
          <thead>
            <tr>
              <Th scope="col">Name</Th>
              <Th scope="col">Joined</Th>
              <Th scope="col">Submitted</Th>
              <Th scope="col">Average</Th>
              <Th scope="col">
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {students.map((student) => (
              <tr key={student.id}>
                <th scope="row" className="border-b border-slate-100 px-3 py-2 text-left align-top font-normal">
                  <span className="block font-medium text-slate-900">{student.name}</span>
                  <span className="block text-slate-500">{student.email}</span>
                </th>
                <Td className="whitespace-nowrap">
                  <LocalDate value={student.enrolledAt} />
                </Td>
                <Td className="tabular whitespace-nowrap">
                  {student.submittedCount} of {publishedCount}
                </Td>
                <Td className="tabular">{formatPercent(student.averagePercent)}</Td>
                <Td>
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      aria-label={`Set temporary password for ${student.name}`}
                      onClick={() => open({ kind: "password", student })}
                    >
                      Set temporary password
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-red-700"
                      aria-label={`Remove ${student.name} from the course`}
                      onClick={() => open({ kind: "remove", student })}
                    >
                      Remove
                    </Button>
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </TableWrap>

      <ConfirmDialog
        open={dialog?.kind === "remove"}
        title="Remove from course?"
        confirmLabel="Remove student"
        danger
        pending={pending}
        error={error}
        onClose={() => open(null)}
        onConfirm={() => {
          if (!dialog) return;
          setError(null);
          startTransition(async () => {
            const result = await removeStudentAction(courseId, dialog.student.id);
            if (result.ok) open(null);
            else setError(result.error);
          });
        }}
      >
        <p>
          <strong>{dialog?.student.name}</strong> will lose access to this course. Their submitted work is kept, and it comes back if
          they join again.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog?.kind === "password" && password === null}
        title="Set a temporary password?"
        confirmLabel="Set temporary password"
        pending={pending}
        error={error}
        onClose={() => {
          if (!pending && password === null) open(null);
        }}
        onConfirm={() => {
          if (!dialog) return;
          setError(null);
          startTransition(async () => {
            const result = await setTemporaryPasswordAction(courseId, dialog.student.id);
            if (result.ok) setPassword(result.temporaryPassword);
            else setError(result.error);
          });
        }}
      >
        <p>
          Use this when <strong>{dialog?.student.name}</strong> cannot sign in. Their current password stops working, they are signed
          out, and they must choose a new password at their next sign-in.
        </p>
      </ConfirmDialog>

      <Modal
        open={password !== null}
        onClose={() => open(null)}
        title="Temporary password"
        footer={<Button onClick={() => open(null)}>Done</Button>}
      >
        <div className="space-y-3 text-sm text-slate-700">
          <p>
            For <strong>{dialog?.student.name}</strong> ({dialog?.student.email}):
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <code className="rounded-lg bg-slate-100 px-3 py-2 font-mono text-lg tracking-wide text-slate-900">{password}</code>
            <CopyButton text={password ?? ""} />
          </div>
          <Alert tone="warning">This is the only time you can see it. Copy it before you close this window.</Alert>
          <p>
            The student has been signed out. Send them this password; they must choose a new one the next time they sign in.
          </p>
        </div>
      </Modal>
    </>
  );
}
