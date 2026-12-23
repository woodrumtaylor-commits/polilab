"use client";

import { useState } from "react";
import { Alert } from "@/components/ui";
import { DatasetFailed } from "@/components/workspace/dataset-states";
import { useDataset } from "@/components/workspace/use-dataset";
import type { AssignmentForEditing } from "@/lib/server/assignments";
import { useUnsavedGuard } from "../use-unsaved-guard";
import { QuestionsEditor } from "./questions-editor";
import { SettingsCard } from "./settings-card";
import { StatusCard } from "./status-card";

/** The assignment editor: status, settings (saved on their own) and questions with their keys (saved together). */
export function AssignmentEditor({ assignment }: { assignment: AssignmentForEditing }) {
  const { id, course, settings, content, keys, datasetId, submissionCount, canChangeDataset } = assignment;
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [questionsDirty, setQuestionsDirty] = useState(false);
  const guard = useUnsavedGuard(settingsDirty || questionsDirty, unsavedWhat(settingsDirty, questionsDirty));
  const data = useDataset(datasetId);
  const published = assignment.status === "published";
  const savedKeys = Object.values(keys);

  return (
    <div className="space-y-4">
      <StatusCard
        assignmentId={id}
        courseId={course.id}
        title={settings.title}
        published={published}
        settings={settings}
        questionCount={content.sections.reduce((sum, section) => sum + section.questions.length, 0)}
        maxScore={assignment.maxScore}
        submissionCount={submissionCount}
        unsaved={settingsDirty || questionsDirty}
        onLeave={guard.release}
      />
      <SettingsCard
        assignmentId={id}
        settings={settings}
        content={content}
        datasetId={datasetId}
        canChangeDataset={canChangeDataset}
        analysisKeys={savedKeys.filter((key) => key.type === "analysis").length}
        keyCount={savedKeys.length}
        onDirtyChange={setSettingsDirty}
      />
      {assignment.templateId ? (
        <Alert>This is your own copy of a lab from the library. Your changes here do not affect the library or your other courses.</Alert>
      ) : null}
      {data.status === "error" ? <DatasetFailed datasetId={datasetId} message={data.message} retry={data.retry} /> : null}
      <div className="pt-4">
        <QuestionsEditor
          assignmentId={id}
          content={content}
          keys={keys}
          published={published}
          submissionCount={submissionCount}
          datasetId={datasetId}
          dataset={data.status === "ready" ? data.dataset : null}
          onDirtyChange={setQuestionsDirty}
        />
      </div>
      {guard.dialog}
    </div>
  );
}

function unsavedWhat(settings: boolean, questions: boolean): string {
  if (settings && questions) return "You changed the settings and the questions but did not save them.";
  return settings ? "You changed the settings but did not save them." : "You changed the questions but did not save them.";
}
