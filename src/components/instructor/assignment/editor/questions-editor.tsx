"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from "lucide-react";
import type { AnswerKeys, AssignmentContent, QuestionType } from "@/lib/assignments/types";
import type { Dataset } from "@/lib/data/dataset";
import { updateAssignmentContentAction } from "@/lib/server/actions/assignments";
import { Alert, Button, cn, Input, Spinner } from "@/components/ui";
import { callAction } from "../call-action";
import { ConfirmDialog } from "../confirm-dialog";
import { describe, LabeledField } from "../field";
import { formatNumber, plural, promptPreview } from "../format";
import { MarkdownField } from "../markdown-field";
import {
  draftQuestions,
  findIssues,
  gradingChanges,
  moveItem,
  moveToSection,
  newLocalId,
  newQuestion,
  newSection,
  parseNumber,
  questionInMessage,
  toDraft,
  toPayload,
  updateQuestion,
  type Draft,
  type DraftSection,
  type GradingChange,
  type KnownAnalysis,
  type Payload,
} from "./draft";
import { IconButton } from "./icon-button";
import { QuestionCard } from "./question-card";
import { QUESTION_TYPES } from "./question-types";

type Deleting = { kind: "question"; id: string; number: number } | { kind: "section"; id: string };
type Message = { tone: "success" | "error"; text: string; questionId?: string } | null;

