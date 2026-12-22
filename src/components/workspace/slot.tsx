"use client";

import { useState } from "react";
import { ChevronsUpDown, Plus, X } from "lucide-react";
import type { Dataset } from "@/lib/data/dataset";
import { cn } from "@/components/ui";
import { assign, checkFit, clearSlot, slotsUsing, slotValues, type Draft, type SlotDef } from "./draft";
import { LevelBadge } from "./level-badge";
import { VariablePicker } from "./variable-picker";

/** Picker for one role of the analysis, wired to the draft. */
export function SlotPicker({ dataset, draft, slot, open, onClose, onChange }: { dataset: Dataset; draft: Draft; slot: SlotDef; open: boolean; onClose: () => void; onChange: (draft: Draft) => void }) {
  return (
    <VariablePicker
      open={open}
      onClose={onClose}
      title={slot.multiple ? "Add a predictor" : `Choose: ${slot.title}`}
      hint={slot.hint}
      dataset={dataset}
      fit={(variable) => checkFit(slot, variable)}
      noteFor={(variable) => {
        const uses = slotsUsing(draft, variable.name);
        if (uses.length === 0) return undefined;
        return uses[0].id === slot.id ? "Already chosen here" : `Now used as ${uses[0].role}: choosing it moves it here`;
      }}
      onPick={(name) => {
        onChange(assign(draft, slot.id, name, dataset));
        onClose();
      }}
    />
  );
}

/** A named role of the analysis: empty (dashed, inviting) or filled with a variable. */
export function Slot({ dataset, draft, slot, onChange, step }: { dataset: Dataset; draft: Draft; slot: SlotDef; onChange: (draft: Draft) => void; step?: number }) {
  const [open, setOpen] = useState(false);
  const name = slotValues(draft, slot.id)[0];
  const variable = name ? dataset.variable(name) : null;
  const labelId = `slot-${slot.id}-label`;

  return (
    <div className="flex min-w-0 flex-col" role="group" aria-labelledby={labelId}>
      <p id={labelId} className="mb-1.5 leading-tight">
        <span className="text-sm font-semibold text-slate-900">{slot.title}</span>
        <span className="ml-1.5 text-xs text-slate-500">{slot.term}</span>
      </p>
      {variable ? (
        <div className="flex flex-1 items-stretch rounded-lg border border-slate-300 bg-white">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`Change ${slot.title}, now ${variable.label}`}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-l-lg px-3 py-2 text-left hover:bg-slate-50"
          >
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium leading-snug text-slate-900">{variable.label}</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2">
                <span className="break-all font-mono text-[11px] text-slate-500">{variable.name}</span>
                <LevelBadge level={variable.level} />
              </span>
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onChange(clearSlot(draft, slot.id, name))}
            aria-label={`Clear ${slot.title}`}
            title="Clear"
            className="rounded-r-lg border-l border-slate-200 px-2 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={`Choose ${slot.title}`}
          className={cn(
            "flex min-h-[3.625rem] flex-1 items-center gap-2.5 rounded-lg border border-dashed px-3 py-2 text-left",
            slot.optional ? "border-slate-300 bg-white hover:bg-slate-50" : "border-brand-400 bg-brand-50/60 hover:bg-brand-50",
          )}
        >
          <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold", slot.optional ? "bg-slate-100 text-slate-600" : "bg-brand-600 text-white")}>
            {step && !slot.optional ? step : <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
          </span>
          <span className="min-w-0">
            <span className={cn("block text-sm font-medium", slot.optional ? "text-slate-700" : "text-brand-800")}>{slot.optional ? "Add a control" : "Choose a variable"}</span>
            <span className="block text-xs leading-snug text-slate-600">{slot.hint}</span>
          </span>
        </button>
      )}
      <SlotPicker dataset={dataset} draft={draft} slot={slot} open={open} onClose={() => setOpen(false)} onChange={onChange} />
    </div>
  );
}
