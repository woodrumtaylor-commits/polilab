import Link from "next/link";
import { Badge, cn } from "@/components/ui";
import type { Gradebook } from "@/lib/server/grading";
import { formatPercent, formatPoints } from "./format";
import { LocalDate } from "./local-date";

const head = "sticky top-0 z-10 border-b border-slate-200 bg-slate-50 px-3 py-2 text-left align-bottom text-xs font-semibold text-slate-700";
const firstColumn = "sticky left-0 w-36 min-w-36 max-w-36 border-r border-r-slate-200 px-3 py-2 text-left sm:w-52 sm:min-w-52 sm:max-w-52";
const cell = "border-b border-slate-100 px-3 py-2 align-top tabular";

/** Students down, published assignments across. The name column and the header row stay put while scrolling. */
export function GradebookTable({ gradebook, now }: { gradebook: Gradebook; now: Date }) {
  const base = `/instructor/courses/${gradebook.course.id}/assignments`;
  return (
    <div
      className="max-h-[70vh] overflow-auto rounded-xl border border-slate-200 bg-white"
      tabIndex={0}
      role="region"
      aria-label="Gradebook table"
    >
      <table className="w-full border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th scope="col" className={cn(head, firstColumn, "z-30")}>
              Student
            </th>
            {gradebook.assignments.map((assignment) => (
              <th key={assignment.id} scope="col" className={cn(head, "min-w-36 max-w-48")}>
                <Link href={`${base}/${assignment.id}/submissions`} className="line-clamp-2 hover:text-brand-700 hover:underline" title={assignment.title}>
                  {assignment.title}
                </Link>
                <span className="mt-1 block font-normal text-slate-500">
                  {formatPoints(assignment.maxScore)} points
                  {assignment.dueAt ? (
                    <>
                      {" · due "}
                      <LocalDate value={assignment.dueAt} />
                    </>
                  ) : null}
                </span>
              </th>
            ))}
            <th scope="col" className={cn(head, "min-w-24 border-l border-l-slate-200")}>
              Total points
            </th>
            <th scope="col" className={cn(head, "min-w-28")}>
              Average on submitted work
            </th>
            <th scope="col" className={cn(head, "min-w-28")}>
              Grade to date
              <span className="block font-normal text-slate-500">missing = 0</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {gradebook.students.map((student) => (
            <tr key={student.id} className="group">
              <th scope="row" className={cn(firstColumn, "z-20 border-b border-b-slate-100 bg-white align-top font-medium text-slate-900 group-hover:bg-slate-50")}>
                <span className="block break-words">{student.name}</span>
              </th>
              {gradebook.assignments.map((assignment) => {
                const grade = student.cells[assignment.id];
                const pastDue = assignment.dueAt !== null && now > assignment.dueAt;
                const summary = grade
                  ? `${formatPoints(grade.points)} of ${formatPoints(grade.maxScore)} points (${formatPercent(grade.percent)})${grade.late ? ", late" : ""}${grade.pendingManual > 0 ? ", written answers waiting for grading" : ""}`
                  : pastDue
                    ? "Nothing submitted, past due"
                    : "Nothing submitted yet";
                return (
                  <td key={assignment.id} className={cn(cell, "group-hover:bg-slate-50")}>
                    <Link
                      href={grade ? `${base}/${assignment.id}/submissions/${grade.submissionId}` : `${base}/${assignment.id}/submissions`}
                      title={summary}
                      aria-label={`${student.name}, ${assignment.title}: ${summary}`}
                      className="flex min-h-6 flex-wrap items-center gap-1.5 rounded hover:underline"
                    >
                      {grade ? (
                        <>
                          <span className="font-medium text-slate-900">{formatPoints(grade.points)}</span>
                          {grade.late ? <Badge tone="amber">Late</Badge> : null}
                          {grade.pendingManual > 0 ? <Badge tone="blue">To grade</Badge> : null}
                        </>
                      ) : pastDue ? (
                        <Badge tone="red">Missing</Badge>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </Link>
                  </td>
                );
              })}
              <td className={cn(cell, "border-l border-l-slate-200 font-medium text-slate-900 group-hover:bg-slate-50")}>
                {formatPoints(student.totalPoints)}
                <span className="font-normal text-slate-500"> / {formatPoints(gradebook.totalPossible)}</span>
              </td>
              <td className={cn(cell, "group-hover:bg-slate-50")}>{formatPercent(student.averagePercent)}</td>
              <td className={cn(cell, "group-hover:bg-slate-50")}>{formatPercent(student.percentToDate)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className={cn(firstColumn, "bottom-0 z-30 border-t border-t-slate-300 bg-slate-50 font-semibold text-slate-900")}>
              Class average
            </th>
            {gradebook.assignments.map((assignment) => (
              <td key={assignment.id} className="tabular sticky bottom-0 z-10 border-t border-slate-300 bg-slate-50 px-3 py-2">
                <span className="font-semibold text-slate-900">{formatPercent(assignment.averagePercent)}</span>
                <span className="block text-xs text-slate-500">{assignment.submittedCount} submitted</span>
              </td>
            ))}
            <td colSpan={3} className="sticky bottom-0 z-10 border-t border-l border-slate-300 bg-slate-50" />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
