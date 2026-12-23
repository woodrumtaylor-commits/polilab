"use client";

import { useId, type ReactNode } from "react";
import { AlertCircle, ArrowDown, ArrowUp, ChevronDown, Copy, Plus, Trash2, X } from "lucide-react";
import { describeRequirement } from "@/lib/assignments/requirement";
import type { AnalysisRequirement } from "@/lib/assignments/types";
import type { Dataset } from "@/lib/data/dataset";
import { Badge, Button, cn, FieldError, Input, Select } from "@/components/ui";
import { describe, LabeledField } from "../field";
import { describeNumericKey, formatExact, plural, promptPreview } from "../format";
import { MARKDOWN_HELP, MarkdownField } from "../markdown-field";
import { AnalysisKey } from "./analysis-key";
import { moveItem, newLocalId, parseNumber, roundingTrap, type DraftQuestion, type KnownAnalysis, type QuestionIssues } from "./draft";
import { IconButton } from "./icon-button";
import { typeInfo } from "./question-types";

export interface QuestionCardProps {
  question: DraftQuestion;
  /** Position in the whole assignment, starting at 1. */
  number: number;
  open: boolean;
  first: boolean;
  last: boolean;
  /** Other sections it can move to. */
  sections: { id: string; label: string }[];
  datasetId: string;
  dataset: Dataset | null;
  remembered: KnownAnalysis | undefined;
  issues: QuestionIssues | undefined;
  /** A refusal from the server about this question. */
  serverError?: string;
  onToggle: () => void;
  onChange: (change: Partial<DraftQuestion>) => void;
  onKeyBuilt: (requirement: AnalysisRequirement, known: KnownAnalysis) => void;
  onMove: (step: -1 | 1) => void;
  onMoveToSection: (sectionId: string) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function QuestionCard(props: QuestionCardProps) {
  const { question, number, open, first, last, sections, dataset, issues, serverError, onToggle, onChange } = props;
  const { label, icon: Icon } = typeInfo(question.type);
  const name = `question ${number}`;
  const problem = Boolean(issues || serverError);
  const points = parseNumber(question.points);

  return (
    <li id={`card-${question.id}`} className={cn("scroll-mt-4 rounded-xl border bg-white shadow-sm", problem ? "border-red-300" : "border-slate-200")}>
      <div className="flex flex-wrap items-center gap-x-1 gap-y-1 px-3 py-2.5 sm:flex-nowrap sm:px-4">
        <h3 className="min-w-0 flex-1 basis-full sm:basis-auto">
          <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-start gap-3 rounded-md py-1 text-left">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-800">
              <span className="sr-only">Question </span>
              {number}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-sm font-medium text-slate-900", !open && "truncate")}>
                {open ? label : promptPreview(question.prompt) || <span className="font-normal text-slate-500">No question text yet</span>}
              </span>
              {!open ? (
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    {label}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{points === null ? "No points set" : plural(points, "point")}</span>
                  <span aria-hidden="true">·</span>
                  <span className="min-w-0">{keySummary(question, dataset)}</span>
                </span>
              ) : null}
            </span>
            {problem ? (
              <Badge tone="red" className="shrink-0 gap-1">
                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> Needs fixing
              </Badge>
            ) : null}
            <ChevronDown className={cn("mt-1 h-4 w-4 shrink-0 text-slate-400 sm:mr-2 transition-transform", open && "rotate-180")} aria-hidden="true" />
          </button>
        </h3>
        <div className="ml-auto flex items-center sm:border-l sm:border-slate-200 sm:pl-2">
          <IconButton id={`up-${question.id}`} icon={ArrowUp} label={`Move ${name} up`} disabled={first} onClick={() => props.onMove(-1)} />
          <IconButton id={`down-${question.id}`} icon={ArrowDown} label={`Move ${name} down`} disabled={last} onClick={() => props.onMove(1)} />
          <IconButton icon={Copy} label={`Duplicate ${name}`} onClick={props.onDuplicate} />
          <IconButton icon={Trash2} label={`Delete ${name}`} onClick={props.onDelete} className="hover:bg-red-50 hover:text-red-700" />
        </div>
      </div>

      {open ? (
        <div className="space-y-5 border-t border-slate-200 px-4 py-4 sm:px-5">
          <FieldError>{serverError}</FieldError>
          <div className="space-y-4">
            <MarkdownField
              id={`prompt-${question.id}`}
              label="Question"
              value={question.prompt}
              onChange={(prompt) => onChange({ prompt })}
              error={issues?.prompt}
              placeholder={PLACEHOLDERS[question.type]}
              help={MARKDOWN_HELP}
            />
            {question.type === "choice" ? <Options {...props} /> : null}
            <div className="grid gap-4 sm:grid-cols-[7rem_1fr]">
              <LabeledField id={`points-${question.id}`} label="Points" error={issues?.points}>
                <Input
                  {...describe(`points-${question.id}`, issues?.points)}
                  inputMode="decimal"
                  value={question.points}
                  onChange={(event) => onChange({ points: event.target.value })}
                />
              </LabeledField>
              <MarkdownField
                id={`hint-${question.id}`}
                label="Hint"
                optional
                rows={1}
                value={question.hint}
                onChange={(hint) => onChange({ hint })}
                help="A nudge students can open while they work. It does not cost them points."
              />
            </div>
          </div>

          <KeyPanel type={question.type}>
            <KeyFields {...props} />
          </KeyPanel>

          {sections.length > 0 ? (
            <div className="flex items-center gap-2 text-sm">
              <label htmlFor={`section-${question.id}`} className="shrink-0 text-slate-600">
                Move to section
              </label>
              <Select
                id={`section-${question.id}`}
                value=""
                onChange={(event) => event.target.value && props.onMoveToSection(event.target.value)}
                className="!h-8 max-w-64"
              >
                <option value="">Choose a section…</option>
                {sections.map((section) => (
                  <option key={section.id} value={section.id}>
                    {section.label}
                  </option>
                ))}
              </Select>
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

const PLACEHOLDERS: Record<DraftQuestion["type"], string> = {
  numeric: "What percentage of Democrats approve of the president’s job performance?",
  choice: "What is the level of measurement of the variable `party`?",
  analysis: "Run a crosstab with approval in the rows and party in the columns, and attach it.",
  text: "In one or two sentences, describe how approval differs between the parties.",
};

function keySummary(question: DraftQuestion, dataset: Dataset | null): string {
  switch (question.type) {
    case "numeric": {
      const value = parseNumber(question.value);
      const tolerance = parseNumber(question.tolerance);
      return value === null || tolerance === null ? "No correct answer yet" : `Answer: ${describeNumericKey({ value, tolerance }, question.unit)}`;
    }
    case "choice": {
      const correct = question.options.find((option) => option.id === question.correctId);
      return correct?.text.trim() ? `Answer: ${correct.text}` : "No correct option yet";
    }
    case "analysis":
      return question.requirement ? describeRequirement(question.requirement, dataset ?? undefined) : "No expected analysis yet";
    case "text":
      return "You grade this by hand";
  }
}

function KeyPanel({ type, children }: { type: DraftQuestion["type"]; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-4">
      <h4 id={id} className="text-sm font-semibold text-slate-900">
        {type === "text" ? "For grading" : "Answer key"}
      </h4>
      <p className="mb-3 mt-0.5 text-xs text-slate-500">
        {type === "text"
          ? "You grade written answers by hand on the submissions page. A blank answer gets 0 automatically."
          : "Students do not see this until the answers are released (see Settings)."}
      </p>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function KeyFields({ question, issues, datasetId, dataset, remembered, onKeyBuilt, onChange }: QuestionCardProps) {
  const id = question.id;
  if (question.type === "text") {
    return (
      <>
        <MarkdownField
          id={`rubric-${id}`}
          label="Rubric"
          optional
          value={question.rubric}
          onChange={(rubric) => onChange({ rubric })}
          placeholder="2 points: compares the right percentages and states the direction. 1 point: only one of these."
          help="Shown to you while you grade. Students never see it."
        />
        <MarkdownField
          id={`sample-${id}`}
          label="Sample answer"
          optional
          value={question.sampleAnswer}
          onChange={(sampleAnswer) => onChange({ sampleAnswer })}
          help="Shown to students when the answers are released."
        />
      </>
    );
  }
  return (
    <>
      {question.type === "numeric" ? <NumericKey question={question} issues={issues} onChange={onChange} /> : null}
      {question.type === "choice" ? (
        <p className="text-sm text-slate-700">
          {question.options.find((option) => option.id === question.correctId)?.text.trim() ? (
            <>
              Correct option: <strong className="font-semibold">{question.options.find((option) => option.id === question.correctId)?.text}</strong>
            </>
          ) : (
            "Mark the correct option in the list above."
          )}
        </p>
      ) : null}
      {question.type === "analysis" ? (
        <AnalysisKey
          id={`requirement-${id}`}
          datasetId={datasetId}
          dataset={dataset}
          requirement={question.requirement}
          remembered={remembered}
          error={issues?.requirement}
          onChange={onKeyBuilt}
        />
      ) : null}
      <MarkdownField
        id={`explanation-${id}`}
        label="Explanation"
        optional
        value={question.explanation}
        onChange={(explanation) => onChange({ explanation })}
        help="Shown to students with the correct answer when the answers are released."
      />
    </>
  );
}

function NumericKey({ question, issues, onChange }: Pick<QuestionCardProps, "question" | "issues" | "onChange">) {
  const id = question.id;
  const value = parseNumber(question.value);
  const tolerance = parseNumber(question.tolerance);
  const trap = roundingTrap(question);
  const decimalChoices = ["0", "1", "2", "3", "4"];
  if (question.decimals && !decimalChoices.includes(question.decimals)) decimalChoices.push(question.decimals);
  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <LabeledField id={`value-${id}`} label="Correct answer" error={issues?.value}>
          <Input
            {...describe(`value-${id}`, issues?.value)}
            inputMode="decimal"
            placeholder="45.3"
            value={question.value}
            onChange={(event) => onChange({ value: event.target.value })}
          />
        </LabeledField>
        <LabeledField id={`tolerance-${id}`} label="Tolerance (plus or minus)" error={issues?.tolerance}>
          <Input
            {...describe(`tolerance-${id}`, issues?.tolerance)}
            inputMode="decimal"
            value={question.tolerance}
            onChange={(event) => onChange({ tolerance: event.target.value })}
          />
        </LabeledField>
        <LabeledField id={`decimals-${id}`} label="Decimals to ask for">
          <Select {...describe(`decimals-${id}`)} value={question.decimals} onChange={(event) => onChange({ decimals: event.target.value })}>
            <option value="">Do not say</option>
            {decimalChoices.map((n) => (
              <option key={n} value={n}>
                {n === "0" ? "Whole number" : n === "1" ? "1 decimal" : `${n} decimals`}
              </option>
            ))}
          </Select>
        </LabeledField>
        <LabeledField id={`unit-${id}`} label="Unit" optional>
          <Input
            {...describe(`unit-${id}`)}
            maxLength={40}
            placeholder="%, years, points"
            value={question.unit}
            onChange={(event) => onChange({ unit: event.target.value })}
          />
        </LabeledField>
      </div>
      <p aria-live="polite" className="text-xs leading-relaxed text-slate-600">
        {value !== null && tolerance !== null && tolerance >= 0
          ? tolerance > 0
            ? `Answers from ${formatExact(tidy(value - tolerance))} to ${formatExact(tidy(value + tolerance))} are correct.`
            : `Only ${formatExact(value)} is correct. Use this for counts.`
          : "Answers within plus or minus the tolerance are correct. Use 0 for counts, and at least 0.1 for percentages rounded to one decimal."}
      </p>
      {trap ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">{trap}</p> : null}
    </div>
  );
}

/** 45.3 + 0.1 without binary dust. */
const tidy = (value: number) => Number(value.toPrecision(12));

function Options({ question, issues, onChange }: QuestionCardProps) {
  const { options } = question;
  const set = (next: typeof options) => onChange({ options: next });
  const legendId = `options-${question.id}`;
  return (
    <fieldset aria-describedby={`${legendId}-error`} className="space-y-2">
      <legend className="mb-1 text-sm font-medium text-slate-700">
        Options <span className="font-normal text-slate-500">(select the circle beside the correct one)</span>
      </legend>
      <ul className="space-y-2">
        {options.map((option, i) => {
          const correct = option.id === question.correctId;
          const letter = String.fromCharCode(65 + i);
          return (
            <li key={option.id} className={cn("flex items-center gap-2 rounded-lg border px-2 py-1.5", correct ? "border-emerald-300 bg-emerald-50" : "border-slate-200")}>
              <input
                type="radio"
                name={`correct-${question.id}`}
                id={i === 0 ? `correct-${question.id}` : undefined}
                checked={correct}
                onChange={() => onChange({ correctId: option.id })}
                aria-label={`Option ${letter} is correct`}
                className="ml-1 h-4 w-4 shrink-0 accent-emerald-600"
              />
              <Input
                id={i === 0 ? legendId : undefined}
                aria-label={`Option ${letter}`}
                placeholder={`Option ${letter}`}
                maxLength={2000}
                value={option.text}
                onChange={(event) => set(options.map((item) => (item.id === option.id ? { ...item, text: event.target.value } : item)))}
                className="!h-9 min-w-0"
              />
              {correct ? <span className="hidden shrink-0 text-xs font-medium text-emerald-800 sm:inline">Correct</span> : null}
              <span className="flex shrink-0">
                <IconButton icon={ArrowUp} label={`Move option ${letter} up`} disabled={i === 0} onClick={() => set(moveItem(options, i, -1))} />
                <IconButton icon={ArrowDown} label={`Move option ${letter} down`} disabled={i === options.length - 1} onClick={() => set(moveItem(options, i, 1))} />
                <IconButton
                  icon={X}
                  label={`Remove option ${letter}`}
                  disabled={options.length <= 2}
                  onClick={() => onChange({ options: options.filter((item) => item.id !== option.id), correctId: correct ? null : question.correctId })}
                />
              </span>
            </li>
          );
        })}
      </ul>
      <div id={`${legendId}-error`}>
        <FieldError>{issues?.options}</FieldError>
        <FieldError>{issues?.correct}</FieldError>
      </div>
      <Button variant="ghost" size="sm" disabled={options.length >= 26} onClick={() => set([...options, { id: newLocalId("o"), text: "" }])}>
        <Plus className="h-4 w-4" aria-hidden="true" /> Add option
      </Button>
    </fieldset>
  );
}
