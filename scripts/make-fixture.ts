/**
 * Builds the small synthetic survey used by unit tests and the R parity checks:
 *   tests/fixtures/mini/meta.json, data.bin.gz, mini.csv
 * Deterministic (fixed seed). The data are made up; only the structure mimics an election survey.
 *
 *   npm run fixture:build
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { datasetToCsv } from "../src/lib/data/csv";
import { loadDatasetFromDir } from "../src/lib/data/load-node";
import type { VariableMeta } from "../src/lib/data/types";
import { writeDatasetPackage, type ColumnData } from "./lib/package-writer";

const N = 1500;
const OUT = path.join(__dirname, "..", "tests", "fixtures", "mini");

// mulberry32
function makeRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = makeRandom(20241105);
const normal = () => {
  const u = Math.max(random(), 1e-12);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
};
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const pick = (probabilities: number[]) => {
  const u = random();
  let cumulative = 0;
  for (let i = 0; i < probabilities.length; i++) {
    cumulative += probabilities[i];
    if (u < cumulative) return i;
  }
  return probabilities.length - 1;
};
const logistic = (x: number) => 1 / (1 + Math.exp(-x));

const col = (fill = NaN) => new Float64Array(N).fill(fill);
const party = col(), ideo5 = col(), approve = col(), gender = col(), region = col(), educ = col();
const age = col(), gunsIndex = col(), therm = col(), turnout = col(), voteRep = col();
const weightPre = col(), weightPost = col();

for (let i = 0; i < N; i++) {
  const latent = normal(); // higher = more conservative
  gender[i] = random() < 0.52 ? 2 : 1;
  region[i] = 1 + pick([0.18, 0.21, 0.38, 0.23]);
  educ[i] = 1 + pick([0.3, 0.3, 0.25, 0.15]);
  age[i] = Math.round(clamp(47 + 17 * normal() + 3 * latent, 18, 90));

  const partyScore = latent + 0.5 * normal() - (gender[i] === 2 ? 0.25 : 0);
  party[i] = partyScore < -0.35 ? 1 : partyScore > 0.35 ? 2 : 3;
  ideo5[i] = clamp(Math.round(3 + 1.1 * latent + 0.6 * normal()), 1, 5);
  approve[i] = clamp(Math.round(2.5 - 1.0 * latent + 0.7 * normal()), 1, 4);
  gunsIndex[i] = clamp(Math.round(2.6 - 1.2 * latent + 0.9 * normal() + (gender[i] === 2 ? 0.3 : 0)), 0, 5);

  const inPost = random() < 0.85;
  weightPre[i] = clamp(Math.exp(0.45 * normal() - 0.1 + (educ[i] === 1 ? 0.25 : 0)), 0.1, 6);
  if (inPost) {
    weightPost[i] = clamp(weightPre[i] * Math.exp(0.2 * normal()), 0.1, 7);
    therm[i] = clamp(50 + 22 * latent + 14 * normal(), 0, 100);
    turnout[i] = random() < logistic(0.4 + 0.035 * (age[i] - 47) + 0.35 * (educ[i] - 2)) ? 1 : 0;
    if (turnout[i] === 1) voteRep[i] = random() < logistic(2.2 * latent + 0.4 * (gender[i] === 1 ? 1 : 0) - 0.2) ? 1 : 0;
  }

  // item non-response
  if (random() < 0.04) ideo5[i] = NaN;
  if (random() < 0.03) approve[i] = NaN;
  if (random() < 0.06) gunsIndex[i] = NaN;
  if (random() < 0.02) educ[i] = NaN;
  if (inPost && random() < 0.05) therm[i] = NaN;
}

const validN = (values: Float64Array) => values.reduce((count, value) => count + (Number.isNaN(value) ? 0 : 1), 0);

const variables: (Omit<VariableMeta, "validN"> & { data: Float64Array })[] = [
  {
    name: "party", label: "Party identification", question: "Generally speaking, do you think of yourself as a ...?",
    level: "nominal", topic: "party", wave: "pre", storage: "u8", data: party,
    values: [
      { code: 1, label: "Democrat", tone: "dem" },
      { code: 2, label: "Republican", tone: "rep" },
      { code: 3, label: "Independent", tone: "ind" },
    ],
  },
  {
    name: "ideo5", label: "Ideology (5-point)", level: "ordinal", topic: "party", wave: "pre", storage: "u8", data: ideo5,
    values: [
      { code: 1, label: "Very liberal" }, { code: 2, label: "Liberal" }, { code: 3, label: "Moderate" },
      { code: 4, label: "Conservative" }, { code: 5, label: "Very conservative" },
    ],
  },
  {
    name: "approve", label: "Presidential approval", level: "ordinal", topic: "evaluations", wave: "pre", storage: "u8", data: approve,
    values: [
      { code: 1, label: "Strongly disapprove" }, { code: 2, label: "Somewhat disapprove" },
      { code: 3, label: "Somewhat approve" }, { code: 4, label: "Strongly approve" },
    ],
  },
  {
    name: "gender", label: "Gender", level: "nominal", topic: "demographics", wave: "pre", storage: "u8", data: gender,
    values: [{ code: 1, label: "Man" }, { code: 2, label: "Woman" }],
  },
  {
    name: "region", label: "Census region", level: "nominal", topic: "demographics", wave: "pre", storage: "u8", data: region,
    values: [{ code: 1, label: "Northeast" }, { code: 2, label: "Midwest" }, { code: 3, label: "South" }, { code: 4, label: "West" }],
  },
  {
    name: "educ", label: "Education", level: "ordinal", topic: "demographics", wave: "pre", storage: "u8", data: educ,
    values: [
      { code: 1, label: "High school or less" }, { code: 2, label: "Some college" },
      { code: 3, label: "Bachelor's degree" }, { code: 4, label: "Postgraduate" },
    ],
  },
  { name: "age", label: "Age", level: "interval", topic: "demographics", wave: "pre", storage: "u8", data: age, min: 18, max: 90, unit: "years" },
  {
    name: "guns_index", label: "Gun control measures supported (0-5)", level: "interval", topic: "issues", wave: "pre",
    storage: "u8", data: gunsIndex, min: 0, max: 5, note: "Synthetic additive index.",
  },
  {
    name: "therm", label: "Feeling thermometer: Republican candidate", level: "interval", topic: "evaluations", wave: "post",
    storage: "f32", data: therm, min: 0, max: 100, unit: "degrees",
  },
  {
    name: "turnout", label: "Voted in the election", level: "nominal", topic: "vote", wave: "post", storage: "u8", data: turnout,
    values: [{ code: 0, label: "Did not vote" }, { code: 1, label: "Voted" }],
  },
  {
    name: "vote_rep", label: "Presidential vote (two-party)", level: "nominal", topic: "vote", wave: "post", storage: "u8", data: voteRep,
    values: [{ code: 0, label: "Democratic candidate", tone: "dem" }, { code: 1, label: "Republican candidate", tone: "rep" }],
    note: "Voters for the two major-party candidates only.",
  },
];

// f32 columns must hold exactly what the file stores, so tests and R see identical numbers.
for (const variable of variables) {
  if (variable.storage === "f32") variable.data.forEach((value, i) => (variable.data[i] = Math.fround(value)));
}

const columns: ColumnData[] = [
  ...variables.map((v) => ({ name: v.name, storage: v.storage, values: v.data })),
  { name: "weight_pre", storage: "f64" as const, values: weightPre },
  { name: "weight_post", storage: "f64" as const, values: weightPost },
];

writeDatasetPackage(
  OUT,
  {
    formatVersion: 1,
    id: "mini",
    title: "Mini synthetic election survey (test fixture)",
    shortTitle: "Mini survey",
    description: "Made-up data with the structure of an election survey. For tests only.",
    citation: "Synthetic data generated by scripts/make-fixture.ts.",
    sourceUrl: "",
    license: "CC0",
    n: N,
    rowLabels: null,
    weights: [
      { name: "weight_pre", label: "Pre-election weight", role: "default" },
      { name: "weight_post", label: "Post-election weight", role: "post" },
    ],
    topics: [
      { id: "demographics", label: "Demographics" },
      { id: "party", label: "Party and ideology" },
      { id: "vote", label: "Vote choice" },
      { id: "evaluations", label: "Evaluations" },
      { id: "issues", label: "Issues" },
    ],
    variables: variables.map(({ data, ...meta }) => ({ ...meta, validN: validN(data) })),
  },
  columns,
);

const dataset = loadDatasetFromDir(OUT);
writeFileSync(path.join(OUT, "mini.csv"), datasetToCsv(dataset));
console.log(`Wrote ${OUT}: ${dataset.n} rows, ${dataset.meta.variables.length} variables`);
