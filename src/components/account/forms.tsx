"use client";

import { useActionState } from "react";
import { Field, Input } from "@/components/ui";
import {
  changeNameAction,
  changePasswordAction,
  demoLoginAction,
  joinCourseFormAction,
  loginAction,
  signUpInstructorAction,
  signUpStudentAction,
} from "@/lib/server/actions/account";
import type { FormState } from "@/lib/server/result";
import { EmailField, FormMessage, NameField, PasswordField, SubmitButton } from "./form-parts";

const valuesOf = (state: FormState) => (state && !state.ok ? state.values : undefined);

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState(loginAction, null);
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <EmailField defaultValue={valuesOf(state)?.email} />
      <PasswordField />
      <SubmitButton className="w-full">Sign in</SubmitButton>
    </form>
  );
}

const demoButton =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50";

export function DemoLogin() {
  const [state, action, pending] = useActionState(demoLoginAction, null);
  return (
    <form action={action} className="space-y-3">
      <FormMessage state={state} />
      <div className="space-y-2">
        <button type="submit" name="role" value="instructor" disabled={pending} className={demoButton}>
          Sign in as demo instructor
        </button>
        <button type="submit" name="role" value="student" disabled={pending} className={demoButton}>
          Sign in as demo student
        </button>
      </div>
    </form>
  );
}

export function InstructorSignUpForm({ needsAccessCode }: { needsAccessCode: boolean }) {
  const [state, action] = useActionState(signUpInstructorAction, null);
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <NameField defaultValue={valuesOf(state)?.name} />
      <EmailField defaultValue={valuesOf(state)?.email} />
      <PasswordField isNew />
      {needsAccessCode ? (
        <Field label="Instructor access code" htmlFor="accessCode" help="Given out by whoever runs this site.">
          <Input id="accessCode" name="accessCode" autoComplete="off" required maxLength={200} />
        </Field>
      ) : null}
      <SubmitButton className="w-full">Create instructor account</SubmitButton>
    </form>
  );
}

export function StudentSignUpForm({ joinCode }: { joinCode: string }) {
  const [state, action] = useActionState(signUpStudentAction, null);
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="joinCode" value={joinCode} />
      <NameField defaultValue={valuesOf(state)?.name} />
      <EmailField defaultValue={valuesOf(state)?.email} />
      <PasswordField isNew />
      <SubmitButton className="w-full">Create account and join</SubmitButton>
    </form>
  );
}

export function ConfirmJoinForm({ joinCode }: { joinCode: string }) {
  const [state, action] = useActionState(joinCourseFormAction, null);
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <input type="hidden" name="joinCode" value={joinCode} />
      <SubmitButton className="w-full">Join this course</SubmitButton>
    </form>
  );
}

export function NameForm({ name }: { name: string }) {
  const [state, action] = useActionState(changeNameAction, null);
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <NameField key={name} defaultValue={name} />
      <SubmitButton>Save name</SubmitButton>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState(changePasswordAction, null);
  return (
    <form action={action} className="space-y-4">
      <FormMessage state={state} />
      <PasswordField label="Current password" name="currentPassword" />
      <PasswordField label="New password" name="newPassword" isNew />
      <PasswordField label="New password again" name="confirmPassword" isNew />
      <SubmitButton>Change password</SubmitButton>
    </form>
  );
}
