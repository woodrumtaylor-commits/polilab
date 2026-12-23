import type { Dataset } from "@/lib/data/dataset";
import type { Category, Coefficient, RegressionResult, VarRef } from "@/lib/stats/types";
import { engineCautions, ordinalCaution, practicalCaution, sampleCautions, thirdVariable } from "./cautions";
import { ALPHA, explainChance } from "./chance";
import { largerStep, outcomeWords, perStep, type Outcome } from "./effects";
import { isZeroOne, makeNames, measureOf, oneCategory, rangeOf, type Names } from "./names";
import { sharePhrase, size01 } from "./strength";
import { bold, capitalize, countWord, fixed, list, percent, percentPair, plainLabel, plural, pText, quoted, sensible, sentences, shortList } from "./text";
import type { Interpretation } from "./types";

/** At most this many predictors are described one by one. */
const MAX_DESCRIBED = 4;

interface Term extends Coefficient {
  ref: VarRef;
  significant: boolean;
}

interface Context {
  result: RegressionResult;
  dataset: Dataset;
  names: Names;
  terms: Term[];
  /** Terms whose estimates have run off to infinity. */
  broken: Term[];
  /** The term most clearly different from zero. */
  main: Term | null;
  single: boolean;
}

export function interpretRegression(result: RegressionResult, dataset: Dataset): Interpretation {
  const refs = result.spec.predictors.map(({ variable }): VarRef => {
    if (!dataset.hasVariable(variable)) return { name: variable, label: variable, level: "interval" };
    const { name, label, level } = dataset.variable(variable);
    return { name, label, level };
  });
  const names = makeNames(result, dataset, [result.outcome, ...refs]);
  const separated = result.warnings.some(({ code }) => code === "SEPARATION" || code === "NOT_CONVERGED");
  const all = result.coefficients
    .filter((c) => c.variable !== null)
    .map((c): Term => ({ ...c, ref: refs.find((ref) => ref.name === c.variable) ?? { name: c.variable!, label: c.label, level: "interval" }, significant: c.p < ALPHA }));
  const isBroken = (t: Term) =>
    !Number.isFinite(t.estimate) || !Number.isFinite(t.se) || !Number.isFinite(t.p) || (result.model === "logit" && separated && (Math.abs(t.estimate) > 7 || t.se > 50));
  const terms = all.filter((t) => !isBroken(t));
  const main = terms.reduce<Term | null>((best, t) => (!best || Math.abs(t.statistic) > Math.abs(best.statistic) ? t : best), null);
  const context: Context = { result, dataset, names, terms, broken: all.filter(isBroken), main, single: result.spec.predictors.length === 1 };
  const reading = result.model === "logit" ? readLogit(context) : readOls(context);
  return { ...reading, cautions: [...reading.cautions, ...commonCautions(context), ...sampleCautions(result, dataset, names)] };
}

/* ------------------------------------------------------------------- OLS */

/** "average Y is 28.3 degrees higher for Republicans than for Democrats". */
function olsClause(term: Term, outcome: Outcome, { dataset, names }: Context): string {
  const shift = outcome.shift(term.estimate);
  const link = term.estimate === 0 ? "from" : "than";
  if (term.category && term.reference) {
    return `${outcome.subject} is ${shift} for ${names.group(term.category, term.ref)} ${link === "than" ? "than for" : "compared with"} ${names.group(term.reference, term.ref)}`;
  }
  if (isZeroOne(term.ref, dataset)) {
    return `${outcome.subject} is ${shift} for ${names.group(oneCategory(term.ref, dataset), term.ref)} than for the other ${names.unit.many}`;
  }
  return `${perStep(term.ref, dataset, names)}, ${outcome.subject} is ${shift}`;
}

