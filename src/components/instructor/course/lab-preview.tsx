import { Card, CardTitle, Markdown } from "@/components/ui";
import type { AnswerKey, LabTemplate, Question } from "@/lib/assignments/types";
import { describeRequirement } from "@/lib/assignments/requirement";
import type { Dataset } from "@/lib/data/dataset";
import { formatPoints, plural } from "./format";

const TYPE_LABEL: Record<Question["type"], string> = {
  numeric: "Number",
  choice: "Multiple choice",
  analysis: "Run an analysis",
  text: "Written answer",
};

/** Every question next to its answer key. Server component for instructor pages only. */
export function LabQuestions({ lab, dataset }: { lab: LabTemplate; dataset?: Dataset }) {
  // Numbering runs through the whole lab, across sections.
  const numbers = new Map(lab.content.sections.flatMap((section) => section.questions).map((question, index) => [question.id, index + 1]));
  return (
    <div className="space-y-6">
      {lab.content.sections.map((section) => (
        <Card key={section.id}>
          <div className="border-b border-slate-200 px-5 py-4">
            <CardTitle>{section.title}</CardTitle>
            {section.body ? <Markdown className="mt-2">{section.body}</Markdown> : null}
          </div>
          <ol className="divide-y divide-slate-200">
            {section.questions.map((question) => (
              <li key={question.id} className="grid gap-4 px-5 py-4 md:grid-cols-[3fr_2fr]">
                <div className="min-w-0">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Question {numbers.get(question.id)} · {TYPE_LABEL[question.type]} · {formatPoints(question.points)}{" "}
                    {question.points === 1 ? "point" : "points"}
                  </h3>
                  <Markdown className="mt-2">{question.prompt}</Markdown>
                  <StudentInput question={question} />
                  {question.hint ? (
                    <div className="mt-2 text-sm text-slate-500">
                      <p className="font-medium">Hint (shown if the student asks)</p>
                      <Markdown>{question.hint}</Markdown>
                    </div>
                  ) : null}
                </div>
                <Key question={question} answer={lab.keys[question.id]} dataset={dataset} />
              </li>
            ))}
          </ol>
        </Card>
      ))}
    </div>
  );
}

function StudentInput({ question }: { question: Question }) {
  if (question.type === "choice") {
    return (
      <ul className="mt-2 space-y-1">
        {question.options.map((option) => (
          <li key={option.id} className="flex items-start gap-2 text-sm text-slate-800">
            <span aria-hidden="true" className="mt-1 h-3.5 w-3.5 shrink-0 rounded-full border border-slate-400" />
            {option.text}
          </li>
        ))}
      </ul>
    );
  }
  const placeholder = {
    numeric: `Students type a number${question.type === "numeric" && question.unit ? ` (${question.unit})` : ""}${
      question.type === "numeric" && question.decimals !== undefined
        ? question.decimals === 0
          ? ", rounded to a whole number"
          : `, rounded to ${plural(question.decimals, "decimal place")}`
        : ""
    }.`,
    analysis: "Students build an analysis in the workspace and attach it.",
    text: "Students write a short answer. You grade it.",
  }[question.type];
  return <p className="mt-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-500">{placeholder}</p>;
}

function Key({ question, answer, dataset }: { question: Question; answer: AnswerKey | undefined; dataset?: Dataset }) {
  return (
    <div className="h-fit min-w-0 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-slate-800">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-amber-800">Answer key · instructors only</h4>
      <div className="mt-2 space-y-2">
        {!answer ? <p>No key for this question.</p> : null}
        {answer?.type === "numeric" ? (
          <p>
            <strong>{answer.value.toLocaleString("en-US", { maximumFractionDigits: 6 })}</strong>
            {question.type === "numeric" && question.unit ? ` ${question.unit}` : ""}
            <span className="block text-slate-600">
              {answer.tolerance > 0 ? `Full credit within ± ${answer.tolerance} of this.` : "Must match exactly."}
            </span>
          </p>
        ) : null}
        {answer?.type === "choice" && question.type === "choice" ? (
          <p>
            Correct option: <strong>{question.options.find((option) => option.id === answer.optionId)?.text ?? answer.optionId}</strong>
          </p>
        ) : null}
        {answer?.type === "analysis" ? <p>{describeRequirement(answer.requirement, dataset)}</p> : null}
        {answer?.type === "text" ? (
          <>
            {answer.rubric ? (
              <div>
                <p className="font-medium">What a good answer contains</p>
                <Markdown>{answer.rubric}</Markdown>
              </div>
            ) : null}
            {answer.sampleAnswer ? (
              <div>
                <p className="font-medium">Sample answer</p>
                <Markdown>{answer.sampleAnswer}</Markdown>
              </div>
            ) : null}
          </>
        ) : null}
        {answer && answer.type !== "text" && answer.explanation ? (
          <div className="border-t border-amber-200 pt-2">
            <p className="font-medium">Explanation</p>
            <Markdown>{answer.explanation}</Markdown>
          </div>
        ) : null}
      </div>
    </div>
  );
}
