"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import type { AssignmentContent, AssignmentSettings, RevealPolicy } from "@/lib/assignments/types";
import { DATASETS, datasetSummary } from "@/lib/data/registry";
import { setAssignmentDatasetAction, updateAssignmentSettingsAction } from "@/lib/server/actions/assignments";
import { Alert, Badge, Button, Card, cn, FieldError, Input, Label, Select, Spinner } from "@/components/ui";
import { callAction } from "../call-action";
import { ConfirmDialog } from "../confirm-dialog";
import { describe, LabeledField } from "../field";
import { plural } from "../format";
import { LocalTime } from "../local-time";
import { MarkdownField } from "../markdown-field";
import {
  afterDueSentence,
  attemptsSentence,
  fromLocalInputs,
  mentionsReading,
  readingsSentence,
  readingsSummary,
  revealSentence,
  revealSummary,
  revealWarning,
  toLocalInputs,
} from "./settings";

interface Form {
  title: string;
  description: string;
  hasDue: boolean;
  date: string;
  time: string;
  limited: boolean;
  attempts: string;
  lockAfterDue: boolean;
  revealAnswers: RevealPolicy;
  showReadings: boolean;
}

function toForm(settings: AssignmentSettings): Form {
  return {
    title: settings.title,
    description: settings.description,
    hasDue: settings.dueAt !== null,
    ...toLocalInputs(settings.dueAt),
    limited: settings.maxAttempts !== null,
    attempts: String(settings.maxAttempts ?? 3),
    lockAfterDue: settings.lockAfterDue,
    revealAnswers: settings.revealAnswers,
    showReadings: settings.showReadings,
  };
}

type Issues = Partial<Record<"title" | "due" | "attempts", string>>;

function check(form: Form): { settings: AssignmentSettings; issues: Issues } {
  const issues: Issues = {};
  const attempts = /^\d+$/.test(form.attempts.trim()) ? Number(form.attempts) : NaN;
  const dueAt = form.hasDue ? fromLocalInputs(form.date, form.time) : null;
  if (!form.title.trim()) issues.title = "Enter a title.";
  if (form.hasDue && !dueAt) issues.due = "Choose a date and a time, or select “No due date”.";
  if (form.limited && !(attempts >= 1 && attempts <= 100)) issues.attempts = "Enter a whole number from 1 to 100.";
  return {
    issues,
    settings: {
      title: form.title.trim(),
      description: form.description,
      dueAt,
      maxAttempts: form.limited ? attempts : null,
      lockAfterDue: form.lockAfterDue,
      revealAnswers: form.revealAnswers,
      showReadings: form.showReadings,
    },
  };
}

const REVEAL: { value: RevealPolicy; label: string }[] = [
  { value: "after_due", label: "After the due date" },
  { value: "after_submit", label: "After a student has finished" },
  { value: "never", label: "Never" },
];

