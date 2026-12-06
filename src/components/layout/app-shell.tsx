"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { SET_PASSWORD_ROUTE, useSession } from "@/features/auth/session-provider";
import { canAccessRoute, landingRouteFor, routeRuleFor } from "@/lib/permissions";
import { MODULES } from "@convex/core/modules";
import { MODULES_UNCONFIRMED_MESSAGE } from "@/features/auth/session-modules";
import { isLiveRoute, liveNavItems } from "@/lib/permissions/navigation";
import { UnauthorizedState } from "@/components/ui/states";
import { LogoMark } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { ChartGradients } from "@/components/charts/chart-card";
import { Sidebar } from "./sidebar";
import { readSidebarCollapsed, writeSidebarCollapsed } from "./sidebar-preference";
import { MobileNav, MobileTabBar } from "./mobile-nav";
import { Topbar } from "./topbar";
import { LifecycleBanner, LifecycleGate } from "@/features/school-lifecycle/lifecycle-notice";


/**
 * Workspace shell + route guard. The proxy (src/proxy.ts) already keeps
 * signed-out visitors out of /admin, /teacher and /student on the server; this
 * guard handles in-app navigation, sign-out and the role check.
 *  - not signed in      → redirect to /login (with ?next=)
 *  - signed in with a temporary password → redirect to /set-password; no portal
 *    page renders (the server refuses school data too: PASSWORD_CHANGE_REQUIRED)
 *  - signed in, nothing to open (no school access) → explanation + sign out
 *  - signed in, no access → Unauthorized page inside the user's OWN shell
 *  - the school does not have the page's module → "not enabled" page; the page
 *    itself is not rendered, so none of its queries run (the server refuses them
 *    with MODULE_DISABLED anyway — this is a convenience, not the boundary)
 *  - allowed            → page content
 *  - live account on a page that still runs on demo data → explanation + the
 *    live pages it can use (never the demo school's data)
 */
