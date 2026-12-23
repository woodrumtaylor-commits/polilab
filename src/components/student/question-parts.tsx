import type { ReactNode } from "react";
import { Badge, Card, cn, Markdown } from "@/components/ui";
import type { AssignmentSection, Question } from "@/lib/assignments/types";
import { points } from "./answers";

/* Pieces shared by the working screen, the preview and the results. */

export const questionDomId = (id: string) => `question-${id}`;
export const promptDomId = (id: string) => `prompt-${id}`;

export function AssignmentIntro({ description }: { description: string }) {
  return description.trim() ? <Markdown className="text-[15px] text-slate-800">{description}</Markdown> : null;
}

export function SectionIntro({ section }: { section: AssignmentSection }) {
  if (!section.title && !section.body) return null;
  return (
    <div>
      {section.title ? <h2 className="text-lg font-semibold tracking-tight text-slate-900">{section.title}</h2> : null}
      {section.body ? <Markdown className="mt-1.5 text-slate-700">{section.body}</Markdown> : null}
    </div>
  );
}

/** The frame of one question: number, points, prompt. */
export function QuestionFrame({
  question,
  number,
  status,
  highlight,
  children,
}: {
  question: Question;
  number: number;
  /** Beside the number, e.g. a "Correct" badge. */
  status?: ReactNode;
  highlight?: boolean;
  children: ReactNode;
}) {
  return (
    <Card
      id={questionDomId(question.id)}
      tabIndex={-1}
      role="group"
      aria-labelledby={`${questionDomId(question.id)}-title`}
      className={cn("min-w-0 scroll-mt-4 px-4 py-4 sm:px-5", highlight && "border-brand-400 ring-2 ring-brand-200")}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 id={`${questionDomId(question.id)}-title`} className="text-sm font-semibold text-slate-900">
          Question {number}
        </h3>
        <div className="flex items-center gap-2">{status ?? <Badge>{points(question.points)}</Badge>}</div>
      </div>
      <div id={promptDomId(question.id)}>
        <Markdown className="text-[15px] text-slate-900 [&_code]:break-words">{question.prompt}</Markdown>
      </div>
      <div className="mt-3">{children}</div>
    </Card>
  );
}
