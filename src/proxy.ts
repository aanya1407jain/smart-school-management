/**
 * Next.js 16 proxy (formerly middleware).
 *
 *  1. Convex Auth: proxies sign-in/sign-out (POST /api/auth) to the Convex
 *     deployment and keeps the httpOnly auth cookies in sync (incl. refresh).
 *  2. Route protection (server-side, before any page code is sent): a visitor
 *     without a valid Convex Auth session cannot load /admin/*, /teacher/*,
 *     /student/*, /account or /set-password — they are redirected to
 *     /login?next=<path>. (Whether a signed-in person must first change a
 *     temporary password is server state: AppShell sends them to /set-password
 *     and every Convex school function refuses PASSWORD_CHANGE_REQUIRED.)
 *
 * Which PORTAL a signed-in user may open is decided by the server-derived role
 * (users.session) in AppShell, and every Convex function re-checks the caller
 * on its own. This proxy never trusts a role, school or membership from the
 * request.
 */
import { NextResponse, type NextRequest, type NextFetchEvent } from "next/server";
import { convexAuthNextjsMiddleware, createRouteMatcher } from "@convex-dev/auth/nextjs/server";

const isProtectedRoute = createRouteMatcher(["/admin", "/admin/(.*)", "/teacher", "/teacher/(.*)", "/student", "/student/(.*)", "/account", "/account/(.*)", "/set-password"]);

function redirectToLogin(request: NextRequest) {
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(url);
}

/**
 * Speed: the session check is LOCAL. Convex Auth has already refreshed the
 * access token (a JWT) before this handler runs, so a token that is present and
 * not expired means a signed-in visitor. The previous check asked the Convex
 * deployment over the network (auth:isAuthenticated) on every protected page
 * load, which added a full round trip (~0.4 s from India to the dev region) to
 * each click. This gate only decides whether to send the page shell: every
 * Convex function still verifies the token's signature and the session itself,
 * so a forged or revoked token gets an empty shell that signs itself out.
 */
function hasLiveToken(token: string | undefined): boolean {
  if (!token) return false;
  try {
    const payload = token.split(".")[1];
    if (!payload) return false;
    const json = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(payload.length / 4) * 4, "="))) as { exp?: number };
    return typeof json.exp === "number" && json.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

const convexAuth = process.env.NEXT_PUBLIC_CONVEX_URL
  ? convexAuthNextjsMiddleware(async (request, { convexAuth: auth }) => {
      if (isProtectedRoute(request) && !hasLiveToken(await auth.getToken())) return redirectToLogin(request);
    })
  : null;

export default function proxy(request: NextRequest, event: NextFetchEvent) {
  // Without a backend nobody can be signed in, so protected pages stay closed.
  if (!convexAuth) return isProtectedRoute(request) ? redirectToLogin(request) : NextResponse.next();
  return convexAuth(request, event);
}

export const config = {
  // Run on everything except static assets and Next internals.
  matcher: ["/((?!.*\\..*|_next).*)", "/", "/(api|trpc)(.*)"],
};
