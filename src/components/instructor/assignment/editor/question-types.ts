import { Hash, ListChecks, PenLine, Table2, type LucideIcon } from "lucide-react";
import type { QuestionType } from "@/lib/assignments/types";
import { TYPE_LABELS } from "../format";

export const QUESTION_TYPES: { type: QuestionType; label: string; icon: LucideIcon; hint: string }[] = [
  { type: "numeric", label: TYPE_LABELS.numeric, icon: Hash, hint: "Students read a number off a table, such as a percentage or a mean. Graded automatically." },
  { type: "choice", label: TYPE_LABELS.choice, icon: ListChecks, hint: "Students pick one option. Good for reading a result or testing a concept. Graded automatically." },
  { type: "analysis", label: TYPE_LABELS.analysis, icon: Table2, hint: "Students build an analysis in the workspace and attach it. Graded automatically on how it is set up." },
  { type: "text", label: TYPE_LABELS.text, icon: PenLine, hint: "Students explain something in their own words. You grade these by hand." },
];

export const typeInfo = (type: QuestionType) => QUESTION_TYPES.find((entry) => entry.type === type)!;