export function AppShell({ children }: { children: ReactNode }) {
  const { status, user, viewer, notice, logout, dataSource, modulesStatus } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  // Open after sign-in; stays closed once the user closes it (see sidebar-preference.ts).
  useEffect(() => { setCollapsed(readSidebarCollapsed()); }, []);
  const toggle = () => {
    setCollapsed((c) => {
      writeSidebarCollapsed(!c);
      return !c;
    });
  };

  const access = status === "loading" || status === "unavailable" || status === "passwordChange" ? null : canAccessRoute(user, pathname);

  useEffect(() => {
    if (status === "passwordChange") router.replace(SET_PASSWORD_ROUTE);
    else if (access === "unauthenticated") router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [status, access, pathname, router]);

  useEffect(() => setMobileOpen(false), [pathname]);

  if (status === "unavailable") {
    return (
      <div className="grid min-h-screen place-items-center bg-bg px-4" role="alert">
        <div className="solid-card flex max-w-md flex-col items-center gap-4 p-8 text-center">
          <LogoMark size={44} />
          <p className="text-sm text-ink-soft">{notice}</p>
          <div className="flex flex-wrap justify-center gap-2">
            {viewer && <Link href="/account" className="inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">My account</Link>}
            <Button variant="outline" onClick={async () => { await logout(); router.replace("/login"); }}>Sign out</Button>
          </div>
        </div>
      </div>
    );
  }

  if (status === "loading" || access === null || access === "unauthenticated" || !user) {
    return (
      <div className="grid min-h-screen place-items-center bg-ground" role="status" aria-label="Checking your session">
        <div className="flex flex-col items-center gap-3">
          <LogoMark size={40} className="animate-pulse" />
          <p className="text-sm text-ink-muted">Checking your session…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="ambient flex min-h-screen">
      <ChartGradients />
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-lift">
        Skip to content
      </a>
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <MobileNav open={mobileOpen} onOpenChange={setMobileOpen} />
      {/* The canvas: a raised sheet on the app ground (md+), full-bleed on phones. */}
      <div className="flex min-w-0 flex-1 flex-col md:py-2 md:pr-2">
        <div className="flex min-h-full flex-1 flex-col bg-surface-2 md:rounded-[20px] md:shadow-canvas">
          <Topbar onOpenMobileNav={() => setMobileOpen(true)} />
          <main id="main" className="flex-1 px-4 pb-28 pt-5 sm:px-6 md:pb-16 lg:px-10 lg:pt-8">
            {/* No keyed remount or fade-in per route: the page swaps in place and is visible at once. */}
            <div className="mx-auto w-full max-w-[1320px]">
              <LifecycleBanner />
              <LifecycleGate>
              {access === "forbidden" ? (
                <div className="solid-card mx-auto mt-6 max-w-xl">
                  <UnauthorizedState
                    homeHref={landingRouteFor(user)}
                    message={`Your ${user.role} account can't open ${pathname}. Access is decided by your account's role, not by the link you followed.`}
                  />
                </div>
              ) : access === "module_disabled" && modulesStatus !== "ok" ? (
                <ModulesUnconfirmed homeHref={landingRouteFor(user)} />
              ) : access === "module_disabled" ? (
                <ModuleNotEnabled pathname={pathname} homeHref={landingRouteFor(user)} />
              ) : dataSource === "live" && !isLiveRoute(pathname) ? (
                <LiveNotConnected user={user} schoolName={viewer?.school.name ?? ""} />
              ) : children}
              </LifecycleGate>
            </div>
          </main>
        </div>
      </div>
      <MobileTabBar onOpenMenu={() => setMobileOpen(true)} />
    </div>
  );
}

/** The school is not entitled to the module this page belongs to. Shows nothing of the module's data. */
function ModuleNotEnabled({ pathname, homeHref }: { pathname: string; homeHref: string }) {
  const moduleKey = routeRuleFor(pathname)?.module;
  const label = moduleKey ? MODULES[moduleKey].label : "This module";
  return (
    <div className="solid-card mx-auto mt-6 max-w-xl p-8 text-center" role="status" data-testid="module-not-enabled">
      <h1 className="text-xl font-semibold text-ink">{label} is not enabled for your school</h1>
      <p className="mt-2 text-sm text-ink-soft">
        Your school&apos;s plan does not include this module, so its pages are unavailable. Nothing has been deleted. Contact your school or service provider if you need it.
      </p>
      <Link href={homeHref} className="mt-4 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">Go to dashboard</Link>
    </div>
  );
}

/**
 * The session did not carry a valid module list (e.g. the Convex deployment is
 * older than this frontend). Module pages stay hidden — never assumed enabled —
 * but we do not claim the school's plan lacks them.
 */
function ModulesUnconfirmed({ homeHref }: { homeHref: string }) {
  return (
    <div className="solid-card mx-auto mt-6 max-w-xl p-8 text-center" role="status" data-testid="modules-unconfirmed">
      <h1 className="text-xl font-semibold text-ink">This page is unavailable right now</h1>
      <p className="mt-2 text-sm text-ink-soft">{MODULES_UNCONFIRMED_MESSAGE}</p>
      <Link href={homeHref} className="mt-4 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">Go to dashboard</Link>
    </div>
  );
}

/**
 * A school-created (live) account opened a page that is not connected to the
 * school's records yet. Show what IS available instead of demo data.
 */
function LiveNotConnected({ user, schoolName }: { user: Parameters<typeof liveNavItems>[0]; schoolName: string }) {
  const items = liveNavItems(user);
  return (
    <div className="solid-card mx-auto mt-6 max-w-xl p-8 text-center" role="status" data-testid="live-not-connected">
      <h1 className="text-xl font-semibold text-ink">Not connected to {schoolName || "your school"}&apos;s records yet</h1>
      <p className="mt-2 text-sm text-ink-soft">
        This page still runs on demonstration data, so it is hidden for school accounts. These pages already use your school&apos;s records:
      </p>
      <ul className="mt-4 flex flex-wrap justify-center gap-2">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} className="inline-flex h-9 items-center rounded-xl border border-line px-3 text-sm font-medium text-ink hover:bg-bg">{i.label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
