import type { ReactNode } from "react";
import { AuthCard } from "@/components/account/auth-card";
import { Logo } from "@/components/logo";
import { Alert, ButtonLink } from "@/components/ui";
import { APP_NAME } from "@/lib/config";
import { hasUsableDatabase } from "@/lib/db/client";
import { isDemoMode } from "@/lib/server/demo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center bg-slate-50 px-4 py-12 sm:py-20">
      <Logo />
      <div className="mt-8 w-full max-w-md">
        {hasUsableDatabase() ? (
          <>
            {isDemoMode() ? (
              <Alert tone="warning" title="This is a demonstration site" className="mb-4">
                Accounts and work here can be erased at any time. Do not enter real student information.
              </Alert>
            ) : null}
            {children}
          </>
        ) : (
          // Shown in place of the page: every page here reads or writes accounts.
          <AuthCard title="Accounts are not set up yet">
            <p className="text-sm text-slate-700">
              This copy of {APP_NAME} is not connected to a database, so nobody can sign in, join a course or
              create one yet. You can still analyze the data without an account.
            </p>
            <ButtonLink href="/explore" className="mt-5">
              Explore the data
            </ButtonLink>
          </AuthCard>
        )}
      </div>
    </main>
  );
}
