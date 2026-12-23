import type { Metadata } from "next";
import { AuthCard, TextLink } from "@/components/account/auth-card";
import { ConfirmJoinForm, StudentSignUpForm } from "@/components/account/forms";
import { JoinCodeForm } from "@/components/account/join-code-form";
import { Alert, ButtonLink } from "@/components/ui";
import { getCurrentUser } from "@/lib/auth";
import { getDb, hasUsableDatabase } from "@/lib/db/client";
import { findJoinableCourse } from "@/lib/server/enrollment";

export const metadata: Metadata = { title: "Join a course" };

export default async function JoinCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  // The layout explains that accounts are not set up; a layout cannot stop its page from running.
  if (!hasUsableDatabase()) return null;
  const [course, user] = await Promise.all([findJoinableCourse(await getDb(), decode(code)), getCurrentUser()]);

  if (!course) {
    return (
      <AuthCard title="Join your course" intro="Enter the code your instructor gave you.">
        <JoinCodeForm error="No open course uses that code. Check it with your instructor and try again." />
      </AuthCard>
    );
  }

  const path = `/join/${course.joinCode}`;
  const details = (
    <div className="mb-6 rounded-lg border border-brand-200 bg-brand-50 px-4 py-3">
      <p className="font-semibold text-slate-900">{course.title}</p>
      <p className="text-sm text-slate-600">
        {course.instructorName}
        {course.term ? `, ${course.term}` : ""}
      </p>
    </div>
  );

  if (user?.role === "instructor") {
    return (
      <AuthCard title="Join a course">
        {details}
        <Alert tone="info">
          You are signed in as an instructor. Only student accounts can join a course. To see what students see, sign out and join
          with a different email address.
        </Alert>
        <ButtonLink href="/instructor" variant="secondary" className="mt-4 w-full">
          Back to my courses
        </ButtonLink>
      </AuthCard>
    );
  }

  if (user) {
    return (
      <AuthCard title="Join this course?" intro={`You are signed in as ${user.name}.`}>
        {details}
        <ConfirmJoinForm joinCode={course.joinCode} />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Join your course"
      intro="Create a student account to join. It takes a minute."
      footer={
        <>
          <p>
            Already have an account? <TextLink href={`/login?next=${encodeURIComponent(path)}`}>Sign in to join</TextLink>
          </p>
          <p>
            Not your course? <TextLink href="/join">Enter a different code</TextLink>
          </p>
        </>
      }
    >
      {details}
      <StudentSignUpForm joinCode={course.joinCode} />
    </AuthCard>
  );
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
