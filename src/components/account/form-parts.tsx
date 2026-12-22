"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Alert, Button, Field, Input } from "@/components/ui";
import type { FormState } from "@/lib/server/result";

export function SubmitButton({ children, className }: { children: ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending} className={className}>
      {pending ? "One moment..." : children}
    </Button>
  );
}

/** The outcome of the last submit, announced to screen readers. */
export function FormMessage({ state }: { state: FormState }) {
  if (!state) return null;
  if (!state.ok) return <Alert tone="error">{state.error}</Alert>;
  return state.message ? <Alert tone="success">{state.message}</Alert> : null;
}

export function NameField({ defaultValue }: { defaultValue?: string }) {
  return (
    <Field label="Full name" htmlFor="name" help="Shown to your instructor or students.">
      <Input id="name" name="name" autoComplete="name" required maxLength={100} defaultValue={defaultValue} />
    </Field>
  );
}

export function EmailField({ defaultValue }: { defaultValue?: string }) {
  return (
    <Field label="Email" htmlFor="email">
      <Input id="email" name="email" type="email" autoComplete="email" required maxLength={254} defaultValue={defaultValue} />
    </Field>
  );
}

/** `isNew` adds the length rule and lets password managers suggest a password. */
export function PasswordField({ label = "Password", name = "password", isNew }: { label?: string; name?: string; isNew?: boolean }) {
  return (
    <Field label={label} htmlFor={name} help={isNew ? "At least 8 characters." : undefined}>
      <Input
        id={name}
        name={name}
        type="password"
        autoComplete={isNew ? "new-password" : "current-password"}
        required
        minLength={isNew ? 8 : undefined}
        maxLength={200}
      />
    </Field>
  );
}
