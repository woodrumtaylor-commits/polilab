import type { Role } from "@/lib/db/schema";

export function homeFor(role: Role): string {
  return role === "instructor" ? "/instructor" : "/student";
}

/**
 * Where to go after signing in. Accepts only a path on this site that this kind of user can open,
 * so a crafted ?next= link cannot send people to another website.
 */
export function safeNext(next: unknown, role: Role): string {
  const home = homeFor(role);
  const path = localPath(next);
  if (!path) return home;
  const pathname = path.split("?")[0];
  const under = (prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);
  if (under(home) || under("/account") || under("/explore")) return path;
  if (role === "student" && under("/join")) return path;
  return home;
}

/** The value as a same-site path (with query string), or null. */
export function localPath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/") || value.length > 500) return null;
  try {
    const base = "http://local.invalid";
    const url = new URL(value, base);
    if (url.origin !== base) return null;
    const path = url.pathname + url.search;
    // "/.//evil.example" normalises to "//evil.example", which a browser would treat as another site.
    return path.startsWith("//") ? null : path;
  } catch {
    return null;
  }
}
