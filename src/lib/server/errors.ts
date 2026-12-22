import "server-only";

export type AppErrorCode =
  | "unauthenticated"
  | "forbidden"
  /** Also used when a record exists but belongs to someone else, so its existence is not revealed. */
  | "not_found"
  | "invalid"
  | "conflict"
  | "rate_limited";

/** An expected failure whose message is written for the person using the app. */
export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const notFoundError = (what: string) => new AppError("not_found", `We could not find that ${what}.`);

/** True when a write failed because a unique value (e-mail, join code) is already taken. */
export function isUniqueViolation(error: unknown): boolean {
  for (let e = error; e instanceof Error; e = e.cause) {
    if (/UNIQUE constraint failed/i.test(e.message)) return true;
  }
  return false;
}