function readOls(context: Context): Interpretation {
  const { result, dataset, names, terms, main, single } = context;
  const y = names.variable(result.outcome);
  const outcome = outcomeWords(result.outcome, dataset, names);
  const { fit } = result;
  const anySignificant = terms.some((t) => t.significant);

  let headline: string;
  if (!main) headline = `This model does not give usable estimates of what predicts ${y}.`;
  else if (!anySignificant) headline = single && !main.category ? `There is no clear evidence that ${names.variable(main.ref)} predicts ${y}.` : single ? `There is no clear evidence that ${y} differs across the categories of ${names.variable(main.ref)}.` : `None of the predictors in this model is clearly related to ${y}.`;
  else headline = single ? `${olsClause(main, outcome, context)}.` : `Holding the other predictors constant, ${olsClause(main, outcome, context)}.`;

  const details: string[] = [];
  const reference = terms.find((t) => t.reference);
  const intro = single
    ? `Each coefficient is a predicted difference in ${y}${reference ? ` compared with the reference category, ${names.group(reference.reference!, reference.ref)}` : " for a one-unit difference in the predictor"}.`
    : `Each coefficient is a predicted difference in ${y} between ${names.unit.many} ${names.unit.survey ? "who" : "that"} differ on one predictor but are alike on the others. That is what **holding the other variables constant** means.`;
  const described = describePredictors(context, (t) => olsClause(t, outcome, context), (t) => `${outcome.shift(t.estimate)} for ${names.group(t.category!, t.ref)}`, outcome.subject);
  const faint = main && !anySignificant ? `The clearest estimate is that ${olsClause(main, outcome, context)}, but a difference like that could be due to chance.` : null;
  details.push(sentences(intro, ...described, faint));

  const step = main && !main.category && main.significant ? largerStep(main.ref, dataset) : null;
  const overallF = fit.fP != null && result.dfModel > 1 ? fit.fP : null;
  if (single && overallF !== null) {
    // One predictor with several categories: the F-test answers the question as a whole.
    details.push(
      sentences(
        "An F-test asks whether the categories, taken together, differ by more than chance would produce.",
        explainChance({ p: overallF, nothing: `no relationship between ${names.variable(terms[0]?.ref ?? result.outcome)} and ${y}`, pattern: "differences at least this large" }, names),
      ),
    );
  } else if (main) {
    details.push(
      sentences(
        step !== null && `The coefficient for ${names.variable(main.ref)} is for a single unit. ${capitalize(perStep(main.ref, dataset, names, step))}, it adds up to ${outcome.amount(main.estimate * step)}.`,
        result.dfModel > 1 && `Each coefficient has its own test. The clearest result is for ${termName(main, names)}.`,
        explainChance(
          { p: main.p, nothing: `${main.category ? `no difference in ${outcome.subject} between these two groups` : `no relationship between ${names.variable(main.ref)} and ${y}`}${single ? "" : " with the other predictors held constant"}`, pattern: "a coefficient at least this far from 0" },
          names,
        ),
      ),
    );
  }
  const unclear = notDistinguishable(context);
  if (unclear) details.push(unclear);

  if (fit.r2 != null) {
    details.push(
      sentences(
        `**R-squared** is ${bold(size01(fit.r2))}: ${single ? "the predictor accounts" : "together, the predictors account"} for ${sharePhrase(Math.max(0, fit.r2))} of the variation in ${y}. ${fit.r2 > 0.995 ? "" : "The rest reflects things that are not in the model."}`.trim(),
        overallF !== null && !single && `An overall F-test (${pText(overallF)}) ${overallF < ALPHA ? "finds that the predictors as a group do better than chance" : "finds no clear evidence that the predictors as a group do better than chance"}.`,
        interceptNote(context),
      ),
    );
  }

  const cautions: string[] = [];
  if (anySignificant && fit.r2 != null && fit.r2 < 0.01) {
    const text = practicalCaution(result.sample.nValid, `the model accounts for ${sharePhrase(Math.max(0, fit.r2))} of the variation in ${y}`, names);
    if (text) cautions.push(text);
  }
  if (outcome.share) {
    cautions.push(`${y} has only two values, 0 and 1. A linear regression still gives useful percentage-point differences, but it can predict shares below 0% or above 100%. A logistic regression avoids that.`);
  }
  return { headline, details, cautions };
}

