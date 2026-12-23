"use client";

import { useEffect } from "react";
import { MessagePage } from "@/components/marketing/message-page";
import { Button, ButtonLink } from "@/components/ui";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <MessagePage
      eyebrow="Something went wrong"
      title="This page could not be loaded"
      actions={
        <>
          <Button onClick={() => retry()}>Try again</Button>
          <ButtonLink href="/" variant="secondary">
            Go to the home page
          </ButtonLink>
          <ButtonLink href="/login" variant="ghost">
            Go to your courses
          </ButtonLink>
        </>
      }
    >
      <p>The problem may be temporary. Try again, and if it keeps happening, tell your instructor what you were doing.</p>
      {error.digest ? <p className="mt-2 text-xs text-slate-500">Reference: {error.digest}</p> : null}
    </MessagePage>
  );
}
