import type { Metadata } from "next";
import { AssignmentScreen } from "@/components/student/assignment-screen";
import { requireStudent } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { orNotFound } from "@/lib/server/run";
import { openAssignment } from "@/lib/server/student";

export const metadata: Metadata = { title: "Assignment" };

export default async function StudentAssignmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ assignmentId: string }>;
  /** `?again=1` goes straight to the next attempt instead of the results. */
  searchParams: Promise<{ again?: string | string[] }>;
}) {
  const user = await requireStudent();
  const [{ assignmentId }, { again }] = await Promise.all([params, searchParams]);
  const view = await orNotFound(openAssignment(await getDb(), user, assignmentId));
  return <AssignmentScreen key={view.id} initialView={view} userId={user.id} startAgain={again === "1"} />;
}
