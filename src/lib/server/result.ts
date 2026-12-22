/** What every server action returns. `error` is a sentence to show to the user. Safe to import in client components. */
export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

/** State of the account forms (useActionState). `values` refills the form after an error; it never holds a password. */
export type FormState =
  | null
  | { ok: true; message?: string }
  | { ok: false; error: string; values?: { name?: string; email?: string } };
