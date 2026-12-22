import { NextResponse, type NextRequest } from "next/server";

/**
 * Passes the requested path to the page guards (lib/auth/current-user.ts), which use it to return
 * people to the right page after signing in. It makes no access decisions.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-polilab-path", request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/instructor/:path*", "/student/:path*", "/account"],
};
