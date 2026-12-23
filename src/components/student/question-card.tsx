"use client";

import { useState, type ReactNode } from "react";
import { CircleCheck, CircleDashed, CircleMinus, CircleX, Lightbulb, MessageSquareText, Paperclip, PencilRuler } from "lucide-react";
import { Button, cn, Input, Markdown, Textarea } from "@/components/ui";
import type { StudentQuestionResult } from "@/lib/assignments/grade";
import type { AnalysisQuestion, Answer, ChoiceQuestion, NumericQuestion, Question, TextQuestion } from "@/lib/assignments/types";
import type { Dataset } from "@/lib/data/dataset";
import { summarizeSpec } from "@/lib/stats/spec";
import { answerTo } from "./answers";
import { formatNumber, parseTypedNumber, roundingNote } from "./parse-number";
import { promptDomId, QuestionFrame } from "./question-parts";

/** What an analysis question can ask of the workspace. */
export interface AnalysisControls {
  /** This question receives the next attachment. */
  active: boolean;
  /** The question's attachment is what the workspace shows now. */
  onScreen: boolean;
  dataset: Dataset | null;
  build: () => void;
  view: () => void;
  remove: () => void;
}

/** One question with its input. */
export function QuestionCard({
  question,
  number,
  answer,
  onAnswer,
  onUnreadable,
  analysis,
  previous,
}: {
  question: Question;
  number: number;
  answer: Answer | undefined;
  onAnswer: (answer: Answer) => void;
  /** Tells the parent whether the number box holds something that is not a number. */
  onUnreadable: (unreadable: boolean) => void;
  analysis: AnalysisControls;
  /** How this question went in the student's last attempt. */
  previous?: StudentQuestionResult;
}) {
  return (
    <QuestionFrame question={question} number={number} highlight={question.type === "analysis" && analysis.active}>
      {previous ? <LastTime result={previous} /> : null}
      <QuestionInput question={question} number={number} answer={answer} onAnswer={onAnswer} onUnreadable={onUnreadable} analysis={analysis} />
      {question.hint ? <Hint text={question.hint} number={number} /> : null}
    </QuestionFrame>
  );
}

function QuestionInput(props: {
  question: Question;
  number: number;
  answer: Answer | undefined;
  onAnswer: (answer: Answer) => void;
  onUnreadable: (unreadable: boolean) => void;
  analysis: AnalysisControls;
}) {
  const { question, number, onAnswer, onUnreadable, analysis } = props;
  const answer = answerTo(question, props.answer ? { [question.id]: props.answer } : {});
  switch (question.type) {
    case "numeric":
      return (
        <NumericInput
          question={question}
          value={answer?.type === "numeric" ? answer.value : null}
          onChange={(value, unreadable) => {
            onUnreadable(unreadable);
            onAnswer({ type: "numeric", value });
          }}
        />
      );
    case "choice":
      return (
        <ChoiceInput
          question={question}
          value={answer?.type === "choice" ? answer.optionId : null}
          onChange={(optionId) => onAnswer({ type: "choice", optionId })}
        />
      );
    case "analysis":
      return <AnalysisInput question={question} number={number} answer={answer} controls={analysis} />;
    case "text":
      return <TextInput question={question} value={answer?.type === "text" ? answer.text : ""} onChange={(text) => onAnswer({ type: "text", text })} />;
  }
}

/* ---------------------------------------------------------------- numeric */

function NumericInput({
  question,
  value,
  onChange,
}: {
  question: NumericQuestion;
  value: number | null;
  onChange: (value: number | null, unreadable: boolean) => void;
}) {
  const [typed, setTyped] = useState(() => (value === null ? "" : String(value)));
  const [left, setLeft] = useState(true);
  const read = parseTypedNumber(typed, question.unit);
  const plain = read.value !== null && String(read.value) === typed.trim();
  const problem = left ? read.problem : undefined;
  const helpId = `help-${question.id}`;
  const rounding = roundingNote(question.decimals);
  return (
    <div>
      <div className="flex items-center gap-2">
        <Input
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={40}
          value={typed}
          aria-labelledby={promptDomId(question.id)}
          aria-describedby={helpId}
          aria-invalid={problem ? true : undefined}
          className={cn("tabular !w-40 !text-base sm:!text-sm", problem && "!border-amber-500")}
          onFocus={() => setLeft(false)}
          onBlur={() => setLeft(true)}
          onChange={(event) => {
            setTyped(event.target.value);
            const next = parseTypedNumber(event.target.value, question.unit);
            onChange(next.value, next.problem !== undefined);
          }}
        />
        {question.unit ? <span className="text-sm font-medium text-slate-700">{question.unit}</span> : null}
      </div>
      <p id={helpId} role="status" className={cn("mt-1.5 text-xs", problem ? "font-medium text-amber-800" : "text-slate-600")}>
        {problem ?? [rounding, read.value !== null && !plain ? `We read this as ${formatNumber(read.value)}.` : null].filter(Boolean).join(" ")}
      </p>
    </div>
  );
}

/* ----------------------------------------------------------------- choice */

