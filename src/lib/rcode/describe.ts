import { runAnalysis } from "@/lib/stats";
import type { DescribeSpec } from "@/lib/stats/types";
import { distinctValues, MAX_INTERVAL_CATEGORIES } from "@/lib/stats/variables";
import { rName, type Script } from "./script";

export function describeCode(script: Script, spec: DescribeSpec): void {
  const variable = script.variable(spec.variable);
  const numeric = variable.level === "interval";
  // The screen also shows a frequency table for interval variables that take few values.
  const values = script.dataset.column(spec.variable).filter((value) => !Number.isNaN(value));
  const table = !numeric || distinctValues(values, MAX_INTERVAL_CATEGORIES) !== null;
  script.prepare([spec.variable], table ? [{ name: spec.variable }] : []);
  if (numeric) summaryCode(script, rName(spec.variable));
  if (!table) return;
  const x = script.factorName(spec.variable);
  if (script.weight && hasOneCategory(script, spec)) {
    script.step("Every case is in the same category (100%), so there is nothing to estimate", `table(droplevels(cases$variables$${x}))`);
    return;
  }
  frequencyCode(script, x, variable.level);
}

/** svymean() cannot handle a factor with a single level. */
function hasOneCategory(script: Script, spec: DescribeSpec): boolean {
  try {
    return runAnalysis(script.dataset, spec).frequencies?.length === 1;
  } catch {
    return false;
  }
}

function summaryCode(script: Script, x: string): void {
  if (script.weight) {
    script.step(
      "Weighted mean with its standard error and 95% confidence interval",
      `average <- svymean(~${x}, cases)`,
      "average",
      "confint(average)",
    );
    script.step(
      "Weighted standard deviation, quartiles, and range",
      `std_dev <- sqrt(coef(svyvar(~${x}, cases)))`,
      "std_dev",
      `quartiles <- svyquantile(~${x}, cases, quantiles = c(0.25, 0.5, 0.75), ci = FALSE)`,
      "quartiles",
      `range(cases$variables$${x})`,
    );
    return;
  }
  script.step(
    "Mean, standard deviation, and standard error of the mean",
    `n <- length(d$${x})`,
    `average <- mean(d$${x})`,
    `std_dev <- sd(d$${x})`,
    "std_error <- std_dev / sqrt(n)",
    "c(n = n, mean = average, sd = std_dev, se = std_error)",
  );
  script.step(
    "95% confidence interval for the mean (the same as t.test gives)",
    "interval <- average + c(-1, 1) * qt(0.975, df = n - 1) * std_error",
    "interval",
  );
  script.step("Minimum, quartiles, and maximum", `quantile(d$${x})`);
}

function frequencyCode(script: Script, x: string, level: string): void {
  if (script.weight) {
    script.step(
      "Drop categories nobody chose, then estimate the weighted share in each category",
      `cases <- update(cases, ${x} = droplevels(${x}))`,
      `share <- svymean(~${x}, cases)`,
      `interval <- confint(share)  # 95% confidence intervals`,
    );
    script.step(
      "Frequency table: unweighted n, weighted percent, standard error, and 95% interval",
      "frequencies <- data.frame(",
      `  n = as.vector(table(cases$variables$${x})),`,
      "  percent = 100 * as.vector(coef(share)),",
      "  se = 100 * as.vector(SE(share)),",
      "  low = 100 * pmax(0, interval[, 1]),",
      "  high = 100 * pmin(1, interval[, 2]),",
      `  row.names = levels(cases$variables$${x})`,
      ")",
    );
  } else {
    script.step(
      "Count the cases in each category and find the share, its standard error, and 95% interval",
      `counts <- table(droplevels(d$${x}))`,
      "share <- as.vector(prop.table(counts))",
      "se <- sqrt(share * (1 - share) / sum(counts))",
      "frequencies <- data.frame(",
      "  n = as.vector(counts),",
      "  percent = 100 * share,",
      "  se = 100 * se,",
      "  low = 100 * pmax(0, share - qnorm(0.975) * se),",
      "  high = 100 * pmin(1, share + qnorm(0.975) * se),",
      "  row.names = names(counts)",
      ")",
    );
  }
  if (level !== "nominal") script.line("frequencies$cumulative <- cumsum(frequencies$percent)");
  script.line("round(frequencies, 2)");
  if (level === "ordinal") {
    script.step(
      "The median category is the first one where the running total reaches 50%",
      "row.names(frequencies)[which(round(frequencies$cumulative, 8) >= 50)[1]]",
    );
  }
}
