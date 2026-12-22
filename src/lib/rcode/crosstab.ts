import { runAnalysis } from "@/lib/stats";
import type { CrosstabSpec } from "@/lib/stats/types";
import type { Script } from "./script";

function isTestable(script: Script, spec: CrosstabSpec): boolean {
  try {
    return runAnalysis(script.dataset, spec).table.test !== null;
  } catch {
    return true;
  }
}

export function crosstabCode(script: Script, spec: CrosstabSpec): void {
  const names = [spec.row, spec.col, ...(spec.control ? [spec.control] : [])];
  script.prepare(names, names.map((name) => ({ name })));
  const row = script.factorName(spec.row);
  const col = script.factorName(spec.col);

  if (!spec.control) {
    if (script.weight) {
      script.step(
        "Drop categories nobody is in, then make the weighted table (scaled to add up to the number of cases)",
        `cases <- update(cases, ${row} = droplevels(${row}), ${col} = droplevels(${col}))`,
        `tab <- svytable(~ ${row} + ${col}, cases, Ntotal = nrow(cases))`,
      );
    } else {
      script.step(
        "Cross-tabulate: the dependent variable in the rows, the independent variable in the columns",
        `tab <- xtabs(~ ${row} + ${col}, data = d, drop.unused.levels = TRUE)`,
        "addmargins(tab)",
      );
    }
    script.step("Column percentages: compare them across each row", "round(100 * prop.table(tab, margin = 2), 1)");
    if (!isTestable(script, spec)) {
      script.step("There is no chi-square test here: the table has a single row or column, or too many empty cells.");
      return;
    }
    if (script.weight) {
      script.step(
        "Chi-square statistic of the weighted table, and the test that accounts for the weights (Rao-Scott)",
        "chi2 <- unname(chisq.test(tab, correct = FALSE)$statistic)",
        "chi2",
        `test <- svychisq(~ ${row} + ${col}, cases)`,
        "test",
      );
    } else {
      script.step(
        "Chi-square test of independence",
        "test <- chisq.test(tab, correct = FALSE)",
        "test",
        "chi2 <- unname(test$statistic)",
      );
    }
    script.step(
      "Cramer's V: strength of the relationship, from 0 (none) to 1 (perfect)",
      "cramers_v <- sqrt(chi2 / (sum(tab) * (min(dim(tab)) - 1)))",
      "cramers_v",
    );
    return;
  }

  const control = script.factorName(spec.control);
  if (script.weight) {
    script.step(
      "A function that makes the weighted table with column percentages, the design-based (Rao-Scott) test, and Cramer's V. try() lets R carry on if a table is too sparse to test.",
      "crosstab <- function(design) {",
      `  design <- update(design, ${row} = droplevels(${row}), ${col} = droplevels(${col}))`,
      `  tab <- svytable(~ ${row} + ${col}, design, Ntotal = nrow(design))`,
      "  out <- list(table = tab, column_percent = 100 * prop.table(tab, margin = 2))",
      "  if (min(dim(tab)) > 1) {",
      "    out$chi2 <- unname(chisq.test(tab, correct = FALSE)$statistic)",
      `    out$test <- try(svychisq(~ ${row} + ${col}, design))`,
      "    out$cramers_v <- sqrt(out$chi2 / (sum(tab) * (min(dim(tab)) - 1)))",
      "  }",
      "  out",
      "}",
    );
  } else {
    script.step(
      "A function that makes the table with column percentages, the chi-square test, and Cramer's V",
      "crosstab <- function(data) {",
      `  tab <- xtabs(~ ${row} + ${col}, data = data, drop.unused.levels = TRUE)`,
      "  out <- list(table = tab, column_percent = 100 * prop.table(tab, margin = 2))",
      "  if (min(dim(tab)) > 1) {",
      "    out$test <- chisq.test(tab, correct = FALSE)",
      "    out$chi2 <- unname(out$test$statistic)",
      "    out$cramers_v <- sqrt(out$chi2 / (sum(tab) * (min(dim(tab)) - 1)))",
      "  }",
      "  out",
      "}",
    );
  }
  controlledSteps(script, "crosstab", control);
}

/** Runs a function on all cases and then within each category of the control variable. */
export function controlledSteps(script: Script, fn: string, control: string): void {
  script.step("All cases together", `overall <- ${fn}(${script.cases})`, "overall");
  if (script.weight) {
    script.step(
      "The controlled comparison: the same analysis within each category of the control variable",
      `groups <- levels(droplevels(cases$variables$${control}))`,
      `by_control <- sapply(groups, function(g) ${fn}(subset(cases, ${control} == g)), simplify = FALSE)`,
      "by_control",
    );
  } else {
    script.step(
      "The controlled comparison: the same analysis within each category of the control variable",
      `by_control <- lapply(split(d, d$${control}, drop = TRUE), ${fn})`,
      "by_control",
    );
  }
}
