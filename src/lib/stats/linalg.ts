/** Small dense linear algebra for symmetric positive definite systems. Matrices are row-major, p × p. */

export interface Cholesky {
  p: number;
  /** Lower triangle of the factor of the matrix after scaling it to a unit diagonal. */
  lower: Float64Array;
  /** Square roots of the original diagonal. */
  scale: Float64Array;
}

/**
 * Cholesky factor of a symmetric matrix (upper triangle is read).
 * Returns the index of the first column that is a linear combination of the ones before it
 * when 1 - R² of that column falls below `tolerance`.
 */
export function cholesky(matrix: Float64Array, p: number, tolerance: number): Cholesky | { dependentColumn: number } {
  const scale = new Float64Array(p);
  for (let j = 0; j < p; j++) {
    const diagonal = matrix[j * p + j];
    if (!(diagonal > 0) || diagonal === Infinity) return { dependentColumn: j };
    scale[j] = Math.sqrt(diagonal);
  }
  const lower = new Float64Array(p * p);
  for (let j = 0; j < p; j++) {
    for (let i = j; i < p; i++) {
      let sum = i === j ? 1 : matrix[j * p + i] / (scale[i] * scale[j]);
      for (let k = 0; k < j; k++) sum -= lower[i * p + k] * lower[j * p + k];
      if (i === j) {
        if (!(sum > tolerance)) return { dependentColumn: j };
        lower[j * p + j] = Math.sqrt(sum);
      } else {
        lower[i * p + j] = sum / lower[j * p + j];
      }
    }
  }
  return { p, lower, scale };
}

export function solveCholesky({ p, lower, scale }: Cholesky, rhs: Float64Array): Float64Array {
  const x = new Float64Array(p);
  for (let i = 0; i < p; i++) {
    let sum = rhs[i] / scale[i];
    for (let k = 0; k < i; k++) sum -= lower[i * p + k] * x[k];
    x[i] = sum / lower[i * p + i];
  }
  for (let i = p - 1; i >= 0; i--) {
    let sum = x[i];
    for (let k = i + 1; k < p; k++) sum -= lower[k * p + i] * x[k];
    x[i] = sum / lower[i * p + i];
  }
  for (let i = 0; i < p; i++) x[i] /= scale[i];
  return x;
}

export function invertCholesky(factor: Cholesky): Float64Array {
  const { p } = factor;
  const inverse = new Float64Array(p * p);
  const unit = new Float64Array(p);
  for (let j = 0; j < p; j++) {
    unit.fill(0);
    unit[j] = 1;
    const column = solveCholesky(factor, unit);
    for (let i = 0; i < p; i++) inverse[i * p + j] = column[i];
  }
  return inverse;
}

/** A · B · Aᵀ for square matrices; `b` must be a full (not just upper-triangular) matrix. */
export function sandwich(a: Float64Array, b: Float64Array, p: number): Float64Array {
  const ab = new Float64Array(p * p);
  for (let i = 0; i < p; i++) {
    for (let k = 0; k < p; k++) {
      const value = a[i * p + k];
      if (value === 0) continue;
      for (let j = 0; j < p; j++) ab[i * p + j] += value * b[k * p + j];
    }
  }
  const out = new Float64Array(p * p);
  for (let i = 0; i < p; i++) {
    for (let j = i; j < p; j++) {
      let sum = 0;
      for (let k = 0; k < p; k++) sum += ab[i * p + k] * a[j * p + k];
      out[i * p + j] = sum;
      out[j * p + i] = sum;
    }
  }
  return out;
}

/** Copies the upper triangle into the lower one, in place. */
export function symmetrize(matrix: Float64Array, p: number): Float64Array {
  for (let i = 0; i < p; i++) for (let j = 0; j < i; j++) matrix[i * p + j] = matrix[j * p + i];
  return matrix;
}
