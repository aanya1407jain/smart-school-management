"use client";
/**
 * Licence screen hook for self-hosted schools (Settings → Licence; admins with
 * settings:manage). Contract: docs/contracts/TEACHER_CHECKIN_AND_PLATFORM.md, Part E.
 *
 *   const { status, install } = useLicence();
 *   status   → { lifecycle, licence: {...} | null, activeStudents, overStudentLimit } | undefined
 *   install(licenceText) → { licenceId, expiresAt } ; throws ConvexError (data.message ready to show)
 *
 * Installing works while the school is read-only (that is how it recovers).
 * Mock: NEXT_PUBLIC_MOCK_LICENCE=1 (or no Convex URL) — any text starting
 * "ATRIUM-LICENCE-1." installs a one-year licence; anything else is refused.
 */
import { useCallback, useSyncExternalStore } from "react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@convex/_generated/api";
import { DAY_MS, lifecycleOf } from "@convex/model/schoolLifecycle";
import { isConvexConfigured } from "@/lib/convex/config";
import { useSchoolAction, useSchoolQuery } from "@/lib/convex/membership";

export const LICENCE_MOCK = !isConvexConfigured || process.env.NEXT_PUBLIC_MOCK_LICENCE === "1";
export type LicenceStatus = FunctionReturnType<typeof api.licence.status>;

function useLiveLicence() {
  const status = useSchoolQuery(api.licence.status, {});
  const run = useSchoolAction(api.licence.install);
  return { status, install: useCallback((licenceText: string) => run({ licenceText }), [run]) };
}

let mock: LicenceStatus = { lifecycle: lifecycleOf({ status: "active", plan: "self_hosted" }, Date.now()), licence: null, activeStudents: null, overStudentLimit: false };
const listeners = new Set<() => void>();
function useMockLicence() {
  const status = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => mock, () => mock);
  return {
    status,
    install: useCallback(async (licenceText: string) => {
      await new Promise((r) => setTimeout(r, 500));
      if (!licenceText.trim().startsWith("ATRIUM-LICENCE-1.")) {
        throw Object.assign(new Error("This is not a licence file."), { data: { code: "INVALID_ARGUMENT", message: "This is not a licence file." } });
      }
      const expiresAt = Date.now() + 365 * DAY_MS;
      const licence = { licenceId: "MOCK-2027-001", holder: "Aster Academy", issuedAt: Date.now(), expiresAt, modules: ["students", "academics", "attendance", "finance", "administration"], maxStudents: 1200, installedAt: Date.now() };
      mock = { lifecycle: lifecycleOf({ status: "active", plan: "self_hosted", licence }, Date.now()), licence, activeStudents: 412, overStudentLimit: false };
      listeners.forEach((l) => l());
      return { licenceId: licence.licenceId, expiresAt };
    }, []),
  };
}

export const useLicence: () => { status: LicenceStatus | undefined; install: (licenceText: string) => Promise<{ licenceId: string; expiresAt: number | null }> } =
  LICENCE_MOCK ? useMockLicence : useLiveLicence;
