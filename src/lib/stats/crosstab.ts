import type { Dataset } from "@/lib/data/dataset";
import { chiSquareUpperP, fUpperP } from "./distributions";
import { AnalysisError } from "./errors";
import { cholesky, symmetrize } from "./linalg";
import { pick, selectCases, smallSampleWarning, splitByIndex, type Cases } from "./sample";
import type { ChiSquareTest, CrosstabResult, CrosstabSpec, CrosstabTable, MarginTotal, ResultWarning } from "./types";
import { codeCategories, emptyCategoryWarning, requireVariable, smallGroupWarning, varRef, type Coded } from "./variables";

/** Largest (rows - 1) × (columns - 1) the design-based test is computed for. */
const MAX_TEST_DF = 700;

export function runCrosstab(dataset: Dataset, spec: CrosstabSpec): CrosstabResult {
  const row = requireVariable(dataset, spec.row);
  const col = requireVariable(dataset, spec.col);
  const control = spec.control ? requireVariable(dataset, spec.control) : undefined;
  requireDifferent([spec.row, spec.col, spec.control]);

  const names = [spec.row, spec.col, ...(spec.control ? [spec.control] : [])];
  const cases = selectCases(dataset, spec, names);
  const rowCoded = codeCategories(row, pick(dataset.column(spec.row), cases.rows));
  const colCoded = codeCategories(col, pick(dataset.column(spec.col), cases.rows));

  const table = buildTable(rowCoded, colCoded, cases, null);
  const result: CrosstabResult = {
    kind: "crosstab",
    spec,
    row: varRef(row),
    col: varRef(col),
    table,
    sample: cases.info,
    warnings: [
      ...smallSampleWarning(cases.n),
      ...emptyCategoryWarning(row, rowCoded.empty),
      ...emptyCategoryWarning(col, colCoded.empty),
    ],
  };

  const named: { name: string; table: CrosstabTable }[] = [];
  if (control) {
    const controlCoded = codeCategories(control, pick(dataset.column(spec.control!), cases.rows));
    const groups = splitByIndex(controlCoded.index, controlCoded.categories.length);
    result.control = varRef(control);
    result.layers = controlCoded.categories.map((category, i) => ({
      category,
      table: buildTable(rowCoded, colCoded, cases, groups[i]),
    }));
    result.warnings.push(...emptyCategoryWarning(control, controlCoded.empty));
    for (const layer of result.layers) named.push({ name: layer.category.label, table: layer.table });
  } else {
    named.push({ name: "", table });
  }
  result.warnings.push(...tableWarnings(named, table, cases.n));
  return result;
}

export function requireDifferent(names: (string | undefined)[]): void {
  const used = names.filter((name) => name);
  if (new Set(used).size !== used.length) {
    throw new AnalysisError("INVALID_SPEC", "The same variable is used twice. Choose a different variable for each role.");
  }
}

function tableWarnings(tables: { name: string; table: CrosstabTable }[], overall: CrosstabTable, n: number): ResultWarning[] {
  const warnings: ResultWarning[] = [];
  const small: string[] = [];
  if (n >= 30) {
    for (const { name, table } of tables) {
      table.colCats.forEach((category, j) => {
        if (table.colTotals[j].n < 30) small.push(name ? `${name}: ${category.label}` : category.label);
      });
    }
  }
  warnings.push(...smallGroupWarning(small, "column"));

  const sparse = tables.filter(({ table }) => table.cellsBelow5 > 0.2 * table.rowCats.length * table.colCats.length);
  if (sparse.length > 0) {
    const where = sparse[0].name ? ` (${sparse.map(({ name }) => name).join(", ")})` : "";
    warnings.push({
      code: "SMALL_EXPECTED_COUNTS",
      message: `More than 20% of the cells have an expected count below 5${where}, so the chi-square test may not be reliable. Combine categories or use more cases.`,
    });
  }
  const untested = tables.filter(({ table }) => !table.test && table.rowCats.length > 1 && table.colCats.length > 1);
  if (untested.length > 0) {
    const where = untested[0].name ? ` (${untested.map(({ name }) => name).join(", ")})` : "";
    warnings.push({
      code: "SMALL_EXPECTED_COUNTS",
      message: `Too many cells are empty${where} to compute a significance test. Combine categories or use variables with fewer categories.`,
    });
  }
  if (overall.colCats.length > 8 || overall.rowCats.length > 12) {
    warnings.push({
      code: "MANY_CATEGORIES",
      message: `This table has ${overall.rowCats.length} rows and ${overall.colCats.length} columns, which is hard to read. Variables with fewer categories usually make the pattern clearer.`,
    });
  }
  return warnings;
}