/** Sections, questions and answer keys, saved together with one button. */
export function QuestionsEditor({
  assignmentId,
  content,
  keys,
  published,
  submissionCount,
  datasetId,
  dataset,
  onDirtyChange,
}: {
  assignmentId: string;
  content: AssignmentContent;
  keys: AnswerKeys;
  published: boolean;
  submissionCount: number;
  datasetId: string;
  dataset: Dataset | null;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft({ content, keys }));
  /** What is stored on the server, for the unsaved marker and for saying what a save changes. */
  const [saved, setSaved] = useState<{ draft: Draft; payload: Payload }>(() => ({ draft, payload: { content, keys } }));
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [remembered, setRemembered] = useState<Record<string, KnownAnalysis>>({});
  const [checked, setChecked] = useState(false);
  const [message, setMessage] = useState<Message>(null);
  const [deleting, setDeleting] = useState<Deleting | null>(null);
  const [confirming, setConfirming] = useState<GradingChange[] | null>(null);
  const [pending, startTransition] = useTransition();

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(saved.draft), [draft, saved]);
  const issues = useMemo(() => (checked ? findIssues(draft) : {}), [checked, draft]);
  const issueCount = Object.keys(issues).length;
  const questions = draftQuestions(draft);
  const total = questions.reduce((sum, question) => sum + (parseNumber(question.points) ?? 0), 0);

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  function edit(next: Draft) {
    setDraft(next);
    setMessage(null);
  }

  /** Applies a change, then moves the keyboard focus to where the instructor continues. */
  function editAndFocus(next: Draft, elementId: string, opened?: string) {
    flushSync(() => {
      edit(next);
      if (opened) setOpen((ids) => new Set(ids).add(opened));
    });
    focusOn(elementId);
  }

  function requestSave() {
    if (pending || !dirty) return;
    const found = findIssues(draft);
    const bad = questions.filter((question) => found[question.id]);
    if (bad.length > 0) {
      flushSync(() => {
        setChecked(true);
        setMessage(null);
        setOpen((ids) => new Set([...ids, ...bad.map((question) => question.id)]));
      });
      const field = Object.keys(found[bad[0].id])[0];
      focusOn(`${field}-${bad[0].id}`, `card-${bad[0].id}`);
      return;
    }
    const changes = submissionCount > 0 ? gradingChanges(saved.payload, toPayload(draft)) : [];
    if (changes.length > 0) setConfirming(changes);
    else save();
  }

  function save() {
    const sent = draft;
    const payload = toPayload(sent);
    startTransition(async () => {
      const result = await callAction(() => updateAssignmentContentAction(assignmentId, payload.content, payload.keys));
      setConfirming(null);
      if (!result.ok) {
        const questionId = questionInMessage(result.error, payload) ?? undefined;
        if (questionId) setOpen((ids) => new Set(ids).add(questionId));
        setMessage({ tone: "error", text: result.error, questionId });
        return;
      }
      setSaved({ draft: sent, payload });
      setChecked(false);
      setMessage({ tone: "success", text: savedText(result.regraded, submissionCount) });
    });
  }

  const saveRef = useRef(requestSave);
  useEffect(() => {
    saveRef.current = requestSave;
  });
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        // Not from inside a dialog: the instructor is in the middle of something else.
        if (!document.querySelector("dialog[open]")) saveRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function changeSection(id: string, change: Partial<DraftSection>) {
    edit(draft.map((section) => (section.id === id ? { ...section, ...change } : section)));
  }

  function addQuestion(sectionId: string, type: QuestionType) {
    const question = newQuestion(type);
    const next = draft.map((section) => (section.id === sectionId ? { ...section, questions: [...section.questions, question] } : section));
    editAndFocus(next, `prompt-${question.id}`, question.id);
  }

  function duplicate(section: DraftSection, index: number) {
    const original = section.questions[index];
    const copy = { ...original, id: newLocalId("q") };
    const list = [...section.questions];
    list.splice(index + 1, 0, copy);
    if (remembered[original.id]) setRemembered({ ...remembered, [copy.id]: remembered[original.id] });
    editAndFocus(draft.map((item) => (item.id === section.id ? { ...item, questions: list } : item)), `prompt-${copy.id}`, copy.id);
  }

  function confirmDelete() {
    if (!deleting) return;
    edit(
      deleting.kind === "section"
        ? draft.filter((section) => section.id !== deleting.id)
        : draft.map((section) => ({ ...section, questions: section.questions.filter((question) => question.id !== deleting.id) })),
    );
    setDeleting(null);
  }

  const sectionLabel = (section: DraftSection) => section.title.trim() || `Section ${draft.indexOf(section) + 1}`;
  const firstNumber = (index: number) => draft.slice(0, index).reduce((sum, section) => sum + section.questions.length, 0) + 1;

  return (
    <section aria-labelledby="questions-heading">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="questions-heading" className="text-lg font-semibold tracking-tight text-slate-900">
          Questions and answer keys
        </h2>
        <p className="text-sm text-slate-600">
          {plural(questions.length, "question")}, {plural(total, "point")}
        </p>
      </div>

      {/* While a save is running the questions cannot be edited, so nothing typed can be missed by it. */}
      <fieldset disabled={pending} className="min-w-0 space-y-6">
        <legend className="sr-only">Questions and answer keys</legend>
        {draft.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-8 text-center text-sm text-slate-600">
            Questions are grouped into sections. Add a section to begin.
          </p>
        ) : null}
        {draft.map((section, sectionIndex) => (
          <section key={section.id} aria-label={sectionLabel(section)} className="rounded-xl border border-slate-200 bg-slate-100/60 p-3 sm:p-4">
            <div className="mb-3 space-y-3">
              <div className="flex items-end gap-2">
                <LabeledField id={`title-${section.id}`} label={`Section ${sectionIndex + 1} title`} className="flex-1">
                  <Input
                    {...describe(`title-${section.id}`)}
                    maxLength={300}
                    placeholder="Getting oriented"
                    value={section.title}
                    onChange={(event) => changeSection(section.id, { title: event.target.value })}
                    className="font-semibold"
                  />
                </LabeledField>
                <div className="flex shrink-0 pb-1">
                  <IconButton
                    id={`up-${section.id}`}
                    icon={ArrowUp}
                    label={`Move section ${sectionIndex + 1} up`}
                    disabled={sectionIndex === 0}
                    onClick={() => editAndFocus(moveItem(draft, sectionIndex, -1), `up-${section.id}`)}
                  />
                  <IconButton
                    id={`down-${section.id}`}
                    icon={ArrowDown}
                    label={`Move section ${sectionIndex + 1} down`}
                    disabled={sectionIndex === draft.length - 1}
                    onClick={() => editAndFocus(moveItem(draft, sectionIndex, 1), `down-${section.id}`)}
                  />
                  <IconButton
                    icon={Trash2}
                    label={`Delete section ${sectionIndex + 1}`}
                    onClick={() => setDeleting({ kind: "section", id: section.id })}
                    className="hover:bg-red-50 hover:text-red-700"
                  />
                </div>
              </div>
              <MarkdownField
                id={`body-${section.id}`}
                label="Introduction"
                optional
                rows={1}
                value={section.body}
                onChange={(body) => changeSection(section.id, { body })}
                placeholder="Background or instructions, shown above the questions."
              />
            </div>

            <ol className="space-y-3">
              {section.questions.map((question, i) => (
                <QuestionCard
                  key={question.id}
                  question={question}
                  number={firstNumber(sectionIndex) + i}
                  open={open.has(question.id)}
                  first={i === 0}
                  last={i === section.questions.length - 1}
                  sections={draft.filter((other) => other !== section).map((other) => ({ id: other.id, label: sectionLabel(other) }))}
                  datasetId={datasetId}
                  dataset={dataset}
                  remembered={remembered[question.id]}
                  issues={issues[question.id]}
                  serverError={message?.questionId === question.id ? message.text : undefined}
                  onToggle={() =>
                    setOpen((ids) => {
                      const next = new Set(ids);
                      if (!next.delete(question.id)) next.add(question.id);
                      return next;
                    })
                  }
                  onChange={(change) => edit(updateQuestion(draft, question.id, change))}
                  onKeyBuilt={(requirement, known) => {
                    edit(updateQuestion(draft, question.id, { requirement }));
                    setRemembered({ ...remembered, [question.id]: known });
                  }}
                  onMove={(step) => {
                    const next = draft.map((item) => (item.id === section.id ? { ...item, questions: moveItem(item.questions, i, step) } : item));
                    editAndFocus(next, `${step < 0 ? "up" : "down"}-${question.id}`);
                  }}
                  onMoveToSection={(sectionId) => editAndFocus(moveToSection(draft, question.id, sectionId), `section-${question.id}`)}
                  onDuplicate={() => duplicate(section, i)}
                  onDelete={() => setDeleting({ kind: "question", id: question.id, number: firstNumber(sectionIndex) + i })}
                />
              ))}
            </ol>

            <AddQuestion prominent={section.questions.length === 0} onAdd={(type) => addQuestion(section.id, type)} />
          </section>
        ))}
        <Button
          variant="secondary"
          onClick={() => {
            const section = newSection();
            editAndFocus([...draft, section], `title-${section.id}`);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add section
        </Button>
      </fieldset>

      <div className="sticky bottom-0 z-30 -mx-4 mt-6 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_12px_-6px_rgb(15_23_42/0.15)] backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div role="status" className="min-w-0 flex-1 basis-64 text-sm">
            {message && !message.questionId ? (
              <p className={cn("font-medium", message.tone === "error" ? "text-red-700" : "text-emerald-800")}>{message.text}</p>
            ) : message ? (
              <p className="font-medium text-red-700">The server did not accept one of the questions. See the message in it.</p>
            ) : issueCount > 0 ? (
              <p className="font-medium text-red-700">{issueCount === 1 ? "One question needs" : `${issueCount} questions need`} fixing before you can save.</p>
            ) : dirty ? (
              <p className="font-medium text-slate-900">You have unsaved changes to the questions.</p>
            ) : (
              <p className="flex items-center gap-1.5 text-slate-600">
                <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" /> All questions are saved.
              </p>
            )}
            {dirty && (submissionCount > 0 || published) ? (
              <p className="mt-0.5 text-xs text-slate-600">
                {submissionCount > 0
                  ? `Saving regrades the ${plural(submissionCount, "attempt")} students have already submitted. Scores and comments you gave by hand are kept.`
                  : "Students can see this assignment, so they get your changes as soon as you save."}
              </p>
            ) : null}
          </div>
          <Button onClick={requestSave} disabled={!dirty || pending}>
            {pending ? <Spinner label="Saving" /> : null}
            {pending ? "Saving…" : "Save questions"}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirming !== null}
        title="Save and regrade?"
        confirmLabel="Save and regrade"
        cancelLabel="Keep editing"
        pending={pending}
        onConfirm={save}
        onClose={() => setConfirming(null)}
      >
        <p>
          Students have already submitted {plural(submissionCount, "attempt")}. Saving grades {submissionCount === 1 ? "it" : "all of them"} again with these changes, and
          students see their new scores right away:
        </p>
        <ul className="space-y-2">
          {confirming?.map((change, i) => (
            <li key={i} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <span className="font-semibold text-slate-900">{change.label}.</span> {change.effect}
            </li>
          ))}
        </ul>
        <p>Scores and comments you gave by hand are kept on the questions that remain.</p>
      </ConfirmDialog>

      <DeleteDialog
        deleting={deleting}
        draft={draft}
        savedIds={new Set(draftQuestions(saved.draft).map((question) => question.id))}
        submissionCount={submissionCount}
        onConfirm={confirmDelete}
        onClose={() => setDeleting(null)}
      />
    </section>
  );
}

