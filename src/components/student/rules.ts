import { canRevealAnswers, submitBlock, type AttemptRules } from "@/lib/assignments/grade";

/** Sentences that explain the attempt and reveal rules. The rules themselves live in lib/assignments/grade.ts. */

type Rules = AttemptRules & { attemptsUsed: number };

/** "Attempt 2 of 3". */
export function attemptLabel(attempt: number, maxAttempts: number | null): string {
  return maxAttempts === null ? `Attempt ${attempt}` : `Attempt ${attempt} of ${maxAttempts}`;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** What happens to attempts and answers if the student submits now. Shown before they confirm. */
export function afterSubmitting(rules: Rules, now: Date): { attempts: string; answers: string; final: boolean } {
  const used = rules.attemptsUsed + 1;
  const block = submitBlock(rules, used, now);
  const shown = canRevealAnswers(rules, used, now);
  const left = rules.maxAttempts === null ? null : rules.maxAttempts - used;

  const attempts =
    block === "answers_released"
      ? "This will be your last attempt, because the due date has passed and submitting shows you the answers."
      : block !== null
        ? used === 1
          ? "You have one attempt, so you cannot change your answers after this."
          : "This is your last attempt."
        : left === null
          ? "You can try again as many times as you like. Your best score counts."
          : `You will have ${plural(left, "attempt")} left. Your best score counts.`;

  const answers = shown
    ? "You will see your score and the correct answers straight away."
    : `You will see which questions you got right straight away. ${whenAnswersShow({ ...rules, attemptsUsed: used })}`;
  return { attempts, answers, final: block !== null };
}

/**
 * When the correct answers will be shown, for a student who has submitted and cannot see them yet.
 */
export function whenAnswersShow(rules: Rules): string {
  const never = "Correct answers are not shown for this assignment.";
  switch (rules.revealAnswers) {
    case "never":
      return never;
    case "after_due":
      if (rules.dueAt !== null) return "Correct answers are shown after the due date.";
      return rules.maxAttempts === null ? never : "Correct answers are shown once you have used all your attempts.";
    case "after_submit":
      return `Correct answers are shown once you have used all your attempts${rules.dueAt !== null ? ", or after the due date" : ""}.`;
  }
}
