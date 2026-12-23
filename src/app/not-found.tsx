import type { Metadata } from "next";
import Link from "next/link";
import { MessagePage } from "@/components/marketing/message-page";
import { ButtonLink } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

// Deliberately reads no cookies: this file is bundled with every route and would make static pages dynamic.
export default function NotFound() {
  return (
    <MessagePage
      eyebrow="Error 404"
      title="We could not find that page"
      actions={
        <>
          <ButtonLink href="/">Go to the home page</ButtonLink>
          <ButtonLink href="/explore" variant="secondary">
            Explore the data
          </ButtonLink>
        </>
      }
    >
      <p>The address may be mistyped, or the page may have been moved or deleted.</p>
      <p className="mt-2 text-sm">
        Looking for your course?{" "}
        <Link href="/login" className="font-medium text-brand-700 underline underline-offset-2">
          Go to your courses
        </Link>{" "}
        (you may be asked to sign in).
      </p>
    </MessagePage>
  );
}