/** Builds one table from the selected cases (all of them when `selection` is null). */
function buildTable(rowCoded: Coded, colCoded: Coded, cases: Cases, selection: Int32Array | null): CrosstabTable {
  const allRows = rowCoded.categories.length;
  const allCols = colCoded.categories.length;
  const cellN = new Float64Array(allRows * allCols);
  const cellW = new Float64Array(allRows * allCols);
  const cellSquares = new Float64Array(allRows * allCols);
  const n = selection ? selection.length : cases.n;
  for (let s = 0; s < n; s++) {
    const i = selection ? selection[s] : s;
    const cell = rowCoded.index[i] * allCols + colCoded.index[i];
    const w = cases.weights ? cases.weights[i] : 1;
    cellN[cell]++;
    cellW[cell] += w;
    cellSquares[cell] += w * w;
  }

  // Within a layer, drop rows and columns that have no cases there.
  const keptRows: number[] = [];
  const keptCols: number[] = [];
  for (let r = 0; r < allRows; r++) {
    for (let c = 0; c < allCols; c++) if (cellN[r * allCols + c] > 0) { keptRows.push(r); break; }
  }
  for (let c = 0; c < allCols; c++) {
    for (let r = 0; r < allRows; r++) if (cellN[r * allCols + c] > 0) { keptCols.push(c); break; }
  }
  const grid = (source: Float64Array) => keptRows.map((r) => keptCols.map((c) => source[r * allCols + c]));
  const counts = grid(cellN);
  const raw = grid(cellW);
  const squares = grid(cellSquares);

  let sumW = 0;
  for (const line of raw) for (const w of line) sumW += w;
  const rescale = cases.weights ? n / sumW : 1;
  const weighted = raw.map((line) => line.map((w) => w * rescale));
  const rowSums = weighted.map((line) => line.reduce((a, b) => a + b, 0));
  const colSums = keptCols.map((_, c) => weighted.reduce((sum, line) => sum + line[c], 0));
  const margin = (count: number, weightedN: number): MarginTotal => ({ n: count, weightedN, percent: (100 * weightedN) / n });

  let chi2 = 0;
  let cellsBelow5 = 0;
  weighted.forEach((line, r) =>
    line.forEach((observed, c) => {
      const expected = (rowSums[r] * colSums[c]) / n;
      chi2 += (observed - expected) ** 2 / expected;
      if (expected < 5) cellsBelow5++;
    }),
  );
  const df = (keptRows.length - 1) * (keptCols.length - 1);
  let test: ChiSquareTest | null = null;
  if (df > 0) {
    test = cases.weights
      ? raoScottTest(chi2, df, raw, squares, sumW, n, cases.varianceScale)
      : { method: "pearson", chi2, df, p: chiSquareUpperP(chi2, df) };
  }

  return {
    rowCats: keptRows.map((r) => rowCoded.categories[r]),
    colCats: keptCols.map((c) => colCoded.categories[c]),
    counts,
    weightedCounts: weighted,
    colPercent: weighted.map((line) => line.map((value, c) => (100 * value) / colSums[c])),
    rowPercent: weighted.map((line, r) => line.map((value) => (100 * value) / rowSums[r])),
    totalPercent: weighted.map((line) => line.map((value) => (100 * value) / n)),
    rowTotals: counts.map((line, r) => margin(line.reduce((a, b) => a + b, 0), rowSums[r])),
    colTotals: keptCols.map((_, c) => margin(counts.reduce((sum, line) => sum + line[c], 0), colSums[c])),
    n,
    test,
    cramersV: test ? Math.sqrt(chi2 / (n * (Math.min(keptRows.length, keptCols.length) - 1))) : null,
    cellsBelow5,
  };
}

