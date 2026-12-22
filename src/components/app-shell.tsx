import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./logo";

export interface NavItem {
  href: string;
  label: string;
}

/**
 * Page frame for signed-in areas: logo, section links, and a slot for the account menu.
 * Server component; pass the signed-in user's controls (name, sign-out form) as `account`.
 */
export function AppShell({
  home,
  nav,
  account,
  children,
}: {
  /** Where the logo links to. */
  home: string;
  nav: NavItem[];
  account?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-6 px-4 sm:px-6">
          <Logo href={home} />
          <nav aria-label="Main" className="flex flex-1 items-center gap-1 overflow-x-auto">
            {nav.map((item) => (
              <Link key={item.href} href={item.href} className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900">
                {item.label}
              </Link>
            ))}
          </nav>
          {account ? <div className="flex items-center gap-3 text-sm">{account}</div> : null}
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
