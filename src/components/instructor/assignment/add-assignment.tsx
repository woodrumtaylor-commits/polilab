"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createAssignmentFromTemplateAction, createBlankAssignmentAction } from "@/lib/server/actions/assignments";
import { Button, FieldError, Input, Spinner } from "@/components/ui";
import { callAction } from "./call-action";
import { describe, LabeledField } from "./field";

/** Copies a lab into the course and opens it in the editor. */
export function AddLabButton({ courseId, templateId, label = "Add this lab", labTitle }: { courseId: string; templateId: string; label?: string; labTitle: string }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <Button
        disabled={pending}
        aria-label={`${label}: ${labTitle}`}
        onClick={() =>
          startTransition(async () => {
            setError(undefined);
            const result = await callAction(() => createAssignmentFromTemplateAction(courseId, templateId));
            if (result.ok) startTransition(() => router.push(`/instructor/courses/${courseId}/assignments/${result.assignmentId}`));
            else setError(result.error);
          })
        }
      >
        {pending ? <Spinner label="Adding" /> : null}
        {pending ? "Adding…" : label}
      </Button>
      <FieldError>{error}</FieldError>
    </div>
  );
}

export function BlankAssignmentForm({ courseId }: { courseId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        if (!title.trim()) {
          setError("Enter a title.");
          document.getElementById("blank-title")?.focus();
          return;
        }
        startTransition(async () => {
          setError(undefined);
          const result = await callAction(() => createBlankAssignmentAction(courseId, title));
          if (result.ok) startTransition(() => router.push(`/instructor/courses/${courseId}/assignments/${result.assignmentId}`));
          else setError(result.error);
        });
      }}
    >
      <LabeledField id="blank-title" label="Title" error={error} help="You can change it later.">
        <Input {...describe("blank-title", error)} maxLength={200} placeholder="Lab 3: Party and approval" value={title} onChange={(event) => setTitle(event.target.value)} />
      </LabeledField>
      <Button type="submit" variant="secondary" disabled={pending}>
        {pending ? <Spinner label="Creating" /> : null}
        {pending ? "Creating…" : "Create assignment"}
      </Button>
    </form>
  );
}
