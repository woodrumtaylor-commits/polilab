export type AnalysisErrorCode =
  | "INVALID_SPEC" // malformed spec, unknown variable, same variable used twice, etc.
  | "WRONG_LEVEL" // e.g. mean of a nominal variable with more than two categories
  | "NO_DATA" // no valid cases after filters and missing-value handling
  | "CONSTANT" // a variable takes a single value among the valid cases
  | "TOO_MANY_CATEGORIES" // table or dummy set too large to compute or show
  | "SINGULAR" // predictors are perfectly collinear
  | "NOT_IMPLEMENTED";

/**
 * A problem with an analysis request that the user can fix.
 * `message` is written for students: say what is wrong and what to try instead.
 */
export class AnalysisError extends Error {
  readonly code: AnalysisErrorCode;

  constructor(code: AnalysisErrorCode, message: string) {
    super(message);
    this.name = "AnalysisError";
    this.code = code;
  }
}

export function isAnalysisError(error: unknown): error is AnalysisError {
  return error instanceof Error && error.name === "AnalysisError";
}