function interceptNote({ result, dataset, names, terms }: Context): string | null {
  const intercept = result.coefficients.find((c) => c.variable === null);
  if (!intercept || !Number.isFinite(intercept.estimate)) return null;
  const numeric = terms.filter((t) => !t.category);
  const outcome = isZeroOne(result.outcome, dataset) ? `${sensible(100 * intercept.estimate)}%` : measureOf(result.outcome, dataset).value(sensible(intercept.estimate));
  const conditions = [
    ...(numeric.length ? [`${numeric.length === 1 ? names.variable(numeric[0].ref) : "every numeric predictor"} is 0`] : []),
    ...(terms.some((t) => t.category) ? ["every category predictor is at its reference category"] : []),
  ];
  if (conditions.length === 0) return null;
  const only = result.spec.predictors.length === 1 ? terms.find((t) => t.reference) : undefined;
  if (only) return `The intercept, ${outcome}, is the average for ${names.group(only.reference!, only.ref)}.`.replace("the average", isZeroOne(result.outcome, dataset) ? "the share" : "the average");
  const impossible = numeric.find((t) => (rangeOf(t.ref, dataset)?.min ?? 0) > 0);
  return `The intercept, ${outcome}, is the prediction when ${list(conditions)}.${impossible ? ` No one here has a 0 on ${names.variable(impossible.ref)}, so it has no real-life meaning on its own.`.replace("No one", names.unit.survey ? "No one" : `No ${names.unit.one}`) : ""}`;
}

/* ----------------------------------------------------------------- logit */

/** "3.2 times as high", "4% higher", "38% lower". */
function oddsWords(ratio: number): string {
  if (ratio >= 1.995) return `${ratio >= 100 ? "more than 100" : fixed(ratio, ratio >= 10 ? 0 : 1)} times as high`;
  const change = 100 * Math.abs(ratio - 1);
  if (change < 1e-6) return "no different";
  if (ratio < 0.01) return "more than 99% lower";
  const text = change < 0.1 ? "less than 0.1" : fixed(change, change < 9.95 ? 1 : 0);
  return `${text}% ${ratio > 1 ? "higher" : "lower"}`;
}

const ratioText = (ratio: number) => (ratio > 1000 ? "over 1,000" : ratio < 0.001 ? "under 0.001" : Math.abs(ratio - 1) < 0.095 && Math.abs(ratio - 1) > 1e-9 ? fixed(ratio, 3) : fixed(ratio, ratio < 0.1 ? 3 : 2));

function oddsClause(term: Term, { dataset, names }: Context): string {
  const ratio = term.oddsRatio ?? Math.exp(term.estimate);
  const words = `the odds are ${oddsWords(ratio)}`;
  const link = ratio >= 1.995 ? "as" : "than";
  const tail = `(odds ratio ${ratioText(ratio)})`;
  if (term.category && term.reference) return `${words} for ${names.group(term.category, term.ref)} ${link} for ${names.group(term.reference, term.ref)} ${tail}`;
  if (isZeroOne(term.ref, dataset)) return `${words} for ${names.group(oneCategory(term.ref, dataset), term.ref)} ${link} for the other ${names.unit.many} ${tail}`;
  return `${perStep(term.ref, dataset, names)}, ${words} ${tail}`;
}

/** How the predicted probability of the event differs across one predictor, others held at their averages. */
interface ProbabilityContrast {
  /** Completes "the predicted probability that a person voted ...". */
  clause: string;
  /** Size of the difference, in percentage points. */
  size: number;
  gapText: string;
  /** The predictor has three or more categories, which the results table compares differently. */
}


/**
 * Predicted probability for every category of one categorical predictor (reference included), with the other
 * predictors at their averages. The engine reports each category against the reference category, so the
 * reference's probability is `probabilityFrom` of any of them and each category's is its own `probabilityTo`.
 */
export function groupProbabilities(result: RegressionResult, variable: string): { category: Category; probability: number }[] | null {
  const own = result.coefficients.filter((c) => c.variable === variable && c.category && c.reference);
  if (own.length === 0) return null;
  const changes = own.map((c) => result.predictedChanges?.find(({ term }) => term === c.term));
  if (!changes.every((change) => change !== undefined)) return null;
  const groups = [
    { category: own[0].reference!, probability: changes[0]!.probabilityFrom },
    ...own.map((c, i) => ({ category: c.category!, probability: changes[i]!.probabilityTo })),
  ];
  return groups.every(({ probability }) => Number.isFinite(probability)) ? groups : null;
}

