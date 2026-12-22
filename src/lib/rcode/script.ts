import type { Dataset } from "@/lib/data/dataset";
import type { VariableMeta, WeightMeta } from "@/lib/data/types";
import type { AnalysisSpec, Filter } from "@/lib/stats/types";
import { distinctValues, valueLabel } from "@/lib/stats/variables";

export const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();
export const quote = (text: string) => JSON.stringify(text);
export const numbers = (values: number[]) => (values.length === 1 ? String(values[0]) : `c(${values.join(", ")})`);

const RESERVED = new Set(["if", "else", "repeat", "while", "function", "for", "next", "break", "TRUE", "FALSE", "NULL", "Inf", "NaN", "NA", "in"]);

/** A column name as it can be written in R code. */
export function rName(name: string): string {
  return /^[A-Za-z][A-Za-z0-9._]*$/.test(name) && !RESERVED.has(name) ? name : `\`${name}\``;
}

/** Codes and labels of a variable: the labelled ones plus any unlabelled code found in the data. */
function levelsOf(dataset: Dataset, variable: VariableMeta): { code: number; label: string }[] {
  const present = distinctValues(dataset.column(variable.name).filter((value) => !Number.isNaN(value)), 1000) ?? [];
  const codes = [...new Set([...(variable.values ?? []).map((value) => value.code), ...present])].sort((a, b) => a - b);
  const used = new Set<string>();
  return codes.map((code) => {
    // factor() merges levels with identical labels, so make repeated labels distinct.
    let label = valueLabel(variable, code);
    if (used.has(label)) label = `${label} (${code})`;
    used.add(label);
    return { code, label };
  });
}

/** Builds an R script line by line. */
export class Script {
  private readonly lines: string[] = [];

  constructor(
    readonly dataset: Dataset,
    readonly spec: AnalysisSpec,
    readonly weight: WeightMeta | null,
  ) {}

  /** The object holding the cases: a data frame, or a survey design when weighted. */
  get cases(): string {
    return this.weight ? "cases" : "d";
  }

  line(...lines: string[]): void {
    this.lines.push(...lines);
  }

  blank(): void {
    if (this.lines.length > 0 && this.lines[this.lines.length - 1] !== "") this.lines.push("");
  }

  comment(text: string): void {
    this.lines.push(...wrap(text.split(" "), "# ", "# ", " "));
  }

  /** A blank line, a comment and the code it explains. */
  step(comment: string, ...lines: string[]): void {
    this.blank();
    this.comment(comment);
    this.lines.push(...lines);
  }

  toString(): string {
    return this.lines.join("\n") + "\n";
  }

  variable(name: string): VariableMeta {
    return this.dataset.variable(name);
  }

  /** Name of the labelled copy of a categorical variable, e.g. party -> party_f. */
  factorName(name: string): string {
    let candidate = `${name}_f`;
    while (this.dataset.hasVariable(candidate)) candidate += "_f";
    return rName(candidate);
  }

  derivedName(name: string, suffix: string): string {
    let candidate = `${name}_${suffix}`;
    while (this.dataset.hasVariable(candidate)) candidate += "_";
    return rName(candidate);
  }

  labelOf(name: string, code: number): string {
    const level = levelsOf(this.dataset, this.variable(name)).find((entry) => entry.code === code);
    return level?.label ?? String(code);
  }

  /**
   * Everything between reading the file and the analysis itself: labelled factors, derived columns,
   * the survey design, and the selection of cases.
   */
  prepare(analysisVariables: string[], factors: { name: string; reference?: number }[], derived: string[] = []): void {
    const { weight } = this;
    if (weight) {
      this.step(
        `Keep everyone with a survey weight. The one used here is ${weight.name}: ${oneLine(weight.label)}.`,
        `d <- subset(d, ${rName(weight.name)} > 0)`,
      );
    }

    if (factors.length > 0) {
      this.blank();
      this.comment("Turn the number codes into labelled categories (the _f stands for factor).");
      for (const factor of factors) {
        const variable = this.variable(factor.name);
        const target = `d$${this.factorName(factor.name)}`;
        const source = `d$${rName(factor.name)}`;
        if (!variable.values) {
          this.line(`${target} <- factor(${source})`);
        } else {
          const levels = levelsOf(this.dataset, variable);
          this.line(
            `${target} <- factor(${source},`,
            ...wrap(levels.map(({ code }) => String(code)), "  levels = c(", "    ", ", ", "),"),
            ...wrap(levels.map(({ label }) => quote(label)), "  labels = c(", "    ", ", ", "))"),
          );
        }
        if (factor.reference != null) {
          this.line(`${target} <- relevel(${target}, ref = ${quote(this.labelOf(factor.name, factor.reference))})`);
        }
      }
    }
    if (derived.length > 0) {
      this.blank();
      this.line(...derived);
    }

    const { conditions, description } = this.selection(analysisVariables);
    if (weight) {
      this.step("Describe the survey design: one weight per respondent.", `design <- svydesign(ids = ~1, weights = ~${rName(weight.name)}, data = d)`);
      this.step(
        `${description} Subsetting the design (not the data) keeps the standard errors right.`,
        ...wrap(conditions, "cases <- subset(design, ", "  ", " & ", ")"),
      );
    } else {
      this.step(description, ...wrap(conditions, "d <- subset(d, ", "  ", " & ", ")"));
    }
  }

  private selection(analysisVariables: string[]): { conditions: string[]; description: string } {
    const conditions: string[] = [];
    const descriptions: string[] = [];
    const notMissing = new Set<string>();
    for (const filter of this.spec.filters ?? []) {
      const name = rName(filter.variable);
      if (filter.in) conditions.push(filter.in.length === 0 ? "FALSE" : `${name} %in% ${numbers(filter.in)}`);
      if (filter.min != null) conditions.push(`${name} >= ${filter.min}`);
      if (filter.max != null) conditions.push(`${name} <= ${filter.max}`);
      if (!filter.in && filter.min == null && filter.max == null) conditions.push(`!is.na(${name})`);
      notMissing.add(filter.variable);
      descriptions.push(this.describeFilter(filter));
    }
    for (const name of new Set(analysisVariables)) {
      if (!notMissing.has(name)) conditions.push(`!is.na(${rName(name)})`);
    }
    const description =
      descriptions.length > 0
        ? `Keep cases where ${descriptions.join(", and ")}, and drop missing answers.`
        : "Keep the cases with an answer on every variable used here.";
    return { conditions, description };
  }

  private describeFilter(filter: Filter): string {
    const variable = this.variable(filter.variable);
    const label = oneLine(variable.label);
    const parts: string[] = [];
    if (filter.in) {
      parts.push(`is ${filter.in.map((code) => (variable.values ? quote(oneLine(this.labelOf(filter.variable, code))) : String(code))).join(" or ")}`);
    }
    if (filter.min != null) parts.push(`is at least ${filter.min}`);
    if (filter.max != null) parts.push(`is at most ${filter.max}`);
    if (parts.length === 0) parts.push("is not missing");
    return `${label} ${parts.join(" and ")}`;
  }
}

/** Joins items into lines of at most ~95 characters: `first` a, b, c, <newline> `next` d, e `last`. */
export function wrap(items: string[], first: string, next: string, separator: string, last = ""): string[] {
  const lines: string[] = [];
  let current = first;
  items.forEach((item, i) => {
    const text = item + (i < items.length - 1 ? separator : last);
    const empty = current === first || current === next;
    if (!empty && (current + text).trimEnd().length > 95) {
      lines.push(current.trimEnd());
      current = next;
    }
    current += text;
  });
  lines.push(current.trimEnd());
  return lines;
}
