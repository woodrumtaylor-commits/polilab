"use client";

import { useCallback, useImperativeHandle, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from "react";
import { flushSync } from "react-dom";
import { ArrowLeft, Check, CircleCheck, Columns2, ListChecks, PanelLeftClose, PencilRuler, X } from "lucide-react";
import { Button, cn, Markdown } from "@/components/ui";
import { useDataset, Workspace } from "@/components/workspace";
import type { StudentQuestionResult } from "@/lib/assignments/grade";
import type { Answer, Answers, AssignmentContent } from "@/lib/assignments/types";
import { specsEqual } from "@/lib/stats/spec";
import type { AnalysisSpec } from "@/lib/stats/types";
import { answerTo, isAnswered, numberQuestions, type NumberedQuestion } from "./answers";
import { QuestionCard } from "./question-card";
import { questionDomId, SectionIntro } from "./question-parts";

type Pane = "questions" | "workspace";

export interface WorkbenchProps {
  content: AssignmentContent;
  /** The assignment's dataset. */
  datasetId: string;
  answers: Answers;
  onAnswer: (questionId: string, answer: Answer) => void;
  onUnreadable?: (questionId: string, unreadable: boolean) => void;
  /** Changes when all answers are replaced at once: the inputs start over. */
  epoch?: number;
  /** Results of the student's last attempt, by question id. */
  previous?: Record<string, StudentQuestionResult>;
  /** Above the first question. */
  intro?: ReactNode;
  /** Below the last question. */
  outro?: ReactNode;
  /** Remembers the open analysis across reloads in this tab. Leave out to forget it. */
  storageKey?: string;
  /** The assignment's setting: whether the workspace shows the plain-English reading of each result. */
  showReadings: boolean;
  /** Must give the workbench a height: its two panes scroll on their own. */
  className?: string;
  ref?: Ref<WorkbenchHandle>;
}

export interface WorkbenchHandle {
  /** Brings a question into view and moves the focus there. */
  showQuestion: (questionId: string) => void;
}

const EVEN = 40;
const NARROW = 28;
const MIN = 26;
const MAX = 60;

/** Questions beside the analysis workspace. In a narrow space, one at a time. Knows nothing about saving or submitting. */
export function Workbench({
  content,
  datasetId,
  answers,
  onAnswer,
  onUnreadable,
  epoch = 0,
  previous,
  intro,
  outro,
  storageKey,
  showReadings,
  className,
  ref,
}: WorkbenchProps) {
  const questions = numberQuestions(content);
  const analysisQuestions = questions.filter(({ question }) => question.type === "analysis");
  const data = useDataset(datasetId);
  const dataset = data.status === "ready" ? data.dataset : null;

  const [pane, setPane] = useState<Pane>("questions");
  const [split, setSplit] = useState(EVEN);
  const [loaded, setLoaded] = useState(() => ({ key: 0, spec: storageKey ? recallSpec(storageKey, datasetId) : undefined }));
  const [current, setCurrent] = useState<AnalysisSpec | null>(null);
  /** The analysis question the next attachment goes to. Only ever set by the student. */
  const [targetId, setTargetId] = useState<string | null>(null);
  /** The workspace's own attach button has been used, so it is the one saying "Attached". */
  const [barUsed, setBarUsed] = useState(false);

  const barRef = useRef<HTMLDivElement>(null);
  const questionsRef = useRef<HTMLDivElement>(null);

  const specOf = (id: string): AnalysisSpec | null => {
    const answer = Object.hasOwn(answers, id) ? answers[id] : undefined;
    return answer?.type === "analysis" ? answer.spec : null;
  };
  const isOnScreen = (id: string) => {
    const spec = specOf(id);
    return spec !== null && current !== null && specsEqual(spec, current);
  };

  const target = analysisQuestions.find(({ question }) => question.id === targetId) ?? null;
  const targetOnScreen = target !== null && isOnScreen(target.question.id);

  const onSpecChange = useCallback(
    (spec: AnalysisSpec | null) => {
      setCurrent(spec);
      if (storageKey) rememberSpec(storageKey, spec);
    },
    [storageKey],
  );

  function aim(id: string | null) {
    // The workspace's attach button remembers what it attached. Taking it away for a moment makes it forget,
    // so it never says "Attached" about another question.
    flushSync(() => {
      setTargetId(null);
      setBarUsed(false);
    });
    setTargetId(id);
  }

  function openWorkspace(id: string) {
    flushSync(() => {
      aim(id);
      setPane("workspace");
    });
    barRef.current?.focus({ preventScroll: true });
  }

  function view(id: string) {
    const spec = specOf(id);
    if (spec && !isOnScreen(id)) setLoaded(({ key }) => ({ key: key + 1, spec }));
    openWorkspace(id);
  }

  function goToQuestion(id: string) {
    flushSync(() => setPane("questions"));
    const card = document.getElementById(questionDomId(id));
    const scroller = questionsRef.current;
    if (!card || !scroller) return;
    const top = scroller.scrollTop + card.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 64;
    scroller.scrollTo({ top, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    card.focus({ preventScroll: true });
  }

  useImperativeHandle(ref, () => ({ showQuestion: goToQuestion }));

  // Working on another question ends a finished attachment, so later exploring cannot replace it by accident.
  function onQuestionFocus(id: string) {
    if (targetId !== null && targetId !== id && specOf(targetId) !== null) aim(null);
  }

  const answered = questions.filter(({ question }) => isAnswered(answerTo(question, answers))).length;
  const attach =
    target && !(targetOnScreen && !barUsed)
      ? {
          label: `Attach to question ${target.number}`,
          onAttach: (spec: AnalysisSpec) => {
            onAnswer(target.question.id, { type: "analysis", spec });
            setBarUsed(true);
          },
        }
      : undefined;

  return (
    <div className={cn("@container/bench flex min-h-0 min-w-0 flex-col", className)}>
      <PaneSwitch pane={pane} onChange={setPane} answered={answered} total={questions.length} target={target} />
      <div
        style={{ "--split": `${split}%` } as CSSProperties}
        className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] @4xl/bench:grid-cols-[minmax(19rem,var(--split))_0.75rem_minmax(0,1fr)]"
      >
        <section
          ref={questionsRef}
          aria-label="Questions"
          className={cn(
            "relative [grid-area:1/1] overflow-y-auto overscroll-contain px-4 pb-10 @4xl/bench:visible @4xl/bench:pr-3 @4xl/bench:pl-6",
            pane !== "questions" && "invisible",
          )}
        >
          <Progress questions={questions} answers={answers} answered={answered} onGo={goToQuestion} />
          <div className="space-y-6 pt-2">
            {intro}
            {content.sections.map((section) => (
              <div key={section.id} className="space-y-4">
                <SectionIntro section={section} />
                {section.questions.map((question) => {
                  const number = questions.find((item) => item.question.id === question.id)!.number;
                  return (
                    <div key={`${question.id}:${epoch}`} onFocusCapture={() => onQuestionFocus(question.id)}>
                      <QuestionCard
                        question={question}
                        number={number}
                        answer={answerTo(question, answers)}
                        previous={previous?.[question.id]}
                        onAnswer={(answer) => onAnswer(question.id, answer)}
                        onUnreadable={(unreadable) => onUnreadable?.(question.id, unreadable)}
                        analysis={{
                          active: targetId === question.id,
                          onScreen: isOnScreen(question.id),
                          dataset,
                          build: () => openWorkspace(question.id),
                          view: () => view(question.id),
                          remove: () => {
                            onAnswer(question.id, { type: "analysis", spec: null });
                            aim(null);
                            document.getElementById(questionDomId(question.id))?.focus({ preventScroll: true });
                          },
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            ))}
            {outro}
          </div>
        </section>

        <Divider split={split} onChange={setSplit} />

        <section
          aria-label="Workspace"
          className={cn(
            "[grid-area:1/1] flex min-h-0 min-w-0 flex-col @4xl/bench:visible @4xl/bench:[grid-area:1/3]",
            pane !== "workspace" && "invisible",
          )}
        >
          <TargetBar
            ref={barRef}
            target={target}
            attached={target !== null && specOf(target.question.id) !== null}
            onScreen={targetOnScreen}
            choices={analysisQuestions}
            onChoose={openWorkspace}
            onStop={() => aim(null)}
            onBack={goToQuestion}
            wide={split < EVEN}
            onWiden={() => setSplit(split < EVEN ? EVEN : NARROW)}
          />
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-10 @4xl/bench:pr-6 @4xl/bench:pl-1">
            <Workspace
              key={loaded.key}
              compact
              examples={false}
              datasetId={datasetId}
              initialSpec={loaded.spec}
              onSpecChange={onSpecChange}
              attach={attach}
              showReading={showReadings}
            />
          </div>
        </section>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- navigation */

/** Narrow screens only: which of the two is showing. */
function PaneSwitch({
  pane,
  onChange,
  answered,
  total,
  target,
}: {
  pane: Pane;
  onChange: (pane: Pane) => void;
  answered: number;
  total: number;
  target: NumberedQuestion | null;
}) {
  const items = [
    { id: "questions" as const, icon: ListChecks, label: "Questions", note: `${answered}/${total}`, title: `${answered} of ${total} answered` },
    { id: "workspace" as const, icon: PencilRuler, label: "Workspace", note: target ? `for Q${target.number}` : "", title: target ? `for question ${target.number}` : "" },
  ];
  return (
    <div role="group" aria-label="Show" className="shrink-0 border-b border-slate-200 bg-white px-4 py-2 @4xl/bench:hidden">
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
        {items.map(({ id, icon: Icon, label, note, title }) => (
          <button
            key={id}
            type="button"
            aria-pressed={pane === id}
            onClick={() => onChange(id)}
            className={cn(
              "flex h-9 items-center justify-center gap-2 rounded-md text-sm font-medium",
              pane === id ? "bg-white text-brand-700 shadow-sm" : "text-slate-600 hover:text-slate-900",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            {note ? (
              <>
                <span aria-hidden="true" className="tabular text-xs font-normal text-slate-600">
                  {note}
                </span>
                <span className="sr-only">, {title}</span>
              </>
            ) : null}
          </button>
        ))}
      </div>
    </div>
  );
}

function Progress({
  questions,
  answers,
  answered,
  onGo,
}: {
  questions: NumberedQuestion[];
  answers: Answers;
  answered: number;
  onGo: (id: string) => void;
}) {
  return (
    <nav aria-label="Questions" className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-slate-200 bg-slate-50 px-4 py-3 @4xl/bench:-ml-6 @4xl/bench:pl-6">
      <p className="text-xs font-medium text-slate-600 @max-4xl/bench:hidden">
        {answered} of {questions.length} answered
      </p>
      <ol className="flex flex-wrap gap-1.5">
        {questions.map(({ number, question }) => {
          const done = isAnswered(answerTo(question, answers));
          return (
            <li key={question.id}>
              <button
                type="button"
                onClick={() => onGo(question.id)}
                aria-label={`Go to question ${number}, ${done ? "answered" : "not answered"}`}
                className={cn(
                  "tabular inline-flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-full border px-2 text-xs font-semibold",
                  done ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:border-slate-400",
                )}
              >
                {done ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                {number}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function Divider({ split, onChange }: { split: number; onChange: (split: number) => void }) {
  const limit = (value: number) => Math.min(MAX, Math.max(MIN, Math.round(value)));
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const box = event.currentTarget.parentElement!.getBoundingClientRect();
    onChange(limit(((event.clientX - box.left) / box.width) * 100));
  }
  function onKeyDown(event: KeyboardEvent) {
    const next = { ArrowLeft: split - 4, ArrowRight: split + 4, Home: MIN, End: MAX }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    onChange(limit(next));
  }
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label="Width of the questions"
      aria-orientation="vertical"
      aria-valuenow={split}
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      title="Drag to resize. Double-click to reset."
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={onPointerMove}
      onDoubleClick={() => onChange(EVEN)}
      onKeyDown={onKeyDown}
      className="group hidden cursor-col-resize touch-none items-center justify-center outline-none [grid-area:1/2] @4xl/bench:flex"
    >
      <span className="h-full w-px bg-slate-200 group-hover:w-0.5 group-hover:bg-brand-400 group-active:bg-brand-500" />
      <span className="absolute h-10 w-1.5 rounded-full bg-slate-300 group-hover:bg-brand-500 group-focus-visible:h-14 group-focus-visible:bg-brand-600 group-focus-visible:ring-3 group-focus-visible:ring-brand-300" />
    </div>
  );
}

/* ---------------------------------------------- which question gets this? */

/** Always visible above the workspace: says which question an attachment goes to, and whether it has one. */
function TargetBar({
  ref,
  target,
  attached,
  onScreen,
  choices,
  onChoose,
  onStop,
  onBack,
  wide,
  onWiden,
}: {
  ref: Ref<HTMLDivElement>;
  target: NumberedQuestion | null;
  attached: boolean;
  /** The workspace shows exactly what is attached. */
  onScreen: boolean;
  choices: NumberedQuestion[];
  onChoose: (id: string) => void;
  onStop: () => void;
  onBack: (id: string) => void;
  wide: boolean;
  onWiden: () => void;
}) {
  const WidenIcon = wide ? Columns2 : PanelLeftClose;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className={cn(
        "flex shrink-0 items-center gap-3 border-b px-4 py-2 outline-none @4xl/bench:mr-6 @4xl/bench:ml-1 @4xl/bench:mt-3 @4xl/bench:min-h-13 @4xl/bench:rounded-xl @4xl/bench:border",
        !target && "border-slate-200 bg-white",
        target && !onScreen && "border-brand-300 bg-brand-50",
        target && onScreen && "border-emerald-300 bg-emerald-50",
      )}
    >
      <div className="min-w-0 flex-1" role="status">
        {target === null ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-sm text-slate-700">
            {choices.length === 0 ? (
              <p>Explore the data here to find your answers.</p>
            ) : (
              <>
                <p>Explore freely, or build the analysis for</p>
                {choices.map(({ number, question }) => (
                  <Button key={question.id} size="sm" variant="secondary" className="!h-7 !px-2.5" onClick={() => onChoose(question.id)}>
                    Question {number}
                  </Button>
                ))}
              </>
            )}
          </div>
        ) : onScreen ? (
          <p className="flex items-center gap-2 text-sm font-medium text-emerald-900">
            <CircleCheck className="h-4 w-4 shrink-0" aria-hidden="true" /> This analysis is attached to question {target.number}.
          </p>
        ) : (
          <>
            <p className="text-sm font-medium text-brand-900">
              {attached ? `Changing the analysis for question ${target.number}` : `Building the analysis for question ${target.number}`}
            </p>
            <div className="mt-0.5 line-clamp-3 @4xl/bench:hidden">
              <Markdown className="!leading-snug text-slate-700">{target.question.prompt}</Markdown>
            </div>
          </>
        )}
      </div>
      {target ? (
        <div className="flex shrink-0 items-center gap-1">
          <Button size="sm" variant={onScreen ? "primary" : "secondary"} onClick={() => onBack(target.question.id)} aria-label={`Back to question ${target.number}`}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span className="@4xl/bench:hidden">Back</span>
            <span className="hidden @4xl/bench:inline">Question {target.number}</span>
          </Button>
          <button
            type="button"
            onClick={onStop}
            aria-label={`Stop working on question ${target.number}`}
            title="Just explore"
            className="rounded-md p-1.5 text-slate-600 hover:bg-white/70 hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}
      <button
        type="button"
        onClick={onWiden}
        className="hidden shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-white/70 hover:text-slate-900 @4xl/bench:inline-flex"
      >
        <WidenIcon className="h-4 w-4" aria-hidden="true" /> {wide ? "Even split" : "More room"}
      </button>
    </div>
  );
}

/* ----------------------------------------- the open analysis, across reloads */

function rememberSpec(key: string, spec: AnalysisSpec | null) {
  try {
    if (spec) sessionStorage.setItem(key, JSON.stringify(spec));
  } catch {
    // A convenience only.
  }
}

function recallSpec(key: string, datasetId: string): AnalysisSpec | undefined {
  try {
    const spec = JSON.parse(sessionStorage.getItem(key) ?? "null") as AnalysisSpec | null;
    return spec?.dataset === datasetId ? spec : undefined;
  } catch {
    return undefined;
  }
}
