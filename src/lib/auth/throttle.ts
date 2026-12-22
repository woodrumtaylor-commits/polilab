import "server-only";
import { inArray, lt, sql } from "drizzle-orm";
import type { DB } from "@/lib/db/client";
import { loginAttempts } from "@/lib/db/schema";

/**
 * Slows down password guessing. Failures are counted in fixed 15-minute windows per:
 *  - e-mail + network address (one person mistyping, or one attacker on one account),
 *  - e-mail (an attacker changing addresses; the limit is higher so that a stranger cannot
 *    easily lock a student out of their own account),
 *  - address (one attacker trying many accounts; high, because a whole classroom shares one address).
 */
export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_LIMITS = { emailAndAddress: 8, email: 40, address: 200 };

function limitsFor(email: string, address: string): { key: string; limit: number }[] {
  return [
    { key: `ea:${email}|${address}`, limit: LOGIN_LIMITS.emailAndAddress },
    { key: `e:${email}`, limit: LOGIN_LIMITS.email },
    { key: `a:${address}`, limit: LOGIN_LIMITS.address },
  ];
}

/**
 * Counts this attempt before the password is checked (so parallel requests cannot slip through)
 * and says whether it may proceed. Call `forgiveAttempt` when the password turns out to be right.
 */
export async function registerAttempt(db: DB, email: string, address: string, now = new Date()): Promise<boolean> {
  const windowStart = new Date(now.getTime() - LOGIN_WINDOW_MS);
  const entries = limitsFor(email, address);
  const [, ...counted] = await db.batch([
    db.delete(loginAttempts).where(lt(loginAttempts.windowStartedAt, windowStart)),
    ...entries.map(({ key }) =>
      db
        .insert(loginAttempts)
        .values({ key, count: 1, windowStartedAt: now })
        .onConflictDoUpdate({ target: loginAttempts.key, set: { count: sql`${loginAttempts.count} + 1` } })
        .returning({ count: loginAttempts.count }),
    ),
  ]);
  return counted.every((rows, i) => (rows as { count: number }[])[0].count <= entries[i].limit);
}

/** After a successful sign-in: clears the account's failures and takes this attempt off the address's count. */
export async function forgiveAttempt(db: DB, email: string, address: string): Promise<void> {
  const [emailAndAddress, emailOnly, addressOnly] = limitsFor(email, address).map((entry) => entry.key);
  await db.batch([
    db.delete(loginAttempts).where(inArray(loginAttempts.key, [emailAndAddress, emailOnly])),
    db
      .update(loginAttempts)
      .set({ count: sql`max(${loginAttempts.count} - 1, 0)` })
      .where(inArray(loginAttempts.key, [addressOnly])),
  ]);
}
