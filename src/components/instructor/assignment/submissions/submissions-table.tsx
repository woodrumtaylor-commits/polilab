import Link from "next/link";
import type { StudentSubmissions } from "@/lib/server/grading";
import { Badge, ButtonLink, Table, TableWrap, Td, Th } from "@/components/ui";
import { formatNumber, formatPercent, plural } from "../format";
import { LocalTime } from "../local-time";

/** Every enrolled student, with what they handed in and what still needs a grade. */
export function SubmissionsTable({ students, base }: { students: StudentSubmissions[]; base: string }) {
  return (
    <TableWrap className="relative shadow-sm">
      <Table className="min-w-[44rem]">
        <caption className="sr-only">Submissions by student</caption>
        <thead>
          <tr>
            <Th scope="col">Student</Th>
            <Th scope="col" className="text-right">
              Attempts used
            </Th>
            <Th scope="col" className="text-right">
              Best score
            </Th>
            <Th scope="col" className="text-right">
              Percent
            </Th>
            <Th scope="col">Latest submission</Th>
            <Th scope="col">
              <span className="sr-only">Action</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {students.map(({ student, attemptsUsed, best, latest, needsGrading }) => (
            <tr key={student.id}>
              <th scope="row" className="border-b border-slate-100 px-3 py-2.5 text-left align-top font-normal">
                {best ? (
                  <Link href={`${base}/${best.submissionId}`} className="rounded font-medium text-slate-900 hover:text-brand-700 hover:underline">
                    {student.name}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-900">{student.name}</span>
                )}
                <span className="block text-xs text-slate-500">{student.email}</span>
              </th>
              {best && latest ? (
                <>
                  <Td className="tabular py-2.5 text-right">{attemptsUsed}</Td>
                  <Td className="tabular whitespace-nowrap py-2.5 text-right">
                    <span className="font-semibold">{formatNumber(best.score)}</span> / {formatNumber(best.maxScore)}
                    {best.pendingManual > 0 ? <span className="block text-xs text-slate-500">so far</span> : null}
                    {best.late && best.submissionId !== latest.submissionId ? <span className="block text-xs text-amber-800">late attempt</span> : null}
                  </Td>
                  <Td className="tabular py-2.5 text-right">{formatPercent(best.percent)}</Td>
                  <Td className="py-2.5">
                    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                      {latest.submittedAt ? <LocalTime value={latest.submittedAt} /> : "–"}
                      {latest.late ? <Badge tone="amber">Late</Badge> : null}
                    </span>
                  </Td>
                </>
              ) : (
                <Td colSpan={4} className="py-2.5 text-slate-500">
                  Nothing submitted yet
                </Td>
              )}
              <Td className="py-2 text-right">
                {needsGrading.length > 0 ? (
                  <span className="inline-flex items-center gap-2">
                    {needsGrading.length > 1 ? <span className="text-xs text-slate-500">{plural(needsGrading.length, "attempt")}</span> : null}
                    <ButtonLink href={`${base}/${needsGrading[0]}`} size="sm">
                      Grade<span className="sr-only"> {student.name}</span>
                    </ButtonLink>
                  </span>
                ) : best ? (
                  <ButtonLink href={`${base}/${best.submissionId}`} size="sm" variant="ghost">
                    Review<span className="sr-only"> {student.name}</span>
                  </ButtonLink>
                ) : null}
              </Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </TableWrap>
  );
}