function probabilityContrast(term: Term, context: Context): ProbabilityContrast | null {
  const { result, dataset, names, terms } = context;
  if (term.category) {
    const clear = terms.filter((t) => t.variable === term.variable && t.significant).map((t) => t.category!.code);
    const groups = groupProbabilities(result, term.variable!)?.filter(({ category }) => category.code === term.reference!.code || clear.includes(category.code));
    if (!groups || groups.length < 2) return null;
    const sorted = [...groups].sort((a, b) => b.probability - a.probability);
    const [high, low] = [sorted[0], sorted[sorted.length - 1]];
    const pair = percentPair(100 * high.probability, 100 * low.probability);
    return {
      clause: `is ${bold(pair.a)} for ${names.group(high.category, term.ref)} and ${bold(pair.b)} for ${names.group(low.category, term.ref)}`,
      size: 100 * (high.probability - low.probability),
      gapText: pair.gapText,
    };
  }
  const change = result.predictedChanges?.find((c) => c.term === term.term);
  if (!change || !Number.isFinite(change.probabilityFrom) || !Number.isFinite(change.probabilityTo)) return null;
  const [from, to] = [100 * change.probabilityFrom, 100 * change.probabilityTo];
  const pair = percentPair(to, from);
  const label = (text: string) => (dataset.hasVariable(term.ref.name) && dataset.variable(term.ref.name).values?.length ? quoted(text) : text);
  return {
    clause: `${to >= from ? "rises" : "falls"} from ${bold(pair.b)} to ${bold(pair.a)} as ${names.variable(term.ref)} goes from its lowest value (${label(change.fromLabel)}) to its highest (${label(change.toLabel)})`,
    size: Math.abs(to - from),
    gapText: pair.gapText,
  };
}

function readLogit(context: Context): Interpretation {
  const { result, dataset, names, terms, broken, main, single } = context;
  const { fit } = result;
  const y = names.variable(result.outcome);
  const codes = result.event?.codes ?? [1];
  const label = result.event?.label ?? oneCategory(result.outcome, dataset).label;
  const did =
    codes.length === 1
      ? names.did({ code: codes[0], label }, result.outcome).replace(/^were men$/, "was a man").replace(/^were women$/, "was a woman").replace(/^were (Democrat|Republican|Independent)s$/, (_, one: string) => `was ${one === "Independent" ? "an" : "a"} ${one}`).replace(/^were/, "was")
      : `was in one of the chosen categories of ${y} (${plainLabel(label)})`;
  const one = `a ${names.unit.one}`;
  const significant = terms.filter((t) => t.significant);
  const contrasts = [...new Map(significant.map((t) => [t.variable, t])).values()]
    .map((t) => probabilityContrast(t, context))
    .filter((c): c is ProbabilityContrast => c !== null)
    .sort((a, b) => b.size - a.size);
  const held = single ? "" : "holding the other predictors at their averages, ";
  const probability = `the predicted probability that ${one} ${did}`;

  let headline: string;
  if (!main || (broken.length > 0 && significant.length === 0)) headline = `This model does not give usable estimates of who ${did}.`;
  else if (significant.length === 0) headline = single ? `There is no clear evidence that ${names.variable(main.ref)} predicts who ${did}.` : `None of the predictors in this model is clearly related to who ${did}.`;
  else if (contrasts.length > 0) headline = `${held}${probability} ${contrasts[0].clause}.`;
  else headline = `${single ? "" : "Holding the other predictors constant, "}${oddsClause(main, context).replace("the odds", `the odds that ${one} ${did}`)}.`;

  const details: string[] = [];
  details.push(
    `This model predicts who ${did}. Its results are **odds ratios**. The odds are the chance that something happens divided by the chance that it does not, so a 75% chance is odds of 3 to 1. An odds ratio above 1 means higher odds, below 1 means lower odds, and 1 means no difference.`,
  );
  const described = describePredictors(
    context,
    (t) => oddsClause(t, context),
    (t) => `${oddsWords(t.oddsRatio ?? Math.exp(t.estimate))} for ${names.group(t.category!, t.ref)} (odds ratio ${ratioText(t.oddsRatio ?? Math.exp(t.estimate))})`,
    "the odds",
    "are",
  );
  if (main && significant.length === 0) details.push(`The clearest estimate is that ${oddsClause(main, context)}, but a difference like that could be due to chance.`);
  if (described.length > 0) details.push(sentences(!single && "These comparisons hold the other predictors constant.", ...described));

  const shown = contrasts.slice(0, 2);
  if (shown.length > 0) {
    details.push(
      sentences(
        "Probabilities are easier to picture than odds.",
        ...shown.map((c, i) => `${i === 0 ? `${held}${probability}` : "it"} ${c.clause}, a difference of ${c.gapText}.`),
      ),
    );
  }

  if (main) {
    details.push(
      sentences(
        result.dfModel > 1 && `Each coefficient has its own test. The clearest result is for ${termName(main, names)}.`,
        explainChance(
          {
            p: main.p,
            nothing: `${main.category ? "no difference in the odds between these two groups" : `no relationship between ${names.variable(main.ref)} and this outcome`}${single ? "" : " with the other predictors held constant"}`,
            pattern: "a coefficient at least this far from 0",
          },
          names,
        ),
        notDistinguishable(context),
      ),
    );
  }
  const fitText = classification(context);
  if (fitText) details.push(fitText);

  const cautions: string[] = [];
  if (significant.length > 0) cautions.push("Odds are not probabilities. Odds that are twice as high do not mean that something is twice as likely, so use the predicted probabilities when you describe the size of an effect.");
  if (significant.length > 0 && fit.pseudoR2 != null && fit.pseudoR2 < 0.01) {
    const text = practicalCaution(result.sample.nValid, contrasts[0] ? `the largest difference in predicted probability is ${contrasts[0].gapText}` : "the predictors barely improve the model's predictions", names);
    if (text) cautions.push(text);
  }
  return { headline, details, cautions };
}

