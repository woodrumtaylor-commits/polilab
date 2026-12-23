"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { rowUnit } from "@/lib/data/unit";
import { Modal } from "@/components/ui";
import { useDataset } from "@/components/workspace/use-dataset";

/** Names the loaded dataset; its description and citation open from the info button. */
export function DatasetInfo({ datasetId, name }: { datasetId: string; name: string }) {
  const state = useDataset(datasetId);
  const [open, setOpen] = useState(false);
  const meta = state.status === "ready" ? state.dataset.meta : null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        disabled={!meta}
        aria-label={`About the data: ${meta?.shortTitle ?? name}`}
        className="flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm text-slate-700 enabled:hover:bg-slate-100"
      >
        <span className="min-w-0 truncate">
          <span className="hidden text-slate-500 sm:inline">Data: </span>
          <span className="font-medium">{meta?.shortTitle ?? name}</span>
          {meta ? <span className="hidden text-slate-500 md:inline"> · {meta.n.toLocaleString("en-US")} {rowUnit(meta).many}</span> : null}
        </span>
        {meta ? <Info className="h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" /> : null}
      </button>
      <Modal open={open && meta !== null} onClose={() => setOpen(false)} title="About the data">
        {meta ? (
          <div className="space-y-4 text-sm text-slate-700">
            <div>
              <p className="font-semibold text-slate-900">{meta.title}</p>
              <p className="mt-1">{meta.description}</p>
            </div>
            <div>
              <p className="font-medium text-slate-900">Cite it as</p>
              <p className="mt-1 rounded-lg bg-slate-50 px-3 py-2 leading-relaxed">{meta.citation}</p>
            </div>
            <p className="text-slate-600">
              {meta.n.toLocaleString("en-US")} {rowUnit(meta).many}, {meta.variables.length} variables. License: {meta.license}.
              {meta.sourceUrl ? (
                <>
                  {" "}
                  <a href={meta.sourceUrl} target="_blank" rel="noreferrer" className="font-medium text-brand-700 underline underline-offset-2">
                    Original source
                  </a>
                </>
              ) : null}
            </p>
          </div>
        ) : null}
      </Modal>
    </>
  );
}
