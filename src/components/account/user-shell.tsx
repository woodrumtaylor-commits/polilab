import type { ReactNode } from "react";
import Link from "next/link";
import { AppShell, type NavItem } from "@/components/app-shell";
import { Button } from "@/components/ui";
import type { CurrentUser } from "@/lib/auth/session";
import { homeFor } from "@/lib/auth/paths";
import type { Role } from "@/lib/db/schema";
import { logoutAction } from "@/lib/server/actions/account";

const NAV: Record<Role, NavItem[]> = {
  instructor: [
    { href: "/instructor", label: "Courses" },
    { href: "/instructor/labs", label: "Lab library" },
    { href: "/explore", label: "Explore data" },
  ],
  student: [
    { href: "/student", label: "My courses" },
    { href: "/explore", label: "Explore data" },
  ],
};

/** The page frame for a signed-in user: navigation for their role, their name (links to /account) and Sign out. */
export function UserShell({ user, children }: { user: CurrentUser; children: ReactNode }) {
  return (
    <AppShell
      home={homeFor(user.role)}
      nav={NAV[user.role]}
      account={
        <>
          <Link
            href="/account"
            aria-label={`Account settings for ${user.name}`}
            className="max-w-28 truncate rounded-md px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 sm:max-w-48"
          >
            {user.name}
          </Link>
          <form action={logoutAction}>
            <Button type="submit" variant="secondary" size="sm">
              Sign out
            </Button>
          </form>
        </>
      }
    >
      {children}
    </AppShell>
  );
}
