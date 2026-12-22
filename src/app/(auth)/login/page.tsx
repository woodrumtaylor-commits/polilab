import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard, TextLink } from "@/components/account/auth-card";
import { DemoLogin, LoginForm } from "@/components/account/forms";
import { getCurrentUser, safeNext } from "@/lib/auth";
import { isDemoMode } from "@/lib/server/demo";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const { next } = await searchParams;
  const user = await getCurrentUser();
  if (user) redirect(safeNext(next, user.role));
  return (
    <AuthCard
      title="Sign in"
      footer={
        <>
          <p>
            Student with a course code? <TextLink href="/join">Join your course</TextLink>
          </p>
          <p>
            Teaching a course? <TextLink href="/signup">Create an instructor account</TextLink>
          </p>
        </>
      }
    >
      <LoginForm next={typeof next === "string" ? next : undefined} />
      <p className="mt-4 text-sm text-slate-500">Forgot your password? Ask your instructor to set a temporary one.</p>
      {isDemoMode() ? (
        <div className="mt-6 border-t border-slate-200 pt-6">
          <p className="mb-3 text-sm text-slate-600">Just looking around? Use a demo account:</p>
          <DemoLogin />
        </div>
      ) : null}
    </AuthCard>
  );
}
