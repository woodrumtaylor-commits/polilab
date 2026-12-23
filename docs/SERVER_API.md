# Server API

Accounts, courses, assignments, grading and the gradebook. For the people building the instructor and student screens.

- **Pages** (server components) call the *query functions* in `src/lib/server/*.ts`.
- **Client components** call the *server actions* in `src/lib/server/actions/*.ts`.
- Types for props come from the same files; use `import type` in client components. Everything in `src/lib/server`
  except `result.ts` and `actions/` is server-only.

## Rules for every page

```tsx
import { requireInstructor } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { getCourseOverview } from "@/lib/server/courses";
import { orNotFound } from "@/lib/server/run";

export default async function Page({ params }: { params: Promise<{ courseId: string }> }) {
  const user = await requireInstructor();           // 1. guard: in EVERY page, not only the layout
  const { courseId } = await params;
  const db = await getDb();
  const { course, assignments } = await orNotFound(getCourseOverview(db, user, courseId)); // 2. query as this user
  // ...
}
```

1. Call `requireInstructor()` or `requireStudent()` first. Layouts do not run again on client navigation, so the
   layout's own check does not protect the pages under it. Signed-out visitors go to `/login?next=<this page>`;
   the wrong role goes to its own home; someone with a temporary password goes to `/account`.
2. Pass that `user` as the acting user. Queries check ownership or enrolment themselves and throw `AppError`.
   A record that belongs to someone else reads as `not_found`; `orNotFound` turns that into the 404 page.
3. **Never pass an instructor query's result to a student page.** Anything with `keys` in it
   (`getAssignmentForEditing`, `getSubmission`) is for the course's instructor.
4. Do not add your own database queries in pages. If something is missing, add it to `src/lib/server` with a check
   from `access.ts` and a test in `authorization.test.ts`.

Percentages are 0-100 and unrounded; `null` means "nothing to average". Dates are `Date` in instructor and list
results, and ISO strings in `StudentAssignmentView` and `AssignmentSettings`.

## Rules for every action

Actions return `ActionResult<T>` = `{ ok: true } & T` or `{ ok: false, error }` (`src/lib/server/result.ts`). `error`
is a full sentence to show as is. They never throw for expected problems, check the session and role themselves,
validate all input with zod, and refresh the pages of the signed-in user's area.

```tsx
const [pending, startTransition] = useTransition();
startTransition(async () => {
  const result = await setAssignmentPublishedAction(id, true);
  if (!result.ok) setError(result.error);
});
```

## Datasets

Every assignment has its own `datasetId`, and it is returned with every assignment. **Load the workspace from the
assignment's `datasetId`, not the course's**: the answer keys are only valid for that dataset. It comes from the lab
template, or from the course for a blank assignment, and can be changed only while the assignment is a draft that no
student has started. Ids are checked against `DATASETS` in `src/lib/data/registry.ts` (test-only datasets are refused
in production). New courses default to `DEFAULT_DATASET_ID`; do not hard-code ids.

## Signed-in user (`@/lib/auth`)

| Function | Result |
| --- | --- |
| `getCurrentUser()` | `CurrentUser` (`id, name, email, role, mustChangePassword`) or null. One lookup per request. |
| `requireInstructor()` / `requireStudent()` / `requireUser()` | `CurrentUser`, or redirects |
| `homeFor(role)` | `/instructor` or `/student` |

`UserShell` (`src/components/account/user-shell.tsx`) is the page frame; the two layouts already apply it.

## Instructor queries

All take `(db, user, ...)`.

`courses.ts`

| Function | Result |
| --- | --- |
| `listInstructorCourses()` | `CourseSummary[]`, newest first, archived included: `id, title, term, datasetId, joinCode, archived, createdAt, studentCount, assignmentCount, publishedCount` |
| `getCourseOverview(courseId)` | `{ course: CourseSummary, assignments: AssignmentSummary[] }` |
| `getRoster(courseId)` | `{ course, publishedCount, students: RosterStudent[] }`; a student has `id, name, email, enrolledAt, submittedCount, averagePercent` |

`assignments.ts`

