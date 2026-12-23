import Link from "next/link";
import { Logo } from "@/components/logo";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";

const COLUMNS = [
  {
    title: "Use it",
    links: [
      { href: "/explore", label: "Explore the data" },
      { href: "/join", label: "Join a course with a code" },
      { href: "/login", label: "Sign in" },
      { href: "/signup", label: "Create an instructor account" },
    ],
  },
  {
    title: "Learn more",
    links: [
      { href: "/#instructors", label: "For instructors" },
      { href: "/#accuracy", label: "How results are checked" },
      { href: "/#faq", label: "Common questions" },
      { href: "/data", label: "About the data" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <Logo />
          <p className="mt-3 text-slate-600">{APP_TAGLINE}.</p>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <p className="font-semibold text-slate-900">{column.title}</p>
            <ul className="mt-3 space-y-2">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-slate-600 hover:text-slate-900 hover:underline">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
        <div>
          <p className="font-semibold text-slate-900">Data sources</p>
          <p className="mt-3 text-slate-600">
            U.S. Census Bureau (Current Population Survey, American Community Survey, population estimates) and the Federal Election Commission. These are U.S.
            government publications in the public domain. Neither agency endorses {APP_NAME}.
          </p>
        </div>
      </div>
    </footer>
  );
}
