import type { ActionResult } from "@/lib/server/result";

/**
 * Runs a server action and turns a failed request (no connection, server restarting) into an ordinary error result.
 * Without this the error would replace the whole page, and with it everything the instructor had typed.
 */
export async function callAction<T extends object>(run: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await run();
  } catch (error) {
    console.error(error);
    return { ok: false, error: "We could not reach the server, so this may not have been saved. Check your connection and try again." };
  }
}
