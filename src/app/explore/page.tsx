import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { ButtonLink } from "@/components/ui";
import { Workspace } from "@/components/workspace";
import { DEFAULT_DATASET_ID } from "@/lib/config";
import { datasetSummary } from "@/lib/data/registry";
import { DatasetInfo } from "./dataset-info";

export const metadata: Metadata = {
  title: "Explore the data",
  description: "Pick variables from an election survey and get tables, charts and a plain-English reading. No account needed.",
};

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { dataset } = await searchParams;
  const datasetId = (Array.isArray(dataset) ? dataset[0] : dataset) || DEFAULT_DATASET_ID;
  const name = datasetSummary(datasetId)?.shortTitle ?? datasetId;
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex min-h-14 w-full max-w-[100rem] items-center gap-3 px-4 sm:px-6">
          <Logo />
          <span aria-hidden="true" className="hidden h-5 w-px bg-slate-200 sm:block" />
          <div className="min-w-0 flex-1">
            <DatasetInfo datasetId={datasetId} name={name} />
          </div>
          <ButtonLink href="/login" variant="ghost" size="sm" className="!px-2 sm:!px-3">
            Sign in
          </ButtonLink>
          <ButtonLink href="/signup" size="sm">
            Sign up
          </ButtonLink>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[100rem] px-3 py-4 sm:px-6">
        <h1 className="sr-only">Explore {name}</h1>
        <Workspace key={datasetId} datasetId={datasetId} syncUrl />
      </main>
    </div>
  );
}
