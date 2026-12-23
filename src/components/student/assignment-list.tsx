import Link from "next/link";
import { Badge, ButtonLink, Card } from "@/components/ui";
import type { StudentAssignmentSummary } from "@/lib/server/student";
import { formatPoints, points } from "./answers";
import { DueDate } from "./local-time";
import { percentText, ScoreBar } from "./score";

/** The one thing to do next with an assignment. */
export function nextStep(item: StudentAssignmentSummary): { label: "Start" | "Continue" | "Try again" | "View results" | "View"; href: string } {
  const href = `/student/assignments/${item.id}`;
  if (item.blocked !== null) return { label: item.status === "submitted" ? "View results" : "View", href };
  if (item.hasDraft) return { label: "Continue", href };
  if (item.status === "not_started") return { label: "Start", href };
  const finished = item.pendingManual > 0 || (item.bestPercent ?? 100) >= 100;
  return finished ? { label: "View results", href } : { label: "Try again", href: `${href}?again=1` };
}

function StatusBadge({ item }: { item: StudentAssignmentSummary }) {
  if (item.status === "submitted") return <Badge tone="green">Submitted</Badge>;
  if (item.status === "in_progress") return <Badge tone="brand">In progress</Badge>;
  return <Badge>Not started</Badge>;
}

export function AssignmentRow({ item }: { item: StudentAssignmentSummary }) {
  const step = nextStep(item);
  const href = `/student/assignments/${item.id}`;
  const primary = item.blocked === null && step.label !== "View results";
  const attempts =
    item.maxAttempts === null
      ? item.attemptsUsed > 0
        ? `${item.attemptsUsed} attempt${item.attemptsUsed === 1 ? "" : "s"} used (unlimited)`
        : "Unlimited attempts"
      : `${item.attemptsUsed} of ${item.maxAttempts} attempt${item.maxAttempts === 1 ? "" : "s"} used`;
  return (
    <Card className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-semibold text-slate-900">
          <Link href={href} className="rounded hover:text-brand-700 hover:underline">
            {item.title}
          </Link>
        </h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <StatusBadge item={item} />
          {item.overdue ? <Badge tone="red">Overdue</Badge> : null}
          {item.late ? <Badge tone="amber">Late</Badge> : null}
          <span>
            <DueDate iso={item.dueAt?.toISOString() ?? null} />
          </span>
        </div>
        <p className="mt-1.5 text-sm text-slate-600">
          {attempts}
          {item.status === "submitted" && item.hasDraft && item.blocked === null ? ". You have started another attempt." : ""}
        </p>
        {item.pendingManual > 0 ? (
          <p className="mt-1 text-sm text-sky-900">Waiting for grading: your instructor still has {item.pendingManual === 1 ? "one answer" : `${item.pendingManual} answers`} to read.</p>
        ) : null}
        {item.blocked ? <p className="mt-1 text-sm text-slate-600">{item.blocked}</p> : null}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-5 sm:justify-end">
        {item.bestScore !== null ? (
          <div className="w-32 text-sm sm:text-right">
            <p className="tabular text-slate-600">
              <span className="text-base font-semibold text-slate-900">{item.bestPercent === null ? "" : percentText(item.bestPercent)}</span>{" "}
              {formatPoints(item.bestScore)}/{points(item.maxScore)}
            </p>
            <ScoreBar percent={item.bestPercent ?? 0} className="mt-1.5 !h-1.5" />
          </div>
        ) : (
          <p className="text-sm text-slate-600">{points(item.maxScore)}</p>
        )}
        <div className="flex flex-col items-stretch gap-1.5 sm:w-32">
          <ButtonLink href={step.href} variant={primary ? "primary" : "secondary"}>
            {step.label}
            <span className="sr-only">: {item.title}</span>
          </ButtonLink>
          {step.label === "Try again" ? (
            <Link href={href} className="rounded text-center text-sm font-medium text-brand-700 hover:underline">
              View results
              <span className="sr-only"> of {item.title}</span>
            </Link>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
