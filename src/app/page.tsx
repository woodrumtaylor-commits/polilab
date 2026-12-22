import { ButtonLink } from "@/components/ui";
import { Logo } from "@/components/logo";
import { APP_DESCRIPTION, APP_TAGLINE } from "@/lib/config";

// Placeholder: replaced by the real landing page.
export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start justify-center gap-6 px-6">
      <Logo />
      <h1 className="text-4xl font-semibold tracking-tight">{APP_TAGLINE}</h1>
      <p className="text-lg text-slate-600">{APP_DESCRIPTION}</p>
      <div className="flex gap-3">
        <ButtonLink href="/explore">Try it now</ButtonLink>
        <ButtonLink href="/login" variant="secondary">
          Sign in
        </ButtonLink>
      </div>
    </main>
  );
}
