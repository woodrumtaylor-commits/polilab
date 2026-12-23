import type { ReactNode } from "react";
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
      accountLink={{ href: "/account", label: user.name, description: `Account settings for ${user.name}` }}
      account={
        <form action={logoutAction}>
          <Button type="submit" variant="secondary" size="sm">
            Sign out
          </Button>
        </form>
      }
    >
      {children}
    </AppShell>
  );
}