function ChoiceInput({ question, value, onChange }: { question: ChoiceQuestion; value: string | null; onChange: (optionId: string) => void }) {
  return (
    <div role="radiogroup" aria-labelledby={promptDomId(question.id)} className="space-y-2">
      {question.options.map((option) => {
        const checked = option.id === value;
        return (
          <label
            key={option.id}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-500",
              checked ? "border-brand-500 bg-brand-50 text-slate-900" : "border-slate-200 text-slate-800 hover:border-slate-300 hover:bg-slate-50",
            )}
          >
            <input
              type="radio"
              name={`choice-${question.id}`}
              value={option.id}
              checked={checked}
              onChange={() => onChange(option.id)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600 outline-none"
            />
            <span className="min-w-0">
              <OptionText text={option.text} />
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** Options are short Markdown, so `variable` names look like they do in the prompt. */
export function OptionText({ text }: { text: string }) {
  return <Markdown className="!leading-snug text-inherit">{text}</Markdown>;
}

/* --------------------------------------------------------------- analysis */

function AnalysisInput({
  question,
  number,
  answer,
  controls,
}: {
  question: AnalysisQuestion;
  number: number;
  answer: Answer | undefined;
  controls: AnalysisControls;
}) {
  const spec = answer?.type === "analysis" ? answer.spec : null;
  const { active, onScreen, dataset } = controls;
  if (!spec) {
    return (
      <div className={cn("rounded-lg border border-dashed px-4 py-3", active ? "border-brand-300 bg-brand-50" : "border-slate-300 bg-slate-50")}>
        <p className={cn("text-sm", active ? "text-brand-900" : "text-slate-700")}>
          {active
            ? `Now build it in the workspace. When the result looks right, press “Attach to question ${number}”.`
            : "You answer this one with a table or chart that you build in the workspace."}
        </p>
        <Button size="sm" className="mt-2.5" variant={active ? "secondary" : "primary"} onClick={controls.build} aria-describedby={promptDomId(question.id)}>
          <PencilRuler className="h-4 w-4" aria-hidden="true" /> {active ? "Go to the workspace" : "Build this in the workspace"}
        </Button>
      </div>
    );
  }
  return (
    <div className="rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3">
      <p className="flex items-start gap-2 text-sm text-emerald-950">
        <Paperclip className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
        <span className="min-w-0">
          <span className="font-semibold">Attached.</span> <span className="break-words">{summarizeSpec(spec, dataset ?? undefined)}</span>
        </span>
      </p>
      {active && !onScreen ? (
        <p className="mt-2 text-sm text-emerald-950">To replace it, change the analysis in the workspace and press “Attach to question {number}”.</p>
      ) : null}
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={controls.view} aria-label={`View the analysis attached to question ${number}`}>
          View
        </Button>
        <Button size="sm" variant="secondary" onClick={controls.build} aria-label={`Replace the analysis attached to question ${number}`}>
          Replace
        </Button>
        <Button size="sm" variant="ghost" onClick={controls.remove} aria-label={`Remove the analysis attached to question ${number}`}>
          Remove
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- text */

function TextInput({ question, value, onChange }: { question: TextQuestion; value: string; onChange: (text: string) => void }) {
  const helpId = `help-${question.id}`;
  return (
    <div>
      <Textarea
        rows={5}
        maxLength={20_000}
        value={value}
        placeholder="Write your answer here"
        aria-labelledby={promptDomId(question.id)}
        aria-describedby={helpId}
        className="field-sizing-content max-h-96 min-h-32 !text-base leading-relaxed sm:!text-sm"
        onChange={(event) => onChange(event.target.value)}
      />
      <p id={helpId} className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
        <MessageSquareText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> Your instructor reads and grades this one.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ extras */

function Hint({ text, number }: { text: string; number: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3">
      <button
        type="button"
        aria-expanded={open}
        aria-label={open ? `Hide the hint for question ${number}` : `Show a hint for question ${number}`}
        onClick={() => setOpen(!open)}
        className="-ml-1.5 inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm font-medium text-brand-700 hover:bg-brand-50"
      >
        <Lightbulb className="h-4 w-4" aria-hidden="true" /> {open ? "Hide hint" : "Show a hint"}
      </button>
      {open ? (
        <div className="mt-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2">
          <Markdown className="text-slate-800">{text}</Markdown>
        </div>
      ) : null}
    </div>
  );
}

/** On a second try: what to fix, and what to leave alone. */
function LastTime({ result }: { result: StudentQuestionResult }) {
  const right = result.correct === true;
  const waiting = result.score === null;
  let note: ReactNode;
  const blank = !waiting && !right && result.feedback === "No answer given.";
  if (blank) note = "You left this one blank last time.";
  else if (waiting) note = "Your instructor has not graded your last answer yet.";
  else if (right) note = "You got this right last time, so you can leave it as it is.";
  else if ((result.score ?? 0) > 0) note = "You got part of this last time.";
  else note = "Not right last time.";
  const Icon = right ? CircleCheck : blank ? CircleDashed : (result.score ?? 0) > 0 ? CircleMinus : CircleX;
  return (
    <div className={cn("mb-3 flex items-start gap-2 rounded-lg px-3 py-2 text-sm", right ? "bg-emerald-50 text-emerald-900" : waiting ? "bg-slate-100 text-slate-700" : "bg-amber-50 text-amber-900")}>
      {waiting ? null : <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}
      <p className="min-w-0">
        {note} {!right && !blank && result.feedback ? result.feedback : null} {result.comment ? <>Your instructor wrote: “{result.comment}”</> : null}
      </p>
    </div>
  );
}
