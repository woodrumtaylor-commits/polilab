import type { ReactNode } from "react";
import { UserShell } from "@/components/account/user-shell";
import { requireStudent } from "@/lib/auth";

/** Page frame. Every page below must also call requireStudent(): layouts do not re-run on client navigation. */
export default async function StudentLayout({ children }: { children: ReactNode }) {
  return <UserShell user={await requireStudent()}>{children}</UserShell>;
}
