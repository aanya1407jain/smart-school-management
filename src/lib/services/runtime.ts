/**
 * The demo layer's side of the DEMO runtime port (src/lib/demo/runtime.ts).
 * Internal full build only: the composition root (src/modules/demo.generated.ts)
 * imports this file; customer exports do not contain it.
 */
import type { ComponentType } from "react";
import type { DemoRuntime } from "@/lib/demo/runtime";
import { DEMO_ACCOUNTS } from "@/features/auth/demo-accounts";
import { subscribeDb } from "@/lib/store/db";
import { purgeLegacySessionStorage, subscribeSession } from "./session-store";
import { services } from "./index";
import { DEMO_SLOTS } from "./demo-slots";
import { isOfflineDemo } from "@/lib/convex/config";
import { OfflineConvexClient } from "./offline-backend/client";

/** Offline demo build: forget the backend's saved changes (the worker reloads the snapshot next time). */
function offlineBackendReset() {
  return new Promise<void>((resolve) => {
    try {
      const req = indexedDB.deleteDatabase("atrium-offline-backend");
      req.onsuccess = req.onerror = req.onblocked = () => resolve();
    } catch { resolve(); }
  });
}

/** Offline demo build: one in-browser backend per page (created on first use). */
let offlineClient: OfflineConvexClient | null = null;

export const demoRuntime: DemoRuntime = {
  offlineBackend() {
    if (!isOfflineDemo) return null;
    const client = (offlineClient ??= new OfflineConvexClient());
    return { client, setPersona: (loginId) => client.setPersona(loginId) };
  },
  personas: DEMO_ACCOUNTS,
  auth: {
    bindIdentity: (viewer) => services.auth.bindIdentity(viewer),
    clearIdentity: () => services.auth.clearIdentity(),
    personaIdentity: (loginId) => services.auth.personaIdentity(loginId),
    getSessionSnapshot: () => services.auth.getSessionSnapshot(),
  },
  subscribe(listener) {
    const a = subscribeDb(listener);
    const b = subscribeSession(listener);
    return () => { a(); b(); };
  },
  purgeLegacyStorage: purgeLegacySessionStorage,
  notifications: services.notifications,
  notices: services.notices,
  school: {
    getPublicProfile: () => services.school.getPublicProfile(),
    getSchool: () => services.lookup.getSchool(),
    updateInfo: (input) => services.school.updateInfo(input),
    updateSettings: (settings) => services.school.updateSettings(settings),
    resetDemoData: async () => {
      const result = await services.school.resetDemoData();
      // Offline demo build: also drop the in-browser backend's saved changes (fresh on next load).
      if (isOfflineDemo) {
        await offlineBackendReset();
        // The running worker still holds the old data: start this page over once sign-out is done.
        setTimeout(() => window.location.assign("/login"), 600);
      }
      return result;
    },
    getAcademicOptions: () => services.lookup.getAcademicOptions(),
  },
  data(key, args) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const a = args as any;
    const sources: Record<string, () => Promise<unknown>> = {
      "dashboard.admin": () => services.dashboard.getAdminDashboard(),
      "reports.studentStatistics": () => services.reports.getStudentStatistics(),
      "reports.attendance": () => services.reports.getAttendanceReport(),
      "reports.examPerformance": () => services.reports.getExamPerformance(a),
      "reports.academicTrend": () => services.reports.getAcademicTrend(),
      "fees.summary": () => services.fees.getSummary(),
      "fees.payments": () => services.fees.listPayments({}),
      "fees.balances": () => services.fees.listBalances(a),
    };
    const source = sources[key];
    return source ? source() : Promise.reject(new Error(`No demo data for "${key}".`));
  },
  call(path, ...args) {
    const [svc, method] = path.split(".");
    const service = (services as unknown as Record<string, Record<string, (...a: unknown[]) => Promise<unknown>>>)[svc];
    const fn = service?.[method];
    return fn ? fn.call(service, ...args) : Promise.reject(new Error(`No demo service "${path}".`));
  },
  slots: DEMO_SLOTS as Readonly<Record<string, ComponentType<Record<string, unknown>>>>,
};
