import { runAnalysis } from "@/lib/stats";
import type { RegressionSpec } from "@/lib/stats/types";
import { numbers, oneLine, rName, wrap, type Script } from "./script";

export function regressionCode(script: Script, spec: RegressionSpec): void {
  const logit = spec.model === "logit";
  let y = rName(spec.outcome);
  const derived: string[] = [];
  if (logit) {
    const event = spec.event && spec.event.length > 0 ? [...new Set(spec.event)].sort((a, b) => a - b) : [1];
    const codes = script.variable(spec.outcome).values?.map((value) => value.code) ?? [];
    const alreadyBinary = codes.length > 0 && codes.every((code) => code === 0 || code === 1);
    if (!(alreadyBinary && event.length === 1 && event[0] === 1)) {
      const source = `d$${y}`;
      y = script.derivedName(spec.outcome, "event");
      const what = event.map((code) => oneLine(script.labelOf(spec.outcome, code))).join(" or ");
      derived.push(
        `# The outcome to predict: 1 = ${what}, 0 = any other answer`,
        `d$${y} <- ifelse(is.na(${source}), NA, as.numeric(${source} %in% ${numbers(event)}))`,
      );
    }
  }

  // relevel() is only needed when the reference is not already the first category with cases.
  const firstPresent = new Map<string, number>();
  try {
    for (const { variable, reference } of runAnalysis(script.dataset, {
      ...spec,
      predictors: spec.predictors.map((predictor) => ({ ...predictor, reference: undefined })),
    }).coefficients) {
      if (variable && reference) firstPresent.set(variable, reference.code);
    }
  } catch {
    // The model cannot be fitted as specified: write out every requested reference.
  }
  const factors = spec.predictors
    .filter((predictor) => predictor.as === "categorical")
    .map(({ variable, reference }) => ({
      name: variable,
      reference: reference != null && firstPresent.get(variable) !== reference ? reference : undefined,
    }));

  script.prepare([spec.outcome, ...spec.predictors.map((predictor) => predictor.variable)], factors, derived);
  const terms = spec.predictors.map((predictor) =>
    predictor.as === "categorical" ? script.factorName(predictor.variable) : rName(predictor.variable),
  );
  const fit = script.weight
    ? { open: "model <- svyglm(", close: `, design = cases${logit ? ", family = quasibinomial" : ""})` }
    : { open: logit ? "model <- glm(" : "model <- lm(", close: `, data = d${logit ? ", family = binomial" : ""})` };
  const comment = logit
    ? "Logistic regression. Each category is compared with the reference (left-out) category."
    : "Linear regression (OLS). Each category is compared with the reference (left-out) category.";
  script.step(
    factors.length > 0 ? comment : comment.split(". ")[0],
    ...wrap(terms, `${fit.open}${y} ~ `, "  ", " + ", fit.close),
    "summary(model)",
  );

  if (!logit) {
    script.step("95% confidence intervals for the coefficients", "confint(model)");
    if (script.weight) {
      script.step(
        "R-squared: share of the (weighted) variation in the outcome that the model explains",
        "r_squared <- 1 - model$deviance / model$null.deviance",
        "adj_r_squared <- 1 - (1 - r_squared) * (nrow(cases) - 1) / df.residual(model)",
        "sigma <- sqrt(model$deviance / df.residual(model))  # typical size of a prediction error",
        "c(r_squared = r_squared, adj_r_squared = adj_r_squared, sigma = sigma)",
      );
    }
    return;
  }

  const interval = script.weight ? "confint(model)" : "confint.default(model)";
  script.step(
    "95% confidence intervals, then odds ratios (above 1: more likely, below 1: less likely)",
    `interval <- ${interval}`,
    "interval",
    "exp(cbind(odds_ratio = coef(model), interval))",
  );
  script.step(
    script.weight
      ? "Model fit: McFadden's pseudo R-squared and the (weighted) percent of cases predicted correctly"
      : "Model fit: McFadden's pseudo R-squared and the percent of cases predicted correctly",
    "pseudo_r2 <- 1 - model$deviance / model$null.deviance",
    ...(script.weight
      ? [
          "w <- weights(cases)",
          `correct <- (fitted(model) > 0.5) == (cases$variables$${y} == 1)`,
          "percent_correct <- 100 * weighted.mean(correct, w)",
        ]
      : [`percent_correct <- 100 * mean((fitted(model) > 0.5) == (d$${y} == 1))`]),
    "c(pseudo_r2 = pseudo_r2, percent_correct = percent_correct)",
  );
  script.step(
    "Predicted probabilities: move one predictor from its lowest to its highest value, holding the others at their means",
    "X <- model.matrix(model)",
    script.weight ? "at_means <- colSums(X * w) / sum(w)" : "at_means <- colMeans(X)",
    "term_of <- attr(X, \"assign\")  # which predictor each column of X belongs to",
    "is_category <- c(FALSE, attr(terms(model), \"term.labels\") %in% names(model$xlevels))[term_of + 1]",
    "probability <- function(column, value) {",
    "  x <- at_means",
    "  if (is_category[column]) x[term_of == term_of[column]] <- 0  # a category is compared with the reference category",
    "  x[column] <- value",
    "  plogis(sum(x * coef(model)))",
    "}",
    "changes <- t(sapply(2:ncol(X), function(column) {",
    "  c(from = probability(column, min(X[, column])), to = probability(column, max(X[, column])))",
    "}))",
    "rownames(changes) <- colnames(X)[-1]",
    "changes",
  );
}
