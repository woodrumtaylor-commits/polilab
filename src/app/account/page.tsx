import type { Metadata } from "next";
import { NameForm, PasswordForm } from "@/components/account/forms";
import { UserShell } from "@/components/account/user-shell";
import { Alert, Card, CardBody, CardHeader, CardTitle, PageContainer, PageHeader } from "@/components/ui";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Your account" };

export default async function AccountPage() {
  const user = await requireUser({ allowTemporaryPassword: true });
  return (
    <UserShell user={user}>
      <PageContainer className="max-w-2xl">
        <PageHeader title="Your account" description={user.email} />
        <div className="space-y-6">
          {user.mustChangePassword ? (
            <Alert tone="warning" title="Choose a new password">
              You signed in with a temporary password from your instructor. Set your own password below to continue.
            </Alert>
          ) : null}
          <Card>
            <CardHeader>
              <CardTitle>Password</CardTitle>
            </CardHeader>
            <CardBody>
              <PasswordForm />
            </CardBody>
          </Card>
          {user.mustChangePassword ? null : (
            <Card>
              <CardHeader>
                <CardTitle>Name</CardTitle>
              </CardHeader>
              <CardBody>
                <NameForm name={user.name} />
              </CardBody>
            </Card>
          )}
        </div>
      </PageContainer>
    </UserShell>
  );
}