/** Focuses an element once it is on the page; falls back to scrolling to `fallbackId`. */
function focusOn(id: string, fallbackId?: string) {
  let element = document.getElementById(id);
  // A move button is off at the end of the list: continue on its opposite.
  if (element instanceof HTMLButtonElement && element.disabled) {
    element = document.getElementById(id.replace(/^(up|down)-/, (_, step) => (step === "up" ? "down-" : "up-")));
  }
  if (element && !(element instanceof HTMLButtonElement && element.disabled)) {
    element.focus({ preventScroll: true });
    element.scrollIntoView({ block: "center" });
  } else {
    document.getElementById(fallbackId ?? id)?.scrollIntoView({ block: "start" });
  }
}

function savedText(regraded: number, submissionCount: number): string {
  if (regraded > 0) return `Saved. The regrade changed the result of ${plural(regraded, "submitted attempt")}.`;
  return submissionCount > 0 ? "Saved. No submitted attempt changed its result." : "Saved.";
}

function AddQuestion({ prominent, onAdd }: { prominent: boolean; onAdd: (type: QuestionType) => void }) {
  if (prominent) {
    return (
      <div>
        <p className="mb-2 text-sm font-medium text-slate-700">Add the first question to this section</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {QUESTION_TYPES.map(({ type, label, icon: Icon, hint }) => (
            <button
              key={type}
              type="button"
              onClick={() => onAdd(type)}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm transition-colors hover:border-brand-400 hover:bg-brand-50"
            >
              <span className="mt-0.5 rounded-md bg-brand-100 p-1.5 text-brand-700">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>
                <span className="block text-sm font-semibold text-slate-900">{label}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{hint}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <span className="text-sm text-slate-600">Add a question:</span>
      {QUESTION_TYPES.map(({ type, label, icon: Icon, hint }) => (
        <Button key={type} variant="secondary" size="sm" title={hint} onClick={() => onAdd(type)}>
          <Icon className="h-4 w-4 text-brand-700" aria-hidden="true" /> {label}
        </Button>
      ))}
    </div>
  );
}

function DeleteDialog({
  deleting,
  draft,
  savedIds,
  submissionCount,
  onConfirm,
  onClose,
}: {
  deleting: Deleting | null;
  draft: Draft;
  savedIds: Set<string>;
  submissionCount: number;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const affected =
    deleting?.kind === "section"
      ? (draft.find((section) => section.id === deleting.id)?.questions ?? [])
      : draftQuestions(draft).filter((question) => question.id === deleting?.id);
  const answered = submissionCount > 0 && affected.some((question) => savedIds.has(question.id));
  const title = deleting?.kind === "section" ? "Delete this section?" : `Delete question ${deleting?.number ?? ""}?`;
  return (
    <ConfirmDialog open={deleting !== null} title={title} confirmLabel="Delete" danger onConfirm={onConfirm} onClose={onClose}>
      {deleting?.kind === "section" ? (
        <p>
          {affected.length === 0
            ? "The section has no questions."
            : `This also deletes the ${affected.length === 1 ? "question" : `${formatNumber(affected.length)} questions`} in it. To keep a question, move it to another section first.`}
        </p>
      ) : (
        <p>{affected[0] && promptPreview(affected[0].prompt) ? `“${promptPreview(affected[0].prompt).slice(0, 200)}”` : "This question has no text yet."}</p>
      )}
      {answered ? (
        <Alert tone="warning">
          Students have already answered. Once you save, these points no longer count and any scores or comments you gave here are lost.
        </Alert>
      ) : null}
      <p>Nothing changes for students until you save.</p>
    </ConfirmDialog>
  );
}
