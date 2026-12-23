import type { Answer, Answers, AssignmentContent, Question } from "@/lib/assignments/types";

export interface NumberedQuestion {
  /** Position in the whole assignment, starting at 1. */
  number: number;
  question: Question;
}

/** Every question with its number, counted across sections. */
export function numberQuestions(content: AssignmentContent): NumberedQuestion[] {
  return content.sections.flatMap((section) => section.questions).map((question, index) => ({ number: index + 1, question }));
}

/** The student's answer to this question, or undefined when nothing usable is stored under its id. */
export function answerTo(question: Question, answers: Answers): Answer | undefined {
  const answer = Object.hasOwn(answers, question.id) ? answers[question.id] : undefined;
  return answer?.type === question.type ? answer : undefined;
}

export function isAnswered(answer: Answer | undefined): boolean {
  if (!answer) return false;
  switch (answer.type) {
    case "numeric":
      return answer.value !== null;
    case "choice":
      return answer.optionId !== null;
    case "analysis":
      return answer.spec !== null;
    case "text":
      return answer.text.trim() !== "";
  }
}

export const points = (n: number) => `${formatPoints(n)} point${n === 1 ? "" : "s"}`;

/** At most two decimals, none when whole. */
export function formatPoints(n: number): string {
  return String(Math.round(n * 100) / 100);
}

export function questionList(numbers: number[]): string {
  if (numbers.length === 1) return `question ${numbers[0]}`;
  return `questions ${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]}`;
}
