"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, Copy, EyeOff, ImageDown } from "lucide-react";
import type { Dataset } from "@/lib/data/dataset";
import { rowUnit } from "@/lib/data/unit";
import { interpret } from "@/lib/interpret";
import type { AnalysisResult } from "@/lib/stats/types";
import {
  CoefficientChart,
  CrosstabChart,
  downloadChart,
  drawnPoints,
  FrequencyChart,
  Histogram,
  MeansChart,
  ScatterChart,
  type CrosstabChartMode,
} from "@/components/charts";
import { Button, Card, cn } from "@/components/ui";
import { Segmented } from "./controls";
import { copyTables } from "./copy-table";
import { describeFilter } from "./filters";
import { RCode } from "./r-code";
import { Reading } from "./reading";
import { ResultTables, type PercentMode } from "./tables";
import { TechnicalDetails } from "./technical-details";

export function Results({
  result,
  dataset,
  stale,
  share,
  showReading = true,
}: {
  result: AnalysisResult;
  dataset: Dataset;
  stale: boolean;
  share?: ReactNode;
  /** False in an assignment whose instructor hides the plain-English reading: the chart, the table and the statistics stay. */
  showReading?: boolean;
}) {
  const reading = useMemo(() => (showReading ? interpret(result, dataset) : null), [showReading, result, dataset]);
  const [chartMode, setChartMode] = useState<CrosstabChartMode>("stacked");
  const [percent, setPercent] = useState<PercentMode>("column");
  const [showCounts, setShowCounts] = useState(false);
  const chartBox = useRef<HTMLDivElement>(null);
  const tableBox = useRef<HTMLDivElement>(null);
  const text = chartText(result, dataset);
  const crosstab = result.kind === "crosstab";

  async function savePng() {
    const svg = chartBox.current?.querySelector<SVGSVGElement>("svg[data-chart]");
    if (!svg) return;
    const filters = result.spec.filters?.length ? ` Only: ${result.spec.filters.map((filter) => describeFilter(filter, dataset)).join("; ")}.` : "";
    await downloadChart(svg, {
      title: text.title,
      subtitle: text.subtitle,
      source: `Source: ${dataset.meta.title}. N = ${result.sample.nValid.toLocaleString("en-US")}, ${result.sample.weighted ? "weighted" : "unweighted"}.${filters}`,
      fileName: `${text.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60)}.png`,
    });
  }

  return (
    <div className={cn("space-y-4 transition-opacity", stale && "opacity-60")} aria-busy={stale}>
      {reading ? (
        <Section title="What this shows" actions={share} live>
          <Reading reading={reading} />
        </Section>
      ) : (
        <ReadingHidden title={text.title} actions={share} />
      )}

      <Section
        title={text.title}
        subtitle={text.subtitle}
        actions={
          <>
            {crosstab ? (
              <Segmented
                label="Chart style"
                value={chartMode}
                onChange={setChartMode}
                options={[
                  { id: "stacked", label: "Stacked" },
                  { id: "grouped", label: "Side by side" },
                ]}
              />
            ) : null}
            <ActionButton icon={<ImageDown className="h-4 w-4" aria-hidden="true" />} label="Download PNG" done="Downloaded" action={savePng} />
          </>
        }
      >
        <div ref={chartBox} className="min-w-0">
          <Chart result={result} dataset={dataset} mode={chartMode} />
        </div>
      </Section>

      <Section
        title="Table"
        actions={
          <>
            {crosstab ? (
              <>
                <Segmented
                  label="Percentages"
                  value={percent}
                  onChange={setPercent}
                  options={[
                    { id: "column", label: "Down columns", title: "Percent of each column. Use this to compare the groups in the columns." },
                    { id: "row", label: "Across rows", title: "Percent of each row" },
                    { id: "total", label: "Of total", title: "Percent of everyone in the table" },
                  ]}
                />
                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
                  <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={showCounts} onChange={(event) => setShowCounts(event.target.checked)} />
                  Show counts
                </label>
              </>
            ) : null}
            <ActionButton icon={<Copy className="h-4 w-4" aria-hidden="true" />} label="Copy table" done="Copied" action={async () => tableBox.current && copyTables(tableBox.current)} />
          </>
        }
      >
        <div ref={tableBox} className="min-w-0">
          <ResultTables result={result} dataset={dataset} percent={percent} showCounts={showCounts} />
        </div>
      </Section>

      <Fold title="Technical details" summary={result.kind === "describe" ? "Cases used, missing answers and weights" : "The test, its p-value, cases used and weights"}>
        <TechnicalDetails result={result} dataset={dataset} />
      </Fold>
      <Fold title="R code" summary="Run the same analysis yourself in R">
        <RCode spec={result.spec} dataset={dataset} />
      </Fold>
    </div>
  );
}