/** Orthonormal contrasts (Helmert) for a factor with k levels: k rows, k - 1 columns. */
function helmert(k: number): number[][] {
  return Array.from({ length: k }, (_, i) =>
    Array.from({ length: k - 1 }, (_, j) => {
      const norm = Math.sqrt((j + 1) * (j + 2));
      return i <= j ? 1 / norm : i === j + 1 ? -(j + 1) / norm : 0;
    }),
  );
}

/**
 * Rao–Scott second-order corrected test, as survey::svychisq(statistic = "F").
 *
 * With p the cell proportions, V their design covariance and C a basis of the interaction space:
 *   Delta = (C' D⁻¹ C / n)⁻¹ (C' D⁻¹ V D⁻¹ C),  D = diag(p)
 *   F = X² / tr(Delta) on d0 = tr(Delta)² / tr(Delta²) and d0 (n - 1) degrees of freedom.
 * The traces do not depend on which basis C is used. Returns null when empty cells make Delta undefined
 * (svychisq stops with a "singular" error in that case).
 */
function raoScottTest(
  chi2: number,
  df: number,
  cellW: number[][],
  cellSquares: number[][],
  sumW: number,
  n: number,
  varianceScale: number,
): ChiSquareTest | null {
  if (df > MAX_TEST_DF) return null;
  const rowContrasts = helmert(cellW.length);
  const colContrasts = helmert(cellW[0].length);
  const a = colContrasts[0].length;
  const denominator = new Float64Array(df * df);
  const numerator = new Float64Array(df * df);
  const u = new Float64Array(df);
  const v = new Float64Array(df);
  const contrast = new Float64Array(df);
  let totalS = 0;
  for (let r = 0; r < cellW.length; r++) {
    for (let c = 0; c < cellW[0].length; c++) {
      if (cellW[r][c] === 0) continue;
      const p = cellW[r][c] / sumW;
      const s = cellSquares[r][c] / (sumW * sumW);
      totalS += s;
      for (let i = 0; i < df; i++) {
        contrast[i] = rowContrasts[r][Math.floor(i / a)] * colContrasts[c][i % a];
        u[i] += contrast[i];
        v[i] += (contrast[i] * s) / p;
      }
      for (let i = 0; i < df; i++) {
        const value = contrast[i];
        if (value === 0) continue;
        for (let j = i; j < df; j++) {
          const product = value * contrast[j];
          denominator[i * df + j] += product / (p * n);
          numerator[i * df + j] += (product * s) / (p * p);
        }
      }
    }
  }
  for (let i = 0; i < df; i++) {
    for (let j = i; j < df; j++) {
      numerator[i * df + j] = varianceScale * (numerator[i * df + j] - u[i] * v[j] - v[i] * u[j] + totalS * u[i] * u[j]);
    }
  }
  symmetrize(numerator, df);
  const factor = cholesky(denominator, df, 1e-11);
  if ("dependentColumn" in factor) return null;

  // M = L⁻¹ N L⁻ᵀ is similar to Delta, so tr(Delta) = tr(M) and tr(Delta²) = sum of squares of M.
  const { lower, scale } = factor;
  const m = numerator;
  for (let i = 0; i < df; i++) for (let j = 0; j < df; j++) m[i * df + j] /= scale[i] * scale[j];
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < df; j++) {
      for (let i = 0; i < df; i++) {
        let sum = m[i * df + j];
        for (let k = 0; k < i; k++) sum -= lower[i * df + k] * m[k * df + j];
        m[i * df + j] = sum / lower[i * df + i];
      }
    }
    for (let i = 0; i < df; i++) {
      for (let j = 0; j < i; j++) {
        const swap = m[i * df + j];
        m[i * df + j] = m[j * df + i];
        m[j * df + i] = swap;
      }
    }
  }
  let trace = 0;
  let traceOfSquare = 0;
  for (let i = 0; i < df; i++) trace += m[i * df + i];
  for (let i = 0; i < df * df; i++) traceOfSquare += m[i] * m[i];
  if (!(trace > 0)) return null;

  const f = chi2 / trace;
  const ndf = (trace * trace) / traceOfSquare;
  const ddf = ndf * (n - 1);
  return { method: "rao-scott", chi2, df, f, ndf, ddf, p: fUpperP(f, ndf, ddf) };
}
