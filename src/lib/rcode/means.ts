import { runAnalysis } from "@/lib/stats";
import type { MeansSpec, MeansTable } from "@/lib/stats/types";
import { controlledSteps } from "./crosstab";
import { quote, rName, type Script } from "./script";

export function meansCode(script: Script, spec: MeansSpec): void {
  const names = [spec.outcome, spec.group, ...(spec.control ? [spec.control] : [])];
  script.prepare(names, names.slice(1).map((name) => ({ name })));
  const y = rName(spec.outcome);
  const g = script.factorName(spec.group);

  // Which test applies depends on how many groups have cases, so look at the result itself.
  let tables: MeansTable[] = [];
  try {
    const result = runAnalysis(script.dataset, spec);
    tables = [result.table, ...(result.layers ?? []).map((layer) => layer.table)];
  } catch {
    // The analysis cannot run (for example, no cases): fall through to the general form.
  }
  const singleCase = tables.some((table) => table.groups.length > 2 && table.groups.some((group) => group.n === 1));

  if (!script.weight) {
    script.step(
      "A function for the n, mean, standard deviation, standard error, and 95% confidence interval",
      "summarize <- function(y) {",
      "  se <- sd(y) / sqrt(length(y))",
      "  margin <- qt(0.975, df = length(y) - 1) * se",
      "  c(n = length(y), mean = mean(y), sd = sd(y), se = se, low = mean(y) - margin, high = mean(y) + margin)",
      "}",
    );
  }

  if (!spec.control) {
    const table = tables[0];
    const count = table?.groups.length ?? 3;
    if (script.weight) weightedSteps(script, y, g, table, count);
    else unweightedSteps(script, y, g, table, count, singleCase);
    return;
  }

  if (script.weight) {
    script.step(
      "A function that compares the weighted group means: a design-based t test for two groups, an F test for more. try() lets R carry on if the groups are too small to test.",
      "compare_means <- function(design) {",
      `  design <- update(design, ${g} = droplevels(${g}))`,
      "  out <- list(",
      `    means = svyby(~${y}, ~${g}, design, svymean),`,
      `    variances = svyby(~${y}, ~${g}, design, svyvar),`,
      `    overall = svymean(~${y}, design)`,
      "  )",
      "  if (nrow(out$means) > 1) {",
      `    model <- svyglm(${y} ~ ${g}, design = design)`,
      "    out$test <- try(",
      `      if (nrow(out$means) == 2) svyttest(${y} ~ ${g}, design) else regTermTest(model, ~${g})`,
      "    )",
      "    out$eta_squared <- 1 - model$deviance / model$null.deviance",
      "  }",
      "  out",
      "}",
    );
  } else {
    const anova = singleCase ? `anova(lm(${y} ~ ${g}, data = data))` : `oneway.test(${y} ~ ${g}, data = data, var.equal = TRUE)`;
    script.step(
      "A function that compares the group means: Welch's t test for two groups, analysis of variance for more",
      "compare_means <- function(data) {",
      `  groups <- split(data$${y}, data$${g}, drop = TRUE)`,
      `  out <- list(means = t(sapply(groups, summarize)), overall = summarize(data$${y}))`,
      "  if (length(groups) > 1) {",
      "    out$test <- if (length(groups) == 2) {",
      "      try(t.test(groups[[2]], groups[[1]]))  # second group minus first",
      "    } else {",
      `      ${anova}`,
      "    }",
      `    out$eta_squared <- summary(lm(${y} ~ ${g}, data = data))$r.squared`,
      "  }",
      "  out",
      "}",
    );
  }
  controlledSteps(script, "compare_means", script.factorName(spec.control));
}

function unweightedSteps(script: Script, y: string, g: string, table: MeansTable | undefined, count: number, singleCase: boolean): void {
  script.step(
    "Compare the groups",
    `groups <- split(d$${y}, d$${g}, drop = TRUE)`,
    "means <- t(sapply(groups, summarize))",
    "round(means, 3)",
  );
  script.step("Everyone together", `overall <- summarize(d$${y})`, "overall");
  if (count < 2 || (table && !table.test)) {
    script.step("There is no test here: it needs at least two groups with enough cases and some variation.");
    if (count < 2) return;
  } else if (count === 2) {
    const [first, second] = table!.groups.map((group) => quote(labelIn(script, group.category.code)));
    script.step(
      "Welch's t test: is the difference (second group minus first) more than chance?",
      `test <- t.test(groups[[${second}]], groups[[${first}]])`,
      "test",
    );
  } else if (singleCase) {
    script.step("Analysis of variance: do the group means differ by more than chance?", `test <- anova(lm(${y} ~ ${g}, data = d))`, "test");
  } else {
    script.step(
      "Analysis of variance: do the group means differ by more than chance?",
      `test <- oneway.test(${y} ~ ${g}, data = d, var.equal = TRUE)`,
      "test",
    );
  }
  script.step(
    "Eta squared: share of the outcome's variation that lies between groups",
    `eta_squared <- summary(lm(${y} ~ ${g}, data = d))$r.squared`,
    "eta_squared",
  );
}

function weightedSteps(script: Script, y: string, g: string, table: MeansTable | undefined, count: number): void {
  script.step(
    "Weighted mean and standard error in each group, with 95% confidence intervals",
    `cases <- update(cases, ${g} = droplevels(${g}))`,
    `means <- svyby(~${y}, ~${g}, cases, svymean)`,
    "means",
    "confint(means)",
  );
  script.step(
    "Weighted variance in each group (its square root is the standard deviation)",
    `variances <- svyby(~${y}, ~${g}, cases, svyvar)`,
    `sqrt(coef(variances))`,
  );
  script.step("Everyone together", `overall <- svymean(~${y}, cases)`, "overall", "confint(overall)");
  if (count < 2 || (table && !table.test)) {
    script.step("There is no test here: it needs at least two groups with enough cases and some variation.");
    if (count < 2) return;
  } else if (count === 2) {
    script.step(
      "Design-based t test: is the difference (second group minus first) more than chance?",
      `test <- svyttest(${y} ~ ${g}, cases)`,
      "test",
      "confint(test)",
    );
  }
  const needsTest = count > 2 && (!table || table.test !== null);
  script.step(
    needsTest
      ? "Design-based F test that all the group means are equal, from a regression on the groups"
      : "Eta squared: share of the outcome's variation that lies between groups",
    `model <- svyglm(${y} ~ ${g}, design = cases)`,
    ...(needsTest ? [`test <- regTermTest(model, ~${g})`, "test"] : []),
  );
  if (needsTest) script.step("Eta squared: share of the outcome's variation that lies between groups");
  script.line("eta_squared <- 1 - model$deviance / model$null.deviance", "eta_squared");
}

const labelIn = (script: Script, code: number) => script.labelOf((script.spec as MeansSpec).group, code);
