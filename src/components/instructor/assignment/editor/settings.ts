import type { AssignmentContent, AssignmentSettings } from "@/lib/assignments/types";

/* The rules behind these sentences are canRevealAnswers and submitBlock in lib/assignments/grade.ts. */

type Rules = Pick<AssignmentSettings, "maxAttempts" | "revealAnswers" | "lockAfterDue"> & { hasDue: boolean };

/** When students see the correct answers, for these exact settings. */
export function revealSentence({ revealAnswers, hasDue, maxAttempts }: Rules): string {
  const used = maxAttempts === 1 ? "after submitting" : `after using all ${maxAttempts} attempts`;
  if (revealAnswers === "never") {
    return "Students see which questions they got right, but never the correct answers or your explanations.";
  }
  if (revealAnswers === "after_due") {
    if (hasDue) return "Students who have submitted see the correct answers and your explanations once the due date has passed.";
    if (maxAttempts === null) return "With no due date and unlimited attempts, students never see the correct answers.";
    return `With no due date, each student sees the correct answers and your explanations ${used}.`;
  }
  if (maxAttempts === null) {
    return `Each student sees the correct answers and your explanations right after submitting, and can then try again${hasDue ? " until the due date" : ""}.`;
  }
  return `Each student sees the correct answers and your explanations ${used}${hasDue ? ", or once the due date has passed, whichever comes first" : ""}.`;
}

/** The same in a few words, for the folded settings. */
export function revealSummary({ revealAnswers, hasDue, maxAttempts }: Rules): string {
  if (revealAnswers === "never" || (revealAnswers === "after_due" && !hasDue && maxAttempts === null)) return "answers never shown";
  if (revealAnswers === "after_due" && hasDue) return "answers shown after the due date";
  return maxAttempts === null || maxAttempts === 1 ? "answers shown after submitting" : "answers shown after the last attempt";
}

/** Settings that are allowed but probably not what the instructor wants. */
export function revealWarning({ revealAnswers, hasDue, maxAttempts }: Rules): string | null {
  if (revealAnswers === "after_due" && !hasDue && maxAttempts === null) {
    return "Set a due date or limit the attempts if you want students to see the answers at some point.";
  }
  if (revealAnswers === "after_submit" && maxAttempts === null) {
    return "Students can copy the correct answers into their next attempt, and the best attempt counts. This suits practice, not graded work.";
  }
  return null;
}

export function afterDueSentence({ lockAfterDue, revealAnswers, hasDue }: Rules): string {
  if (!hasDue) return "With no due date, students can submit at any time and nothing is marked late.";
  if (lockAfterDue) return "After the due date nobody can submit, including students who have not submitted yet.";
  if (revealAnswers === "never") return "After the due date students can still submit while they have attempts left. That work is marked late.";
  return "After the due date a student who has not submitted yet still can, and the work is marked late. Students who already submitted cannot try again, because they can now see the answers.";
}

export function attemptsSentence(maxAttempts: number | null): string {
  if (maxAttempts === null) return "unlimited attempts";
  return maxAttempts === 1 ? "1 attempt" : `${maxAttempts} attempts`;
}

/* --------------------------------------------------------------- readings */

/** What the reading setting means for students, for these exact settings. */
export function readingsSentence(showReadings: boolean): string {
  return showReadings
    ? "Every result comes with a written summary of what it shows. That helps in a first lab or for practice, but it can answer a question that asks students to interpret a result."
    : "Students get the chart, the table and the statistics, and say what a result shows in their own words. This applies inside the assignment only: the Explore data page still shows the reading to anyone.";
}

/** The same in a few words, for the folded settings. */
export function readingsSummary(showReadings: boolean): string {
  return showReadings ? "readings shown" : "readings hidden";
}

/** Whether the assignment's own text sends students to the reading, which they cannot follow while it is hidden. */
export function mentionsReading(description: string, content: AssignmentContent): boolean {
  const texts = content.sections.flatMap((section) => [section.body ?? "", ...section.questions.flatMap((question) => [question.prompt, question.hint ?? ""])]);
  return [description, ...texts].some((text) => /what this shows/i.test(text));
}

/* ------------------------------------------------------------------ dates */

/** The date and time inputs for a moment, in the browser's time zone. */
export function toLocalInputs(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "23:59" };
  const d = new Date(iso);
  const two = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${String(d.getFullYear()).padStart(4, "0")}-${two(d.getMonth() + 1)}-${two(d.getDate())}`,
    time: `${two(d.getHours())}:${two(d.getMinutes())}`,
  };
}

/** The moment meant by the inputs, in the browser's time zone; null when they are incomplete. */
export function fromLocalInputs(date: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}/.test(time)) return null;
  const moment = new Date(`${date}T${time}`);
  return Number.isNaN(moment.getTime()) ? null : moment.toISOString();
}
