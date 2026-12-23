"use client";

import { Button, EmptyState, PageContainer } from "@/components/ui";

export default function StudentError() {
  return (
    <PageContainer>
      <EmptyState title="Something went wrong" action={<Button onClick={() => window.location.reload()}>Reload the page</Button>}>
        This is a problem on our side. Answers that were saved are safe, and anything unsaved is kept in this browser.
      </EmptyState>
    </PageContainer>
  );
}