| Function | Result |
| --- | --- |
| `listAssignments(courseId)` | `AssignmentSummary[]` in course order: `id, title, templateId, datasetId, status, dueAt, position, questionCount, maxScore, studentCount, submittedCount, averagePercent, awaitingGrading` (number of students with written answers to grade) |
| `getAssignmentForEditing(assignmentId)` | `AssignmentForEditing`: `id, course, templateId, datasetId, canChangeDataset, status, settings, content, keys, maxScore, submissionCount` |

`grading.ts`

| Function | Result |
| --- | --- |
| `listSubmissions(assignmentId)` | `{ assignment, course, students }`: one row per enrolled student with `attemptsUsed, best, latest` (`AttemptSummary` or null) and `needsGrading` (submission ids) |
| `getSubmission(submissionId)` | `SubmissionForGrading`: `answers, result, late, student, assignment` (with `datasetId, content, keys`), `course, attempts` (each with `isBest`), `nextToGrade` (submission id or null). Unsubmitted drafts are `not_found`. |
| `getItemAnalysis(assignmentId)` | `{ submittedCount, questions: ItemAnalysis[] }` over each student's best attempt: `answered, unanswered, pending, percentCorrect, meanScore`, plus `options` (choice) or `commonWrong` (numeric) |
| `getGradebook(courseId)` | `Gradebook`: published `assignments` with averages, `students` with `cells` keyed by assignment id (absent = nothing submitted), `totalPoints, averagePercent, percentToDate`, and `totalPossible` |
| `getGradebookCsv(courseId)` | CSV text. In the download route, put `"\uFEFF"` in front so Excel reads accents correctly, and send `Content-Type: text/csv; charset=utf-8`. |

`averagePercent` covers submitted work only. `percentToDate` counts missing past-due work as zero. Say which one a
column shows.

The lab library is `listLabTemplates()` / `getLabTemplate(id)` in `@/lib/labs` (instructor pages only: it has keys).

## Instructor actions

| `actions/courses.ts` | Returns |
| --- | --- |
| `createCourseAction({ title, term?, datasetId? })` | `courseId, joinCode` |
| `updateCourseAction(courseId, { title, term? })` | |
| `setCourseArchivedAction(courseId, archived)` | |
| `regenerateJoinCodeAction(courseId)` | `joinCode` |
| `removeStudentAction(courseId, studentId)` | Work is kept and returns if they rejoin. |
| `setTemporaryPasswordAction(courseId, studentId)` | `temporaryPassword`. Shown once: keep it on screen until dismissed. |

| `actions/assignments.ts` | Returns |
| --- | --- |
| `createAssignmentFromTemplateAction(courseId, templateId)` | `assignmentId` |
| `createBlankAssignmentAction(courseId, title?)` | `assignmentId` |
| `updateAssignmentSettingsAction(assignmentId, settings)` | Send all of `AssignmentSettings`. `dueAt` needs a time zone: `date.toISOString()`. |
| `setAssignmentDatasetAction(assignmentId, datasetId)` | Only when `canChangeDataset`. Keys are kept, so tell the instructor to check them. |
| `updateAssignmentContentAction(assignmentId, content, keys)` | `regraded`: submitted attempts whose result changed |
| `setAssignmentPublishedAction(assignmentId, published)` | |
| `deleteAssignmentAction(assignmentId, { deleteWork? })` | Fails when work was submitted unless `deleteWork: true`. Confirm first. |
| `reorderAssignmentsAction(courseId, orderedIds)` | Every assignment id once |

Saving questions grades all submitted attempts again with the new keys. The instructor's own scores and comments stay.
Keep question ids when editing a question: answers and scores are stored under them.

| `actions/grading.ts` | Returns |
| --- | --- |
| `gradeQuestionAction(submissionId, { questionId, manualScore, comment? })` | `result: GradeResult`. `manualScore` is 0 to the question's points; `null` undoes it. Works on any question. |

## Student queries

| Function | Result |
| --- | --- |
| `listStudentCourses()` (`enrollment.ts`) | `StudentCourse[]`: `id, title, term, datasetId, instructorName, archived` |
| `listStudentToDo()` (`student.ts`) | Unsubmitted work that can still be submitted, soonest due first, each with `courseTitle` |
| `listStudentAssignments(courseId)` (`student.ts`) | `{ course, assignments: StudentAssignmentSummary[] }`: `id, datasetId, title, status, hasDraft, dueAt, overdue, late, attemptsUsed, maxAttempts, bestScore, bestPercent, maxScore, pendingManual, blocked` |
| `openAssignment(assignmentId)` (`student.ts`) | `StudentAssignmentView` |