/** Stands where the reading would be, so a student knows it was left out on purpose and what to do instead. */
function ReadingHidden({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <Card className="min-w-0 px-4 py-3.5 @2xl:px-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <p className="flex min-w-0 max-w-2xl flex-1 basis-64 items-start gap-2.5 text-sm leading-snug text-slate-700">
          <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
          <span>
            <strong className="font-semibold text-slate-900">Saying what this shows is your job here.</strong> The “What this shows” summary is turned off for
            this assignment. Read the chart and the table, and put the result in your own words.
          </span>
        </p>
        {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
      </div>
      {/* Without the reading nothing else tells a screen reader that the result has changed. */}
      <p className="sr-only" aria-live="polite">
        Showing {title}.
      </p>
    </Card>
  );
}

function Chart({ result, dataset, mode }: { result: AnalysisResult; dataset: Dataset; mode: CrosstabChartMode }) {
  switch (result.kind) {
    case "describe":
      return result.histogram ? <Histogram result={result} unit={dataset.variable(result.variable.name).unit} /> : <FrequencyChart key={result.variable.name} result={result} unitMany={rowUnit(dataset.meta).many} />;
    case "crosstab":
      return <CrosstabChart result={result} mode={mode} />;
    case "means":
      return <MeansChart result={result} />;
    case "correlation":
      return <ScatterChart result={result} dataset={dataset} />;
    case "regression":
      return <CoefficientChart result={result} labelOf={(name) => dataset.variable(name).label} />;
  }
}

function chartText(result: AnalysisResult, dataset: Dataset): { title: string; subtitle: string } {
  const unit = rowUnit(dataset.meta);
  switch (result.kind) {
    case "describe":
      return { title: result.variable.label, subtitle: result.histogram ? `Percent of ${unit.many} at each value` : unit.survey ? "Percent of respondents giving each answer" : `Percent of ${unit.many} in each category` };
    case "crosstab":
      return {
        title: `${result.row.label} by ${result.col.label}`,
        subtitle: `Percent within each “${result.col.label}” group${result.control ? `, shown separately by ${result.control.label}` : ""}`,
      };
    case "means":
      return {
        title: `Average ${result.outcome.label} by ${result.group.label}`,
        subtitle: "Dots are group averages. Lines show the 95% confidence interval: the range the true average plausibly falls in.",
      };
    case "correlation": {
      const points = drawnPoints(result.points);
      const what =
        points.mode === "cells"
          ? `Bigger bubbles hold more ${unit.many}${result.points.mode === "sample" ? ` (${result.points.x.length.toLocaleString("en-US")} randomly chosen out of ${result.points.sampledFrom.toLocaleString("en-US")})` : ""}.`
          : points.mode === "sample"
            ? `Dots are ${points.x.length.toLocaleString("en-US")} randomly chosen ${unit.many} out of ${points.sampledFrom.toLocaleString("en-US")}.`
            : points.labels
              ? `Each dot is one ${unit.one}. Point at a dot to see its name.`
              : `Each dot is one ${unit.one}.`;
      return { title: `${result.y.label} by ${result.x.label}`, subtitle: `${what} The line is the best straight-line fit.` };
    }
    case "regression":
      return result.model === "logit"
        ? {
            title: `What predicts “${result.event?.label ?? result.outcome.label}”`,
            subtitle: "Dots right of the dashed line make the outcome more likely, dots left of it less likely, holding the other predictors constant. Lines are 95% confidence intervals.",
          }
        : {
            title: `What predicts ${result.outcome.label}`,
            subtitle: "Each dot is the change in the outcome when a predictor goes up by one, holding the others constant. Lines are 95% confidence intervals.",
          };
  }
}

function Section({ title, subtitle, actions, live, children }: { title: string; subtitle?: string; actions?: ReactNode; live?: boolean; children: ReactNode }) {
  return (
    <Card className="min-w-0 px-4 py-4 @2xl:px-6 @2xl:py-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 max-w-2xl">
          <h2 className="text-base font-semibold leading-snug text-slate-900">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-sm leading-snug text-slate-600">{subtitle}</p> : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2.5">{actions}</div> : null}
      </div>
      <div aria-live={live ? "polite" : undefined}>{children}</div>
    </Card>
  );
}

function Fold({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Card className="min-w-0">
      <h2>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex w-full items-center gap-3 rounded-xl px-4 py-3.5 text-left @2xl:px-6">
          <span className="min-w-0 flex-1">
            <span className="text-base font-semibold text-slate-900">{title}</span>
            <span className="ml-2.5 text-sm font-normal text-slate-600">{summary}</span>
          </span>
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-500 transition-transform", open && "rotate-180")} aria-hidden="true" />
        </button>
      </h2>
      {open ? <div className="border-t border-slate-200 px-4 py-4 @2xl:px-6">{children}</div> : null}
    </Card>
  );
}

/** Button for something that happens off screen: says when it worked and when it did not. */
export function ActionButton({ icon, label, done, action }: { icon: ReactNode; label: string; done: string; action: () => Promise<unknown> | unknown }) {
  const [state, setState] = useState<"idle" | "done" | "failed">("idle");
  return (
    <Button
      variant="secondary"
      size="sm"
      onClick={async () => {
        try {
          await action();
          setState("done");
        } catch (error) {
          console.error(error);
          setState("failed");
        }
        setTimeout(() => setState("idle"), 2000);
      }}
    >
      {state === "done" ? <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" /> : icon}
      <span aria-live="polite">{state === "done" ? done : state === "failed" ? "Did not work, try again" : label}</span>
    </Button>
  );
}
