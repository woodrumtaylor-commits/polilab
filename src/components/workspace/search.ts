import type { Dataset } from "@/lib/data/dataset";
import type { VariableMeta } from "@/lib/data/types";

export interface TopicGroup {
  id: string;
  label: string;
  variables: VariableMeta[];
}

/** Variables by topic in the codebook's order, keeping those where every search word appears somewhere. */
export function searchVariables(dataset: Dataset, query: string): TopicGroup[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (variable: VariableMeta) => {
    const text = `${variable.name} ${variable.label} ${variable.question ?? ""}`.toLowerCase();
    return words.every((word) => text.includes(word));
  };
  const { topics, variables } = dataset.meta;
  const known = new Set(topics.map((topic) => topic.id));
  const groups = topics.map((topic) => ({ ...topic, variables: variables.filter((v) => v.topic === topic.id && matches(v)) }));
  const loose = variables.filter((v) => !known.has(v.topic) && matches(v));
  if (loose.length) groups.push({ id: "_other", label: "Other", variables: loose });
  return groups.filter((group) => group.variables.length > 0);
}