/** The share of the more common outcome, recovered from the null deviance (-2 n [s ln s + (1 - s) ln(1 - s)]). */
export function majorityShare(nullDeviance: number, n: number): number | null {
  const target = nullDeviance / (2 * n);
  if (!(target > 0) || target > Math.LN2 + 1e-9) return null;
  let [low, high] = [0.5, 1 - 1e-12];
  for (let i = 0; i < 60; i++) {
    const s = (low + high) / 2;
    if (-(s * Math.log(s) + (1 - s) * Math.log(1 - s)) > target) low = s;
    else high = s;
  }
  return (low + high) / 2;
}

function classification({ result, names }: Context): string | null {
  const { percentCorrect, nullDeviance, pseudoR2 } = result.fit;
  if (percentCorrect == null) return null;
  const majority = nullDeviance != null ? majorityShare(nullDeviance, result.sample.nValid) : null;
  let comparison: string | null = null;
  if (majority !== null) {
    const pair = percentPair(percentCorrect, 100 * majority);
    const gain = percentCorrect - 100 * majority;
    comparison =
      pair.gap === 0 || Math.abs(gain) < 0.5
        ? `That is no real improvement: guessing the more common outcome for everyone would be right ${percent(100 * majority)} of the time.`
        : gain < 0
          ? `Guessing the more common outcome for everyone would do better, at ${pair.b}.`
          : `Guessing the more common outcome for everyone would be right ${pair.b} of the time, so the predictors add ${pair.gapText}.`;
  }
  const own = majority === null ? percent(percentCorrect) : percentPair(percentCorrect, 100 * majority).a;
  return sentences(
    `If the model predicts whichever outcome it finds more likely, it is right for ${bold(own)} of ${names.unit.many}.`,
    comparison,
    pseudoR2 != null && Number.isFinite(pseudoR2) && `McFadden's pseudo R-squared is ${size01(pseudoR2)}. It runs from 0 upward and higher is better, but it is not a percentage of variation explained.`,
  );
}

/* ---------------------------------------------------------------- shared */

const termName = (term: Term, names: Names) =>
  term.category && term.reference ? `${names.group(term.category, term.ref)} compared with ${names.group(term.reference, term.ref)}` : names.variable(term.ref);

