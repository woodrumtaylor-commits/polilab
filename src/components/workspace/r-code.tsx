import { Download } from "lucide-react";
import type { Dataset } from "@/lib/data/dataset";
import { datasetCsvPath, generateRCode } from "@/lib/rcode";
import type { AnalysisSpec } from "@/lib/stats/types";
import { buttonClasses, CopyButton } from "@/components/ui";

export function RCode({ spec, dataset }: { spec: AnalysisSpec; dataset: Dataset }) {
  const path = datasetCsvPath(dataset.id);
  const file = path.split("/").pop() ?? "";
  const code = generateRCode(spec, dataset, { csvFileName: file });
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        Download the data file and save it in your R working directory. Then paste this script into R or RStudio and run it: it should give the same numbers as the table above.
      </p>
      <div className="flex flex-wrap gap-2">
        <CopyButton text={code} label="Copy code" />
        <a href={path} download={file} className={buttonClasses("secondary", "sm")}>
          <Download className="h-4 w-4" aria-hidden="true" /> Download the data (CSV)
        </a>
      </div>
      <pre tabIndex={0} aria-label="R code" className="max-h-[28rem] overflow-auto rounded-lg bg-slate-900 p-4 text-[13px] leading-relaxed text-slate-100">
        <code className="font-mono">{code}</code>
      </pre>
    </div>
  );
}
