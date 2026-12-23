"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import type { ItemAnalysis } from "@/lib/server/grading";
import { Badge, Card, cn, Select } from "@/components/ui";
import { formatExact, formatNumber, formatPercent, plural, promptPreview, TYPE_LABELS } from "../format";

type Order = "difficulty" | "assignment";
type Numbered = ItemAnalysis & { number: number };

/** Share of the points earned, 0-1, for ranking. Null when there is nothing fair to rank yet. */
function pointsShare(item: ItemAnalysis): number | null {
  if (item.pending > 0 || item.percentCorrect === null) return null;
  return item.points > 0 && item.meanScore !== null ? item.meanScore / item.points : item.percentCorrect / 100;
}

/** Fewer than half got it fully right: worth going over in class. */
const isHard = (item: ItemAnalysis) => item.pending === 0 && item.percentCorrect !== null && item.percentCorrect < 50;

/** How the class did on each question, hardest first, from each student's best attempt. */
export function ItemAnalysisCard({ questions }: { questions: ItemAnalysis[] }) {
  const [order, setOrder] = useState<Order>("difficulty");
  const numbered: Numbered[] = questions.map((item, i) => ({ ...item, number: i + 1 }));
  const sorted =
    order === "assignment"
      ? numbered
      : [...numbered].sort((a, b) => (pointsShare(a) ?? 2) - (pointsShare(b) ?? 2) || a.number - b.number);
  const hard = numbered.filter(isHard).length;

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-base font-semibold text-slate-900">How the class did on each question</h2>
          <p className="mt-0.5 text-sm text-slate-600">
            {hard > 0 ? `Fewer than half of the students got ${plural(hard, "question")} fully right. ` : ""}Based on each student’s best attempt.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <span className="shrink-0">Order</span>
          <Select value={order} onChange={(event) => setOrder(event.target.value as Order)} className="!h-9 !w-auto">
            <option value="difficulty">Hardest first</option>
            <option value="assignment">As in the assignment</option>
          </Select>
        </label>
      </div>
      <ol>
        {sorted.map((item) => (
          <li key={item.questionId} className="border-b border-slate-100 px-5 py-4 last:border-b-0">
            <Item item={item} />
          </li>
        ))}
      </ol>
    </Card>
  );
}

function Item({ item }: { item: Numbered }) {
  const total = item.answered + item.unanswered;
  const graded = total - item.pending;
  const hard = isHard(item);
  return (
    <div className="grid gap-x-8 gap-y-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold text-slate-900">Question {item.number}</span>
          <span className="text-xs text-slate-500">{TYPE_LABELS[item.type]}</span>
          {hard ? <Badge tone="amber">Students struggled</Badge> : null}
          {item.pending > 0 ? <Badge tone="brand">{plural(item.pending, "answer")} to grade</Badge> : null}
        </div>
        <p className="mt-1 line-clamp-3 text-sm text-slate-700">{promptPreview(item.prompt)}</p>
      </div>

      <div className="min-w-0 space-y-3">
        <div>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="text-slate-700">{item.type === "text" ? "Full marks" : "Fully correct"}</span>
            <span className="tabular font-semibold text-slate-900">{graded > 0 ? formatPercent(item.percentCorrect) : "Not graded yet"}</span>
          </div>
          <Bar percent={graded > 0 ? (item.percentCorrect ?? 0) : 0} className={hard ? "bg-amber-500" : "bg-brand-500"} />
          <p className="tabular mt-1.5 text-xs text-slate-600">
            {graded > 0 && item.meanScore !== null ? `Mean score ${formatNumber(item.meanScore)} out of ${formatNumber(item.points)}` : `Worth ${plural(item.points, "point")}`}
            {" · "}
            {item.unanswered === 0 ? "nobody left it blank" : `${item.unanswered} of ${total} left it blank`}
            {item.pending > 0 && graded > 0 ? ` · over the ${graded} graded so far` : ""}
          </p>
        </div>

        {item.options ? <OptionBars item={item} total={total} /> : null}

        {item.commonWrong && item.commonWrong.length > 0 ? (
          <div className="text-xs text-slate-600">
            <p className="font-medium text-slate-700">Most common wrong answers</p>
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {item.commonWrong.map(({ value, count }) => (
                <li key={value} className="tabular rounded-md bg-slate-100 px-2 py-1">
                  <span className="font-semibold text-slate-900">{formatExact(value)}</span>{" "}
                  <span aria-hidden="true">×{count}</span>
                  <span className="sr-only">given by {plural(count, "student")}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function OptionBars({ item, total }: { item: Numbered; total: number }) {
  return (
    <ul className="space-y-1.5" aria-label={`Options chosen in question ${item.number}`}>
      {item.options!.map((option) => (
        <li key={option.optionId} className="text-xs">
          <div className="flex items-baseline justify-between gap-3">
            <span className={cn("min-w-0 break-words", option.correct ? "font-semibold text-emerald-800" : "text-slate-700")}>
              {option.correct ? <Check className="mr-1 inline h-3.5 w-3.5 align-text-bottom" aria-hidden="true" /> : null}
              {option.text}
              {option.correct ? <span className="font-normal"> (correct)</span> : null}
            </span>
            <span className="tabular shrink-0 text-slate-600">{plural(option.count, "student")}</span>
          </div>
          <Bar percent={total > 0 ? (option.count / total) * 100 : 0} className={option.correct ? "bg-emerald-500" : "bg-slate-400"} thin />
        </li>
      ))}
    </ul>
  );
}

function Bar({ percent, className, thin }: { percent: number; className: string; thin?: boolean }) {
  return (
    <div aria-hidden="true" className={cn("mt-1 overflow-hidden rounded-full bg-slate-100", thin ? "h-1.5" : "h-2.5")}>
      <div className={cn("h-full rounded-full", className)} style={{ width: `${percent}%` }} />
    </div>
  );
}
