/**
 * Convex connection settings. The backend is optional at build time so the
 * Stage 1 UI (mock services) keeps working until each module migrates.
 *   NEXT_PUBLIC_CONVEX_URL set   → Convex client + Convex Auth are mounted.
 *   NEXT_PUBLIC_CONVEX_URL unset → app runs purely on the mock services.
 *
 * NEXT_PUBLIC_OFFLINE_DEMO=1 → offline demo build: Convex is never mounted
 * (even if a URL is set), demo personas sign in locally against the in-browser
 * demo data, and a service worker caches the app for use without a network.
 * Such a build holds no real school data, so there is nothing to protect.
 */
export const isOfflineDemo = process.env.NEXT_PUBLIC_OFFLINE_DEMO === "1";
export const CONVEX_URL = isOfflineDemo ? "" : (process.env.NEXT_PUBLIC_CONVEX_URL ?? "");
export const isConvexConfigured = CONVEX_URL.length > 0;
/** Whether school functions can run: a Convex deployment, or the offline demo's in-browser backend. */
export const hasBackend = isConvexConfigured || isOfflineDemo;
