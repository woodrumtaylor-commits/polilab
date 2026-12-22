"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Ban, Search } from "lucide-react";
import type { Dataset } from "@/lib/data/dataset";
import type { VariableMeta } from "@/lib/data/types";
import { cn, Modal } from "@/components/ui";
import type { Fit } from "./draft";
import { LevelBadge } from "./level-badge";
import { searchVariables } from "./search";

/** Dialog for filling one slot: a searchable list where variables that do not fit say why. */
export function VariablePicker({
  open,
  title,
  hint,
  dataset,
  fit,
  noteFor,
  onPick,
  onClose,
}: {
  open: boolean;
  title: string;
  hint?: string;
  dataset: Dataset;
  fit: (variable: VariableMeta) => Fit;
  /** Extra remark for a variable, e.g. where it is already used. */
  noteFor?: (variable: VariableMeta) => string | undefined;
  onPick: (name: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title}>
      <PickerList hint={hint} dataset={dataset} fit={fit} noteFor={noteFor} onPick={onPick} />
    </Modal>
  );
}

function PickerList({ hint, dataset, fit, noteFor, onPick }: Pick<Parameters<typeof VariablePicker>[0], "hint" | "dataset" | "fit" | "noteFor" | "onPick">) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    // The dialog moves focus to its close button when it opens; take it back for typing.
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);

  const groups = searchVariables(dataset, query);
  const suitable = groups
    .map((group) => ({ ...group, variables: group.variables.filter((variable) => fit(variable).ok) }))
    .filter((group) => group.variables.length > 0);
  const unsuitable = groups.flatMap((group) => group.variables).filter((variable) => !fit(variable).ok);
  const options = suitable.flatMap((group) => group.variables);
  const current = Math.min(active, options.length - 1);

  function move(index: number) {
    setActive(index);
    list.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "ArrowDown") move(Math.min(current + 1, options.length - 1));
    else if (event.key === "ArrowUp") move(Math.max(current - 1, 0));
    else if (event.key === "Enter" && options[current]) onPick(options[current].name);
    else return;
    event.preventDefault();
  }

  return (
    <div>
      {hint ? <p className="mb-3 text-sm text-slate-600">{hint}</p> : null}
      <div className="sticky -top-4 z-10 -mx-1 bg-white px-1 pb-2 pt-0.5">
        <Search className="pointer-events-none absolute left-4 top-3.5 h-4 w-4 text-slate-400" aria-hidden="true" />
        <input
          ref={input}
          role="combobox"
          aria-label="Search variables"
          aria-expanded="true"
          aria-controls={`${id}-list`}
          aria-activedescendant={options[current] ? `${id}-${options[current].name}` : undefined}
          autoComplete="off"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder="Search by name, label or question"
          className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm placeholder:text-slate-500"
        />
      </div>
      <div ref={list} id={`${id}-list`} role="listbox" aria-label="Variables that fit">
        {suitable.map((group) => (
          <div key={group.id} role="group" aria-label={group.label}>
            <p className="px-2 pb-1 pt-3 text-xs font-semibold text-slate-500">{group.label}</p>
            {group.variables.map((variable) => {
              const index = options.indexOf(variable);
              const note = noteFor?.(variable) ?? fit(variable).message;
              return (
                <div
                  key={variable.name}
                  id={`${id}-${variable.name}`}
                  data-index={index}
                  role="option"
                  aria-selected={index === current}
                  onClick={() => onPick(variable.name)}
                  onPointerMove={() => index !== current && setActive(index)}
                  className={cn("cursor-pointer rounded-lg px-2 py-2", index === current && "bg-brand-50")}
                >
                  <VariableLine variable={variable} />
                  {note ? <p className="mt-0.5 text-xs text-slate-500">{note}</p> : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {options.length === 0 ? (
        <p className="px-2 py-4 text-sm text-slate-600">{query ? `No variable that fits here matches “${query}”.` : "This dataset has no variable that fits here."}</p>
      ) : null}
      {unsuitable.length > 0 ? (
        <div className="mt-4 border-t border-slate-200 pt-3">
          <p className="flex items-center gap-1.5 px-2 text-xs font-semibold text-slate-500">
            <Ban className="h-3.5 w-3.5" aria-hidden="true" /> These do not fit here
          </p>
          <ul>
            {unsuitable.map((variable) => (
              <li key={variable.name} className="px-2 py-2">
                <div className="opacity-60">
                  <VariableLine variable={variable} />
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{fit(variable).message}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export function VariableLine({ variable }: { variable: VariableMeta }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-sm font-medium leading-snug text-slate-900">{variable.label}</span>
        <span className="block break-all font-mono text-[11px] text-slate-500">{variable.name}</span>
      </span>
      <LevelBadge level={variable.level} />
    </div>
  );
}
