import type { ReactNode } from "react";
import { UserShell } from "@/components/account/user-shell";
import { requireInstructor } from "@/lib/auth";

/** Page frame. Every page below must also call requireInstructor(): layouts do not re-run on client navigation. */
export default async function InstructorLayout({ children }: { children: ReactNode }) {
  return <UserShell user={await requireInstructor()}>{children}</UserShell>;
}