/** Title, due date, attempts, answer release and readings. Folded to a one-line summary until opened. */
export function SettingsCard({
  assignmentId,
  settings,
  content,
  datasetId,
  canChangeDataset,
  analysisKeys,
  keyCount,
  onDirtyChange,
}: {
  assignmentId: string;
  settings: AssignmentSettings;
  /** The saved questions: their text may send students to the reading. */
  content: AssignmentContent;
  datasetId: string;
  canChangeDataset: boolean;
  /** Saved answer keys for analysis questions, and in total: they are written for this dataset. */
  analysisKeys: number;
  keyCount: number;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(() => toForm(settings));
  const [saved, setSaved] = useState<Form>(form);
  const [showIssues, setShowIssues] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const { settings: next, issues: found } = check(form);
  const issues = showIssues ? found : {};
  const rules = { ...next, maxAttempts: form.limited ? next.maxAttempts || 1 : null, hasDue: form.hasDue };
  const warning = revealWarning(rules);
  const readingNeeded = !form.showReadings && mentionsReading(form.description, content);

  function set(change: Partial<Form>) {
    setForm({ ...form, ...change });
    setMessage(null);
  }

  function save() {
    setShowIssues(true);
    if (Object.keys(found).length > 0) {
      const id = found.title ? "title" : found.due ? "due-date" : "attempts";
      document.getElementById(`setting-${id}`)?.focus();
      return;
    }
    const sent = { ...form, title: next.title };
    // Saving an untouched due date must not change it, even by the seconds the inputs do not show.
    const sameDue = settings.dueAt && sent.hasDue && sent.date === saved.date && sent.time === saved.time && saved.hasDue;
    startTransition(async () => {
      const result = await callAction(() => updateAssignmentSettingsAction(assignmentId, sameDue ? { ...next, dueAt: settings.dueAt } : next));
      if (!result.ok) return setMessage({ ok: false, text: result.error });
      setForm(sent);
      setSaved(sent);
      setShowIssues(false);
      setMessage({ ok: true, text: "Settings saved." });
    });
  }

  return (
    <Card>
      <h2>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 rounded-xl px-5 py-4 text-left">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2 text-base font-semibold text-slate-900">
              Settings {dirty ? <Badge tone="amber">Unsaved</Badge> : null}
            </span>
            <span className="mt-0.5 block text-sm text-slate-600">
              {settings.dueAt ? (
                <>
                  Due <LocalTime value={settings.dueAt} />
                </>
              ) : (
                "No due date"
              )}
              {" · "}
              {attemptsSentence(settings.maxAttempts)}
              {" · "}
              {settings.dueAt ? (settings.lockAfterDue ? "no late work" : "late work accepted") + " · " : ""}
              {revealSummary({ ...settings, hasDue: settings.dueAt !== null })}
              {" · "}
              {readingsSummary(settings.showReadings)}
              {" · "}
              {datasetSummary(datasetId)?.shortTitle ?? datasetId}
            </span>
          </span>
          <span className="shrink-0 text-sm font-medium text-brand-700">{open ? "Close" : "Edit"}</span>
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-400 transition-transform", open && "rotate-180")} aria-hidden="true" />
        </button>
      </h2>
      {open ? (
        <div className="border-t border-slate-200 px-5 py-5">
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <fieldset disabled={pending} className="space-y-6">
              <legend className="sr-only">Assignment settings</legend>
              <LabeledField id="setting-title" label="Title" error={issues.title}>
                <Input {...describe("setting-title", issues.title)} maxLength={200} value={form.title} onChange={(event) => set({ title: event.target.value })} />
              </LabeledField>
              <MarkdownField
                id="setting-description"
                label="Description"
                optional
                value={form.description}
                onChange={(description) => set({ description })}
                help="Shown to students at the top of the assignment."
              />

              <div className="grid gap-6 lg:grid-cols-2">
                <fieldset>
                  <legend className="text-sm font-medium text-slate-700">Due date</legend>
                  <div className="mt-2 space-y-2">
                    <Choice name="due" checked={!form.hasDue} onChange={() => set({ hasDue: false })} label="No due date" />
                    <Choice name="due" checked={form.hasDue} onChange={() => set({ hasDue: true })} label="Due on" />
                    {form.hasDue ? (
                      <div className="pl-6.5">
                        <div className="flex flex-wrap gap-2">
                          <Input
                            {...describe("setting-due-date", issues.due)}
                            type="date"
                            aria-label="Due date"
                            value={form.date}
                            onChange={(event) => set({ date: event.target.value })}
                            className="!w-40"
                          />
                          <Input
                            type="time"
                            aria-label="Due time"
                            aria-describedby="setting-due-date-error"
                            value={form.time}
                            onChange={(event) => set({ time: event.target.value })}
                            className="!w-32"
                          />
                        </div>
                        <div id="setting-due-date-error">
                          <FieldError>{issues.due}</FieldError>
                        </div>
                        <p id="setting-due-date-help" className="mt-1 text-xs text-slate-500">
                          In your time zone ({timeZoneName()}). Students see it in theirs.
                        </p>
                        {next.dueAt ? <PastNote dueAt={next.dueAt} /> : null}
                      </div>
                    ) : null}
                  </div>
                </fieldset>

                <fieldset>
                  <legend className="text-sm font-medium text-slate-700">Attempts</legend>
                  <div className="mt-2 space-y-2">
                    <Choice name="attempts" checked={!form.limited} onChange={() => set({ limited: false })} label="Unlimited" />
                    <Choice name="attempts" checked={form.limited} onChange={() => set({ limited: true })} label="Limited to" />
                    {form.limited ? (
                      <div className="pl-6.5">
                        <div className="flex items-center gap-2 text-sm text-slate-700">
                          <Input
                            {...describe("setting-attempts", issues.attempts)}
                            aria-label="Number of attempts allowed"
                            inputMode="numeric"
                            value={form.attempts}
                            onChange={(event) => set({ attempts: event.target.value })}
                            className="!w-20"
                          />
                          {form.attempts.trim() === "1" ? "attempt" : "attempts"}
                        </div>
                        <div id="setting-attempts-error">
                          <FieldError>{issues.attempts}</FieldError>
                        </div>
                      </div>
                    ) : null}
                    <p id="setting-attempts-help" className="text-xs leading-relaxed text-slate-500">
                      The best attempt counts. After each one, students see which questions they got right.
                    </p>
                  </div>
                </fieldset>
              </div>

              <fieldset>
                <legend className="text-sm font-medium text-slate-700">After the due date</legend>
                <label className={cn("mt-2 flex items-start gap-2.5 text-sm", form.hasDue ? "text-slate-800" : "text-slate-400")}>
                  <input
                    type="checkbox"
                    disabled={!form.hasDue}
                    checked={form.lockAfterDue}
                    onChange={(event) => set({ lockAfterDue: event.target.checked })}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
                  />
                  Lock the assignment after the due date
                </label>
                <p className="mt-1 max-w-3xl pl-6.5 text-xs leading-relaxed text-slate-500">
                  {afterDueSentence(rules)}
                  {form.hasDue ? " Work a student has started but not submitted is not handed in automatically." : ""}
                </p>
              </fieldset>

              <fieldset>
                <legend className="text-sm font-medium text-slate-700">When students see the correct answers and explanations</legend>
                <div className="mt-2 space-y-2">
                  {REVEAL.map(({ value, label }) => (
                    <div key={value}>
                      <Choice name="reveal" checked={form.revealAnswers === value} onChange={() => set({ revealAnswers: value })} label={label} />
                      <p className="max-w-3xl pl-6.5 text-xs leading-relaxed text-slate-500">{revealSentence({ ...rules, revealAnswers: value })}</p>
                    </div>
                  ))}
                </div>
                {warning ? <p className="mt-2 max-w-3xl rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">{warning}</p> : null}
              </fieldset>

              <fieldset>
                <legend className="text-sm font-medium text-slate-700">Plain-English readings</legend>
                <label className="mt-2 flex items-start gap-2.5 text-sm text-slate-800">
                  <input
                    type="checkbox"
                    aria-describedby="setting-readings-help"
                    checked={form.showReadings}
                    onChange={(event) => set({ showReadings: event.target.checked })}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
                  />
                  Show students the “What this shows” reading of each result
                </label>
                <p id="setting-readings-help" className="mt-1 max-w-3xl pl-6.5 text-xs leading-relaxed text-slate-500">
                  {readingsSentence(form.showReadings)}
                </p>
                {readingNeeded ? (
                  <p className="mt-2 max-w-3xl rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900">
                    This assignment’s text sends students to “What this shows”. With the reading hidden they cannot follow it: show the reading, or reword those instructions.
                  </p>
                ) : null}
              </fieldset>

              <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4">
                <Button type="submit" disabled={!dirty || pending}>
                  {pending ? <Spinner label="Saving" /> : null}
                  Save settings
                </Button>
                {dirty ? (
                  <Button
                    variant="ghost"
                    onClick={() => {
                      set(saved);
                      setShowIssues(false);
                    }}
                  >
                    Undo changes
                  </Button>
                ) : null}
                <p role="status" className={cn("text-sm font-medium", message?.ok ? "text-emerald-800" : "text-red-700")}>
                  {message?.text}
                </p>
              </div>
            </fieldset>
          </form>

          <DatasetSetting assignmentId={assignmentId} datasetId={datasetId} canChange={canChangeDataset} analysisKeys={analysisKeys} keyCount={keyCount} />
        </div>
      ) : null}
    </Card>
  );
}

function Choice({ name, checked, onChange, label }: { name: string; checked: boolean; onChange: () => void; label: string }) {
  return (
    <label className="flex items-center gap-2.5 text-sm text-slate-800">
      <input type="radio" name={`setting-${name}`} checked={checked} onChange={onChange} className="h-4 w-4 shrink-0 accent-brand-600" />
      {label}
    </label>
  );
}

function timeZoneName(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone.replaceAll("_", " ");
}

function PastNote({ dueAt }: { dueAt: string }) {
  const [openedAt] = useState(() => Date.now());
  if (new Date(dueAt).getTime() > openedAt) return null;
  return <p className="mt-1 text-xs font-medium text-amber-800">This date has already passed.</p>;
}

function DatasetSetting({
  assignmentId,
  datasetId,
  canChange,
  analysisKeys,
  keyCount,
}: {
  assignmentId: string;
  datasetId: string;
  canChange: boolean;
  analysisKeys: number;
  keyCount: number;
}) {
  const [choice, setChoice] = useState(datasetId);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const [pending, startTransition] = useTransition();
  const current = datasetSummary(datasetId);
  const options: { id: string; title: string; devOnly?: boolean }[] = DATASETS.filter((dataset) => !dataset.devOnly || dataset.id === datasetId);
  const nameOf = (id: string) => datasetSummary(id)?.shortTitle ?? id;

  function change() {
    startTransition(async () => {
      const result = await callAction(() => setAssignmentDatasetAction(assignmentId, choice));
      if (!result.ok) return setError(result.error);
      setConfirming(false);
      setChanged(true);
    });
  }

  let control: ReactNode;
  if (canChange) {
    control = (
      <div className="mt-1 flex flex-wrap gap-2">
        <Select id="setting-dataset" value={choice} onChange={(event) => setChoice(event.target.value)} className="min-w-0 max-w-xl flex-1 basis-60">
          {options.map((dataset) => (
            <option key={dataset.id} value={dataset.id}>
              {dataset.title}
            </option>
          ))}
        </Select>
        <Button
          variant="secondary"
          disabled={choice === datasetId || pending}
          onClick={() => {
            setError(null);
            setConfirming(true);
          }}
        >
          Change dataset
        </Button>
      </div>
    );
  } else {
    control = <p className="mt-1 text-sm text-slate-900">{current?.title ?? datasetId}</p>;
  }

  return (
    <div className="mt-6 border-t border-slate-200 pt-5">
      {canChange ? <Label htmlFor="setting-dataset">Dataset</Label> : <p className="text-sm font-medium text-slate-700">Dataset</p>}
      {control}
      <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-500">
        {current?.description}{" "}
        {canChange
          ? "You can change the dataset until you publish or a student starts."
          : "The dataset cannot be changed, because the assignment is published or a student has started it. The answer keys are written for it."}
      </p>
      {changed ? (
        <Alert tone="warning" title="Check every answer key" className="mt-3">
          The assignment now uses {nameOf(datasetId)}. The questions and keys below were written for the previous dataset and were not changed.
        </Alert>
      ) : null}
      <ConfirmDialog
        open={confirming}
        title={`Use ${nameOf(choice)} instead?`}
        confirmLabel="Change dataset"
        pending={pending}
        error={error}
        onConfirm={change}
        onClose={() => setConfirming(false)}
      >
        <p>Students will work with {nameOf(choice)} instead of {nameOf(datasetId)}.</p>
        {keyCount > 0 ? (
          <p>
            This assignment has {plural(keyCount, "answer key")}
            {analysisKeys > 0 ? `, ${analysisKeys} of them for analysis questions,` : ""} written for {nameOf(datasetId)}. They stay as they are, so check each one afterwards: a key for the
            old dataset can mark correct answers wrong.
          </p>
        ) : null}
      </ConfirmDialog>
    </div>
  );
}
