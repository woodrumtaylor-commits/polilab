"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input } from "@/components/ui";
import { joinCourseAction } from "@/lib/server/actions/student";

export function JoinCourse() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    if (!code.trim()) return setError("Type the code from your instructor.");
    setError(null);
    startTransition(async () => {
      try {
        const result = await joinCourseAction(code);
        if (result.ok) router.push(`/student/courses/${result.courseId}`);
        else setError(result.error);
      } catch {
        setError("We could not reach PoliLab. Check your internet connection and try again.");
      }
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate>
      <Field label="Course code" htmlFor="join-code" help="Seven letters and numbers, from your instructor or syllabus." error={error}>
        <div className="flex gap-2">
          <Input
            id="join-code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            maxLength={20}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            aria-invalid={error ? true : undefined}
            className="min-w-0 flex-1 font-mono !text-base tracking-widest uppercase"
          />
          <Button type="submit" disabled={pending}>
            {pending ? "Joining…" : "Join"}
          </Button>
        </div>
      </Field>
    </form>
  );
}
