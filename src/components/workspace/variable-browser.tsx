"use client";

import { useId, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Search, X } from "lucide-react";
import type { Dataset } from "@/lib/data/dataset";
import { cn } from "@/components/ui";
import { CodebookCard } from "./codebook-card";
import { nextSlotFor, slotsUsing, type Draft } from "./draft";
import { LevelBadge } from "./level-badge";
import { searchVariables } from "./search";

/** The codebook: search, browse by topic, read a variable's card, and put it into the analysis. */
export function VariableBrowser({ dataset, draft, onAssign, className }: { dataset: Dataset; draft: Draft; onAssign: (slotId: string, name: string) => void; className?: string }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const searchId = useId();
  const groups = searchVariables(dataset, query);
  const searching = query.trim() !== "";

  function toggleGroup(id: string) {
    const next = new Set(collapsed);
    if (!next.delete(id)) next.add(id);
    setCollapsed(next);
  }

  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <div className="border-b border-slate-200 p-3">
        <label htmlFor={searchId} className="sr-only">
          Search variables
        </label>
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            id={searchId}
            type="text"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`Search ${dataset.meta.variables.length} variables`}
            className="h-9 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-8 text-sm placeholder:text-slate-500"
          />
          {query ? (
            <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="absolute right-1.5 top-1.5 rounded p-1 text-slate-500 hover:bg-slate-100">
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
        {groups.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-slate-600">
            Nothing matches “{query}”. Try a simpler word, such as “party” or “age”.
          </p>
        ) : null}
        {groups.map((group) => {
          const expanded = searching || !collapsed.has(group.id);
          return (
            <section key={group.id} className="mb-1">
              <h3>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => toggleGroup(group.id)}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", !expanded && "-rotate-90")} aria-hidden="true" />
                  <span className="flex-1">{group.label}</span>
                  <span className="tabular font-normal">{group.variables.length}</span>
                </button>
              </h3>
              {expanded ? (
                <ul>
                  {group.variables.map((variable) => {
                    const isOpen = open === variable.name;
                    const next = nextSlotFor(draft, variable);
                    const uses = slotsUsing(draft, variable.name);
                    return (
                      <li key={variable.name} className={cn("rounded-lg", isOpen && "mb-1 bg-slate-50 ring-1 ring-slate-200")}>
                        <div className="group flex items-start gap-1 rounded-lg hover:bg-slate-50">
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => setOpen(isOpen ? null : variable.name)}
                            className="flex min-w-0 flex-1 items-start gap-1.5 rounded-lg px-2 py-1.5 text-left"
                          >
                            <ChevronRight className={cn("mt-1 h-3 w-3 shrink-0 text-slate-400 transition-transform", isOpen && "rotate-90")} aria-hidden="true" />
                            <span className="min-w-0 flex-1">
                              <span className="block text-[13px] font-medium leading-snug text-slate-900">{variable.label}</span>
                              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="break-all font-mono text-[11px] text-slate-500">{variable.name}</span>
                                <LevelBadge level={variable.level} />
                                {uses.map((slot) => (
                                  <span key={slot.id} className="text-[11px] font-medium text-brand-700">
                                    In use: {slot.role}
                                  </span>
                                ))}
                              </span>
                            </span>
                          </button>
                          {next ? (
                            <button
                              type="button"
                              onClick={() => onAssign(next.id, variable.name)}
                              title={`Use as ${next.role}`}
                              aria-label={`Use ${variable.label} as ${next.role}`}
                              className="mr-1 mt-1.5 shrink-0 rounded-md border border-slate-200 bg-white p-1.5 text-brand-700 hover:border-brand-400 hover:bg-brand-50"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                        {isOpen ? (
                          <div className="px-3 pb-3 pt-1">
                            <CodebookCard dataset={dataset} variable={variable} draft={draft} onAssign={(slotId) => onAssign(slotId, variable.name)} />
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              ) : null}
            </section>
          );
        })}
      </div>
    </div>
  );
}
