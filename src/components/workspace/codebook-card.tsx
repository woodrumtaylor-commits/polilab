"use client";

import { useMemo } from "react";
import { Plus } from "lucide-react";
import type { Dataset } from "@/lib/data/dataset";
import type { VariableMeta } from "@/lib/data/types";
import { runAnalysis } from "@/lib/stats";
import type { DescribeResult } from "@/lib/stats/types";
import { cn } from "@/components/ui";
import { categoryColors, SERIES } from "@/components/charts/palette";
import { checkFit, slotsFor, slotsUsing, type Draft } from "./draft";
import { count, num, pct } from "./format";
import { levelTitle } from "./level-badge";

const MAX_ROWS = 12;

/** Everything a codebook says about one variable, plus buttons to use it in the current analysis. */
export function CodebookCard({ dataset, variable, draft, onAssign }: { dataset: Dataset; variable: VariableMeta; draft: Draft; onAssign: (slotId: string) => void }) {
  const weighted = draft.weighted && dataset.hasWeights;
  const summary = useMemo<DescribeResult | null>(() => {
    try {
      return runAnalysis(dataset, { kind: "describe", dataset: dataset.id, weighted, variable: variable.name });
    } catch {
      return null; // The card still shows the wording and labels.
    }
  }, [dataset, variable, weighted]);
  const used = slotsUsing(draft, variable.name).map((slot) => slot.id);

  return (
    <div className="space-y-3 text-xs text-slate-700">
      {variable.question ? (
        <blockquote className="border-l-2 border-brand-300 pl-2.5 text-[13px] leading-snug text-slate-800">{variable.question}</blockquote>
      ) : null}
      {variable.level === "interval" ? (
        <NumberSummary variable={variable} summary={summary} />
      ) : (
        <CategoryBars variable={variable} summary={summary} />
      )}
      {variable.note ? <p className="leading-snug text-slate-600">{variable.note}</p> : null}
      <p className="leading-relaxed text-slate-500">
        {count(variable.validN)} of {count(dataset.n)} answered
        {variable.wave ? ` · Asked ${variable.wave === "post" ? "after" : "before"} the election` : ""}
        {summary && weighted ? " · Weighted" : ""}
        <br />
        {levelTitle(variable.level)}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {slotsFor(draft).map((slot) => {
          const fit = checkFit(slot, variable);
          const inUse = used.includes(slot.id);
          return (
            <button
              key={slot.id}
              type="button"
              disabled={!fit.ok || inUse}
              title={inUse ? undefined : fit.message}
              onClick={() => onAssign(slot.id)}
              className={cn(
                "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-left text-xs font-medium",
                inUse && "border-brand-200 bg-brand-50 text-brand-800",
                !inUse && fit.ok && "border-slate-300 bg-white text-slate-800 hover:border-brand-400 hover:bg-brand-50",
                !fit.ok && !inUse && "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400",
              )}
            >
              {inUse ? null : <Plus className="h-3 w-3 shrink-0" aria-hidden="true" />}
              {inUse ? `In use as ${slot.role}` : `Use as ${slot.role}`}
            </button>
          );
        })}
      </div>
      {slotsFor(draft)
        .map((slot) => ({ slot, fit: checkFit(slot, variable) }))
        .filter(({ fit }) => !fit.ok)
        .slice(0, 1)
        .map(({ slot, fit }) => (
          <p key={slot.id} className="leading-snug text-slate-500">
            Not available as {slot.role}: {fit.message}
          </p>
        ))}
    </div>
  );
}

function CategoryBars({ variable, summary }: { variable: VariableMeta; summary: DescribeResult | null }) {
  const values = variable.values ?? [];
  const toned = values.some((value) => value.tone);
  const colors = categoryColors(values, "nominal");
  const rows = values.map((value, i) => ({ ...value, color: toned ? colors[i] : SERIES, row: summary?.frequencies?.find((r) => r.code === value.code) }));
  const max = Math.max(1, ...rows.map(({ row }) => row?.percent ?? 0));
  const hidden = rows.length > MAX_ROWS + 2 ? rows.length - MAX_ROWS : 0;
  return (
    <div>
      <ul className="space-y-1.5">
        {rows.slice(0, hidden ? MAX_ROWS : undefined).map(({ code, label, color, row }) => (
          <li key={code}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 text-slate-800">
                <span className="tabular mr-1.5 font-mono text-[11px] text-slate-500">{code}</span>
                {label}
              </span>
              {summary ? <span className="tabular shrink-0 text-slate-600">{pct(row?.percent ?? 0)}</span> : null}
            </div>
            {summary ? (
              <div className="mt-0.5 h-1.5 rounded-full bg-slate-100" aria-hidden="true">
                <div className="h-full rounded-full" style={{ width: `${((row?.percent ?? 0) / max) * 100}%`, background: color }} />
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {hidden ? <p className="mt-1.5 text-slate-500">and {hidden} more categories</p> : null}
    </div>
  );
}

function NumberSummary({ variable, summary }: { variable: VariableMeta; summary: DescribeResult | null }) {
  const bins = summary?.histogram ?? [];
  const max = Math.max(1, ...bins.map((bin) => bin.percent));
  const unit = variable.unit ? ` ${variable.unit}` : "";
  return (
    <div>
      {bins.length > 1 ? (
        <div className="flex h-14 items-end gap-px" aria-hidden="true">
          {bins.map((bin) => (
            <div key={bin.x0} className="flex-1 rounded-t-sm" style={{ height: `${Math.max(2, (bin.percent / max) * 100)}%`, background: SERIES }} />
          ))}
        </div>
      ) : null}
      <p className="mt-1.5 text-slate-700">
        {variable.min !== undefined && variable.max !== undefined ? (
          <>
            Runs from {variable.min} to {variable.max}
            {unit}
          </>
        ) : null}
        {summary?.summary ? ` · Average ${num(summary.summary.mean)}` : ""}
      </p>
    </div>
  );
}
