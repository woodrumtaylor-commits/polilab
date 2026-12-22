import type { CorrelationSpec } from "@/lib/stats/types";
import { rName, type Script } from "./script";

export function correlationCode(script: Script, spec: CorrelationSpec): void {
  script.prepare([spec.x, spec.y], []);
  const x = rName(spec.x);
  const y = rName(spec.y);
  if (script.weight) {
    script.step(
      "Weighted correlation: from the design-based variances and covariance",
      `covariance <- as.matrix(svyvar(~ ${x} + ${y}, cases))`,
      "r <- cov2cor(covariance)[1, 2]",
      "c(r = r, r_squared = r^2)",
    );
    script.step(
      `Best-fitting line. The t test on the slope of ${spec.x} tests whether the correlation is zero.`,
      `line <- svyglm(${y} ~ ${x}, design = cases)`,
      "summary(line)",
    );
    return;
  }
  script.step(
    "Pearson correlation, with a test that the true correlation is zero",
    `test <- cor.test(d$${x}, d$${y})`,
    "test",
    "r <- unname(test$estimate)",
    "r^2  # share of the variation the two variables have in common",
  );
  script.step("Best-fitting (least-squares) line", `line <- lm(${y} ~ ${x}, data = d)`, "summary(line)");
}
