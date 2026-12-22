import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard, TextLink } from "@/components/account/auth-card";
import { JoinCodeForm } from "@/components/account/join-code-form";
import { getCurrentUser } from "@/lib/auth";
import { normalizeJoinCode } from "@/lib/server/ids";

export const metadata: Metadata = { title: "Join a course" };

export default async function JoinPage({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams;
  const normalized = typeof code === "string" ? normalizeJoinCode(code) : "";
  if (normalized) redirect(`/join/${encodeURIComponent(normalized)}`);
  const user = await getCurrentUser();
  return (
    <AuthCard
      title="Join your course"
      intro="Enter the code your instructor gave you."
      footer={
        user ? null : (
          <>
            <p>
              Already joined? <TextLink href="/login">Sign in</TextLink>
            </p>
            <p>
              Teaching a course? <TextLink href="/signup">Create an instructor account</TextLink>
            </p>
          </>
        )
      }
    >
      <JoinCodeForm />
    </AuthCard>
  );
}