/** One sentence per predictor with at least one clear coefficient. */
function describePredictors(context: Context, clause: (t: Term) => string, short: (t: Term) => string, subject: string, verb = "is"): string[] {
  const { terms, names, result } = context;
  const order = [...new Set(terms.map((t) => t.ref.name))];
  const clear = order.filter((name) => terms.some((t) => t.ref.name === name && t.significant));
  const clearest = (name: string) => Math.max(...terms.filter((t) => t.ref.name === name).map((t) => Math.abs(t.statistic)));
  const shown = [...clear].sort((a, b) => clearest(b) - clearest(a)).slice(0, MAX_DESCRIBED);
  const out = clear
    .filter((name) => shown.includes(name))
    .map((name) => {
      const own = terms.filter((t) => t.ref.name === name && t.significant).sort((a, b) => Math.abs(b.estimate) - Math.abs(a.estimate));
      const dummies = result.coefficients.filter((c) => c.variable === name).length;
      if (!own[0].category || own.length === 1) return `${clause(own[0])}.`;
      const listed = own.slice(0, 3);
      const more = own.length - listed.length;
      return `Compared with ${names.group(own[0].reference!, own[0].ref)}, the reference category, ${subject} ${verb} ${list(listed.map(short))}.${more > 0 ? ` In all, ${countWord(own.length)} of the ${countWord(dummies)} other categories of ${names.variable(own[0].ref)} differ clearly from it.` : ""}`;
    });
  const hidden = clear.filter((name) => !shown.includes(name)).map((name) => names.variable(terms.find((t) => t.ref.name === name)!.ref));
  if (hidden.length > 0) out.push(`${shortList(hidden)} ${hidden.length === 1 ? "also has a coefficient" : "also have coefficients"} clearly different from 0.`);
  return out;
}

/** Predictors and categories whose coefficients could be chance. Null when there are none, or when the headline already says so. */
function notDistinguishable({ terms, names, single }: Context): string | null {
  const unclear = terms.filter((t) => !t.significant);
  if (unclear.length === 0 || (single && unclear.length === terms.length)) return null;
  const whole: string[] = [];
  const partial: string[] = [];
  for (const name of new Set(unclear.map((t) => t.ref.name))) {
    const own = terms.filter((t) => t.ref.name === name);
    const weak = own.filter((t) => !t.significant);
    if (weak.length === own.length) whole.push(names.variable(own[0].ref));
    else partial.push(`${shortList(weak.map((t) => names.group(t.category ?? { code: 0, label: t.label }, t.ref)), 3)} cannot be told apart from ${names.group(own[0].reference ?? { code: 0, label: "0" }, own[0].ref)}`);
  }
  return sentences(
    whole.length > 0 && `The ${whole.length === 1 ? "estimate" : "estimates"} for ${shortList(whole)} cannot be told apart from 0.`,
    ...partial.map((text) => `${text}.`),
    `That is a lack of clear evidence for ${unclear.length === 1 ? "a difference" : "these differences"}, not proof that there is none.`,
  );
}

function commonCautions(context: Context): string[] {
  const { result, dataset, names, terms, broken } = context;
  const cautions = engineCautions(result, names, ["ORDINAL_AS_NUMERIC"]);
  if (broken.length > 0) cautions.push(`The estimates for ${shortList(broken.map((t) => termName(t, names)))} are too extreme to interpret and are left out of this reading.`);
  if (result.warnings.some(({ code }) => code === "ORDINAL_AS_NUMERIC")) {
    const ordinal = [
      ...(result.model === "ols" && result.outcome.level === "ordinal" ? [names.variable(result.outcome)] : []),
      ...terms.filter((t) => !t.category && t.ref.level === "ordinal").map((t) => names.variable(t.ref)),
    ];
    const text = ordinalCaution(ordinal);
    if (text) cautions.push(text);
  }
  const borderline = terms.filter((t) => t.significant && t.p >= 0.01).length;
  if (terms.length >= 10 && borderline > 0) {
    cautions.push(`With ${terms.length} coefficients, one or two would be expected to pass the .05 cutoff by luck alone. Be careful with results whose p-value is not far below .05.`.replace("one or two", terms.length < 30 ? "one or so" : "several"));
  }
  const perCategory = result.sample.nValid / Math.max(1, result.dfModel);
  if (perCategory < 10) cautions.push(`${plural(result.sample.nValid, names.unit.one, names.unit.many)} is a small number for ${plural(result.dfModel, "coefficient")}. The estimates may not hold up in another sample.`);
  if (terms.some((t) => t.significant)) {
    const third = thirdVariable(result, dataset);
    cautions.push(
      `${bold("A regression does not prove a cause.")} It holds constant only the predictors you put in. Something left out${third ? `, such as ${names.variable(third)},` : ""} could account for some or all of these patterns.`,
    );
  }
  return cautions;
}
