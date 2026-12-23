"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { BarChart3, Check, GitCommitHorizontal, LibraryBig, Link2, Paperclip, ScatterChart as ScatterIcon, Table2, TrendingUp, type LucideIcon } from "lucide-react";
import type { Dataset } from "@/lib/data/dataset";
import { ANALYSIS_KINDS } from "@/lib/stats/spec";
import type { AnalysisKind, AnalysisSpec } from "@/lib/stats/types";
import { Alert, Button, Card, cn } from "@/components/ui";
import { Builder } from "./builder";
import { DatasetFailed, DatasetLoading } from "./dataset-states";
import { assign, draftToSpec, emptyDraft, exampleDraft, slotsFor, slotValues, specToDraft, switchKind, type Draft } from "./draft";
import { Drawer } from "./drawer";
import { ActionButton, Results } from "./results";
import { draftToQuery, queryToDraft } from "./url-state";
import { useAnalysis } from "./use-analysis";
import { useDataset } from "./use-dataset";
import { VariableBrowser } from "./variable-browser";

export interface WorkspaceProps {
  datasetId: string;
  /** Start with this analysis loaded. Read once: give the workspace a new `key` to load another. */
  initialSpec?: AnalysisSpec;
  /** Keep the analysis in the page URL, so links and Back/Forward work. */
  syncUrl?: boolean;
  /** Called whenever the runnable analysis changes; null while it is incomplete. */
  onSpecChange?: (spec: AnalysisSpec | null) => void;
  /**
   * Assignment mode: a prominent button hands the current analysis over once it has a result.
   * `prompt`, `done` and `changed` replace the wording written for students ("Is this the analysis you want to hand in?").
   */
  attach?: { label: string; onAttach: (spec: AnalysisSpec) => void; prompt?: string; done?: string; changed?: string };
  /** Offer "Show me an example" while nothing is chosen. Defaults to on, except in assignment mode. */
  examples?: boolean;
  /** Embedded in a narrow column (about 720px): the variable browser becomes a slide-over. */
  compact?: boolean;
  /** Show the plain-English reading of each result. Defaults to on; an assignment can turn it off. */
  showReading?: boolean;
}

/** The analysis workspace: pick variables from the codebook and read the results. */
export function Workspace(props: WorkspaceProps) {
  const state = useDataset(props.datasetId);
  if (state.status === "loading") return <DatasetLoading datasetId={props.datasetId} compact={props.compact} />;
  if (state.status === "error") return <DatasetFailed datasetId={props.datasetId} message={state.message} retry={state.retry} />;
  return <ReadyWorkspace key={state.dataset.id} dataset={state.dataset} {...props} />;
}

const ICONS: Record<AnalysisKind, LucideIcon> = {
  describe: BarChart3,
  crosstab: Table2,
  means: GitCommitHorizontal,
  correlation: ScatterIcon,
  regression: TrendingUp,
};