`blocked` is null when the student can submit, otherwise a sentence saying why not.

`StudentAssignmentView` is safe to pass to a client component: `datasetId, content` (no keys), `currentAttempt, draft`
(saved answers or null), `attempts` (submitted ones, oldest first), `bestAttempt, blocked` and the settings,
`showReadings` among them. Each
attempt has `score, maxScore, pendingManual, late, answers, questions[id]` (`score, correct, feedback, comment`) and
`revealed[id]`, the correct answers, which is null while they may not be shown.

## Student actions (`actions/student.ts`)

| Action | Returns |
| --- | --- |
| `joinCourseAction(joinCode)` | `courseId` |
| `saveDraftAction(assignmentId, attempt, answers)` | `savedAt`. Send all answers each time. Does not refresh the page. |
| `submitAttemptAction(assignmentId, attempt, answers)` | `view`: the refreshed `StudentAssignmentView`; the new attempt is the last in `view.attempts` |

Always send `attempt = view.currentAttempt`. It makes a double click or a late autosave harmless: the second request is
refused instead of starting another attempt. Cancel pending autosaves before submitting, and debounce them (1-2 s).

## Saved analyses (`actions/saved.ts`, any signed-in user)

`saveAnalysisAction(title, spec)` returns `saved`; `listSavedAnalysesAction()` returns `saved[]`;
`deleteSavedAnalysisAction(id)`. For a visitor who is not signed in they return `ok: false`. On the server:
`listSavedAnalyses(db, user)` in `saved.ts`.

## Account forms (`actions/account.ts`)

`loginAction`, `demoLoginAction`, `signUpInstructorAction`, `signUpStudentAction`, `joinCourseFormAction`,
`changeNameAction`, `changePasswordAction` have the `useActionState` shape `(state, formData)`; `logoutAction()` goes
straight into `<form action>`. The forms are in `src/components/account`.

## Grading and attempt rules (`src/lib/assignments/grade.ts`)

- The best attempt counts: highest score, ties to the latest.
- Blank answers, written ones included, score 0. Other written answers wait for the instructor (`pendingManual`).
- `needsGrading` / `awaitingGrading` leave out older attempts that could not beat the best one even with full marks.
- A swapped correlation (x and y) gets full credit, because the result is the same.
- When answers are shown (never before the student has submitted at least once):

| `revealAnswers` | Shown |
| --- | --- |
| `never` | Never |
| `after_due` | After the due date. Without a due date: once all attempts are used (never, if attempts are unlimited). |
| `after_submit` | Once all attempts are used, or after the due date. With unlimited attempts: right after submitting, and the student may try again until the due date. |

- After the due date, a student who has been shown the answers cannot submit again. A student who has not submitted yet
  still can (flagged late) unless `lockAfterDue` is on. Mention this next to the settings.
- Drafts are not submitted automatically at the due date.

## The reading setting (`showReadings`)

`AssignmentSettings.showReadings` says whether students see the plain-English reading of a result inside the
assignment. A new assignment starts with `false`. A lab template may carry `showReadings: true`, and an assignment
made from it starts with the reading shown (lab 3, which reads a margin of error off it).

- Pass `view.showReadings` to the workspace (`<Workspace showReading>`) and to `<AnalysisView showReading>` on the
  student's results page. The instructor's own pages always show the reading, and the instructor's preview follows the
  setting.
- With `false`, the workspace leaves out the whole "What this shows" block (headline, paragraphs and "Keep in mind")
  and puts a short note in its place. The chart, the table, "Technical details" and the R code are unchanged.
- It is a display rule, not a secret: the reading is computed in the browser from public data, and `/explore` shows
  it to anyone.

## Environment

| Variable | Effect |
| --- | --- |
| `DEMO_MODE=1` | One-click demo sign-in on `/login`. Never with real students. |
| `INSTRUCTOR_SIGNUP_CODE` | When set, `/signup` asks for this code. Recommended in production: instructors can read the lab answer keys. |

`npm run db:seed` creates the demo course and prints the sign-in details (password `polilab-demo` for every demo account).
