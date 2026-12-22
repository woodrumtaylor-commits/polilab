import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard, TextLink } from "@/components/account/auth-card";
import { InstructorSignUpForm } from "@/components/account/forms";
import { getCurrentUser, homeFor } from "@/lib/auth";

export const metadata: Metadata = { title: "Create an instructor account" };

export default async function SignUpPage() {
  const user = await getCurrentUser();
  if (user) redirect(homeFor(user.role));
  return (
    <AuthCard
      title="Create an instructor account"
      intro="Set up a course, assign labs and see grades in one place."
      footer={
        <>
          <p>
            Are you a student? <TextLink href="/join">Join with your course code</TextLink>
          </p>
          <p>
            Already have an account? <TextLink href="/login">Sign in</TextLink>
          </p>
        </>
      }
    >
      <InstructorSignUpForm needsAccessCode={Boolean(process.env.INSTRUCTOR_SIGNUP_CODE)} />
    </AuthCard>
  );
}
