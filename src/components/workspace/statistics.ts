import type { ChiSquareTest, MeansTest } from "@/lib/stats/types";
import { df, num, pStatement } from "./format";

/** Test results in the form a paper would report them. */
export function chiSquareText(test: ChiSquareTest): string {
  return test.method === "rao-scott" && test.f !== undefined
    ? `F(${df(test.ndf ?? test.df)}, ${df(test.ddf ?? 0)}) = ${num(test.f)}, ${pStatement(test.p)}`
    : `χ²(${df(test.df)}) = ${num(test.chi2)}, ${pStatement(test.p)}`;
}

export function chiSquareName(test: ChiSquareTest): string {
  return test.method === "rao-scott" ? "Weighted chi-square test (Rao–Scott)" : "Chi-square test";
}

export function meansTestText(test: MeansTest): string {
  return test.method === "welch-t" || test.method === "svy-t"
    ? `t(${df(test.df)}) = ${num(test.statistic)}, ${pStatement(test.p)}`
    : `F(${df(test.df)}, ${df(test.df2 ?? 0)}) = ${num(test.statistic)}, ${pStatement(test.p)}`;
}

export function meansTestName(test: MeansTest): string {
  return {
    "welch-t": "Two-sample t test (Welch)",
    "anova-f": "One-way analysis of variance (ANOVA)",
    "svy-t": "Weighted two-sample t test",
    "svy-wald-f": "Weighted F test of equal means (Wald)",
  }[test.method];
}
