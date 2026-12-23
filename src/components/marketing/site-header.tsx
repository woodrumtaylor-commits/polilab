import Link from "next/link";
import { Menu } from "lucide-react";
import { Logo } from "@/components/logo";
import { ButtonLink, cn } from "@/components/ui";

const LINKS = [
  { href: "/explore", label: "Explore the data" },
  { href: "/#instructors", label: "For instructors" },
  { href: "/data", label: "The data" },
];

const linkClass = "rounded-md px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900";

/** Header of the public pages. The small-screen menu is a <details> element, so it works without JavaScript. */
export function SiteHeader({ current }: { current?: string }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="relative mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-4 sm:px-6">
        <Logo />
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} aria-current={link.href === current ? "page" : undefined} className={cn(linkClass, link.href === current && "bg-brand-50 !text-brand-800")}>
              {link.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link href="/login" className={cn(linkClass, "hidden sm:block")}>
            Sign in
          </Link>
          <ButtonLink href="/signup" size="sm">
            <span className="sm:hidden">Sign up</span>
            <span className="hidden sm:inline">Create instructor account</span>
          </ButtonLink>
          <details className="lg:hidden">
            <summary aria-label="Menu" className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 [&::-webkit-details-marker]:hidden">
              <Menu className="h-5 w-5" aria-hidden="true" />
            </summary>
            <nav aria-label="Menu" className="absolute inset-x-0 top-full z-30 flex flex-col border-b border-slate-200 bg-white px-4 py-2 shadow-lg">
              {LINKS.map((link) => (
                <Link key={link.href} href={link.href} aria-current={link.href === current ? "page" : undefined} className={linkClass}>
                  {link.label}
                </Link>
              ))}
              <Link href="/login" className={linkClass}>
                Sign in
              </Link>
              <Link href="/join" className={linkClass}>
                Join a course with a code
              </Link>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
