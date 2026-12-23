"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Menu, X } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Logo } from "./logo";

export interface NavItem {
  href: string;
  label: string;
}

/** The nav item for the current page: the longest href that is the path or a parent of it. */
function currentHref(pathname: string, nav: NavItem[]): string | undefined {
  return nav
    .map((item) => item.href)
    .filter((href) => pathname === href || pathname.startsWith(`${href}/`))
    .sort((a, b) => b.length - a.length)[0];
}

/**
 * Page frame for signed-in areas: logo, section links, the account link and a slot for account controls.
 * Below the md breakpoint the links and account controls fold into a menu. Client component (it highlights
 * the current section); server layouts pass `account` (name, sign-out form) as elements.
 */
export function AppShell({
  home,
  nav,
  accountLink,
  account,
  children,
}: {
  /** Where the logo links to. */
  home: string;
  nav: NavItem[];
  /** Link to the signed-in person's account, usually their name. */
  accountLink?: { href: string; label: string; description?: string };
  account?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const current = currentHref(pathname, nav);
  // Remembering which page the menu was opened on closes it after navigation.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const open = openedOn === pathname;
  const onAccount = accountLink !== undefined && pathname === accountLink.href;

  return (
    <div className="flex min-h-screen flex-col">
      <header
        className="border-b border-slate-200 bg-white"
        onKeyDown={(event) => {
          if (event.key === "Escape") setOpenedOn(null);
        }}
      >
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-6 px-4 sm:px-6 md:flex-nowrap">
          <div className="flex h-14 flex-1 items-center md:flex-none">
            <Logo href={home} />
          </div>
          <button
            type="button"
            className="flex h-10 items-center gap-2 rounded-md px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 md:hidden"
            aria-expanded={open}
            aria-controls="app-menu"
            onClick={() => setOpenedOn(open ? null : pathname)}
          >
            {open ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
            Menu
          </button>
          <div
            id="app-menu"
            className={cn(
              "w-full min-w-0 flex-col gap-1 border-t border-slate-100 py-2 md:flex md:w-auto md:flex-1 md:flex-row md:items-center md:gap-3 md:border-0 md:py-0",
              open ? "flex" : "hidden",
            )}
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("a")) setOpenedOn(null);
            }}
          >
            <nav aria-label="Main" className="flex flex-1 flex-col gap-1 md:flex-row md:items-center">
              {nav.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={item.href === current ? (pathname === item.href ? "page" : "true") : undefined}
                  className={cn(
                    "rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap md:py-1.5",
                    item.href === current ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            {accountLink || account ? (
              <div className="flex min-w-0 items-center justify-between gap-3 border-t border-slate-100 pt-2 text-sm md:border-0 md:pt-0">
                {accountLink ? (
                  <Link
                    href={accountLink.href}
                    aria-label={accountLink.description}
                    aria-current={onAccount ? "page" : undefined}
                    className={cn(
                      "min-w-0 truncate rounded-md px-3 py-2 font-medium md:max-w-48 md:px-2 md:py-1",
                      onAccount ? "bg-brand-50 text-brand-800" : "text-slate-700 hover:bg-slate-100",
                    )}
                  >
                    {accountLink.label}
                  </Link>
                ) : null}
                {account}
              </div>
            ) : null}
          </div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
