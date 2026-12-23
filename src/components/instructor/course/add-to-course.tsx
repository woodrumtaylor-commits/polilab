"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, ButtonLink, Card, CardBody, FieldError, Label, Select } from "@/components/ui";
import { createAssignmentFromTemplateAction } from "@/lib/server/actions/assignments";

export function AddToCourse({ templateId, courses }: { templateId: string; courses: { id: string; label: string }[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);

  return (
    <Card>
      <CardBody>
        {courses.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600">To assign this lab, first create a course.</p>
            <ButtonLink href="/instructor/courses/new" size="sm">
              New course
            </ButtonLink>
          </div>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setError(null);
              startTransition(async () => {
                const result = await createAssignmentFromTemplateAction(courseId, templateId);
                if (result.ok) router.push(`/instructor/courses/${courseId}/assignments/${result.assignmentId}`);
                else setError(result.error);
              });
            }}
          >
            <Label htmlFor="target-course">Add to a course</Label>
            <div className="mt-1 flex flex-wrap gap-2">
              <Select id="target-course" className="min-w-0 flex-1 basis-56" value={courseId} onChange={(event) => setCourseId(event.target.value)}>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.label}
                  </option>
                ))}
              </Select>
              <Button type="submit" disabled={pending}>
                {pending ? "Adding…" : "Add to course"}
              </Button>
            </div>
            <p className="mt-1 text-xs text-slate-500">It is added as a draft. Students see it only after you publish it.</p>
            <FieldError>{error}</FieldError>
          </form>
        )}
      </CardBody>
    </Card>
  );
}