function ReadyWorkspace({
  dataset,
  initialSpec,
  syncUrl = false,
  onSpecChange,
  attach,
  examples,
  compact = false,
  showReading = true,
}: WorkspaceProps & { dataset: Dataset }) {
  // Only ever rendered in the browser (after the dataset has loaded), so reading the URL here is safe.
  const [start] = useState(() => {
    const fromUrl = syncUrl ? queryToDraft(window.location.search, dataset) : null;
    return fromUrl ?? { draft: initialSpec ? specToDraft(initialSpec) : emptyDraft(), unknown: [] };
  });
  const [draft, setDraft] = useState<Draft>(start.draft);
  const [unknown, setUnknown] = useState<string[]>(start.unknown);
  const [browsing, setBrowsing] = useState(false);

  const spec = useMemo(() => draftToSpec(draft, dataset), [draft, dataset]);
  const { outcome, stale } = useAnalysis(dataset, spec);
  const specKey = spec ? JSON.stringify(spec) : "";

  function update(next: Draft) {
    if (next === draft) return;
    setDraft(next);
    setUnknown([]);
    if (syncUrl) window.history.pushState(null, "", draftToQuery(next, window.location.search) + window.location.hash);
  }

  useEffect(() => {
    if (!syncUrl) return;
    const onPopState = () => {
      const parsed = queryToDraft(window.location.search, dataset);
      setDraft((current) => (parsed ? { ...current, ...keepOthers(current, parsed.draft) } : emptyDraft()));
      setUnknown(parsed?.unknown ?? []);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [syncUrl, dataset]);

  const notify = useRef(onSpecChange);
  useEffect(() => {
    notify.current = onSpecChange;
  }, [onSpecChange]);
  useEffect(() => {
    notify.current?.(specKey ? (JSON.parse(specKey) as AnalysisSpec) : null);
  }, [specKey]);

  function assignFromBrowser(slotId: string, name: string) {
    const next = assign(draft, slotId, name, dataset);
    update(next);
    // On small screens the browser covers the results: get out of the way once there is something to see.
    if (draftToSpec(next, dataset)) setBrowsing(false);
  }

  const browser = <VariableBrowser dataset={dataset} draft={draft} onAssign={assignFromBrowser} className="flex-1" />;
  const result = outcome?.result ?? null;
  const share = syncUrl ? (
    <ActionButton
      icon={<Link2 className="h-4 w-4" aria-hidden="true" />}
      label="Copy link"
      done="Link copied"
      action={() => navigator.clipboard.writeText(window.location.href)}
    />
  ) : undefined;

  return (
    <div className="@container w-full min-w-0">
      <div className={cn("grid items-start gap-4", !compact && "@4xl:grid-cols-[18.75rem_minmax(0,1fr)] @4xl:gap-5")}>
        {!compact ? (
          <aside aria-label="Variables" className="sticky top-4 hidden h-[calc(100dvh-5.5rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm @4xl:flex">
            <div className="px-4 pt-3">
              <h2 className="text-base font-semibold">Variables</h2>
              <p className="text-xs leading-snug text-slate-600">Click one to read its question. Press + to use it.</p>
            </div>
            {browser}
          </aside>
        ) : null}

        <div className="min-w-0 space-y-4">
          <Card className="min-w-0">
            <KindTabs value={draft.kind} onChange={(kind) => update(switchKind(draft, kind, dataset))} />
            <div role="tabpanel" id="analysis-panel" aria-labelledby={`tab-${draft.kind}`} className="px-4 py-4 @2xl:px-6 @2xl:py-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <p className="text-sm text-slate-600">{ANALYSIS_KINDS.find((entry) => entry.kind === draft.kind)?.blurb}.</p>
                <Button variant="secondary" size="sm" className={cn(!compact && "@4xl:hidden")} onClick={() => setBrowsing(true)}>
                  <LibraryBig className="h-4 w-4" aria-hidden="true" /> Browse variables
                </Button>
              </div>
              <Builder dataset={dataset} draft={draft} spec={spec} sample={result?.sample ?? null} onChange={update} />
            </div>
          </Card>

          {unknown.length > 0 ? (
            <Alert tone="warning" title="Part of this link could not be opened">
              This dataset has no variable called {unknown.join(", ")}. Choose another variable in the empty box above.
            </Alert>
          ) : null}
          {outcome?.error ? (
            <Alert tone="warning" title="This combination does not work yet">
              {outcome.error}
            </Alert>
          ) : null}
          {result && attach ? <AttachBar label={attach.label} prompt={attach.prompt} done={attach.done} changed={attach.changed} onAttach={() => attach.onAttach(result.spec)} specKey={specKey} /> : null}
          {result ? <Results key={result.kind} result={result} dataset={dataset} stale={stale} share={share} showReading={showReading} /> : null}
          {!spec ? <NextStep dataset={dataset} draft={draft} onExample={(examples ?? !attach) ? update : undefined} /> : null}
        </div>
      </div>
      <Drawer open={browsing} onClose={() => setBrowsing(false)} title="Variables">
        {browser}
      </Drawer>
    </div>
  );
}

/** After Back/Forward: the analysis from the URL, plus what the other tabs already held. */
function keepOthers(current: Draft, parsed: Draft): Partial<Draft> {
  const { kind, weighted, filters } = parsed;
  return { ...current, kind, weighted, filters, [kind]: parsed[kind] };
}

function KindTabs({ value, onChange }: { value: AnalysisKind; onChange: (kind: AnalysisKind) => void }) {
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = ANALYSIS_KINDS.findIndex((entry) => entry.kind === value);
    const last = ANALYSIS_KINDS.length - 1;
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const { kind } = ANALYSIS_KINDS[next];
    onChange(kind);
    document.getElementById(`tab-${kind}`)?.focus();
  }
  return (
    <div role="tablist" aria-label="Type of analysis" onKeyDown={onKeyDown} className="grid grid-cols-5 border-b border-slate-200 @2xl:flex @2xl:px-3">
      {ANALYSIS_KINDS.map(({ kind, label, blurb }) => {
        const Icon = ICONS[kind];
        const active = kind === value;
        return (
          <button
            key={kind}
            id={`tab-${kind}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls="analysis-panel"
            tabIndex={active ? 0 : -1}
            title={blurb}
            onClick={() => onChange(kind)}
            className={cn(
              "-mb-px flex min-w-0 flex-col items-center justify-start gap-1 border-b-2 px-0.5 py-2.5 text-center text-[11px] font-medium leading-tight transition-colors first:rounded-tl-xl",
              "@2xl:flex-row @2xl:gap-2 @2xl:px-3.5 @2xl:py-3 @2xl:text-sm",
              active ? "border-brand-600 text-brand-700" : "border-transparent text-slate-600 hover:text-slate-900",
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  );
}

function AttachBar({ label, prompt, done, changed, onAttach, specKey }: { label: string; prompt?: string; done?: string; changed?: string; onAttach: () => void; specKey: string }) {
  const [attached, setAttached] = useState<string | null>(null);
  const isAttached = attached === specKey;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3",
        isAttached ? "border-emerald-300 bg-emerald-50" : "border-brand-200 bg-brand-50",
      )}
    >
      <p role="status" className={cn("text-sm font-medium", isAttached ? "text-emerald-900" : "text-brand-900")}>
        {isAttached
          ? (done ?? "Attached. Your answer now includes this analysis.")
          : attached
            ? (changed ?? "You changed the analysis since you attached it. Attach it again to update your answer.")
            : (prompt ?? "Is this the analysis you want to hand in?")}
      </p>
      <Button
        disabled={isAttached}
        className={isAttached ? "!bg-emerald-700 !opacity-100" : undefined}
        onClick={() => {
          onAttach();
          setAttached(specKey);
        }}
      >
        {isAttached ? <Check className="h-4 w-4" aria-hidden="true" /> : <Paperclip className="h-4 w-4" aria-hidden="true" />}
        {isAttached ? "Attached" : label}
      </Button>
    </div>
  );
}

/** Empty state: says exactly what is still missing. */
function NextStep({ dataset, draft, onExample }: { dataset: Dataset; draft: Draft; onExample?: (draft: Draft) => void }) {
  const missing = slotsFor(draft).filter((slot) => !slot.optional && slotValues(draft, slot.id).length === 0);
  const example = onExample ? exampleDraft(draft, dataset) : null;
  const started = slotsFor(draft).some((slot) => slotValues(draft, slot.id).length > 0);
  const title = missing.length === 0 ? "Almost there" : started ? `Now choose: ${missing[0].title.toLowerCase()}` : "Your results will appear here";
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
      <p className="text-base font-semibold text-slate-900">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-600">
        {missing.length === 0
          ? "Tick which answers count as “yes” for the outcome."
          : started
            ? missing[0].hint
            : `Choose ${missing.map((slot) => `“${slot.title}”`).join(" and ")} above, or press + next to a variable in the list. There is no Run button: results appear by themselves.`}
      </p>
      {example && !started ? (
        <Button variant="secondary" className="mt-4" onClick={() => onExample?.(example)}>
          Show me an example
        </Button>
      ) : null}
    </div>
  );
}
