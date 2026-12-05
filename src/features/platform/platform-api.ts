"use client";
/**
 * Platform console hooks (contract: docs/contracts/TEACHER_CHECKIN_AND_PLATFORM.md, Part C).
 * The only data layer the /platform screens need.
 *
 *   const session = usePlatformSession();      // { status, operator, signIn, signOut, changePassword }
 *   const schools = usePlatformSchools({ search, status }); // PlatformSchoolRow[] | undefined
 *   const school  = usePlatformSchool(schoolId);            // PlatformSchoolDetail | undefined (loading) | null (not found)
 *   const act     = usePlatformActions();       // createSchool, extendTrial, setPlan, makeReadOnly, suspend,
 *                                               // reactivate, setModules, exportSchool, deleteSchool
 *   const leads   = usePlatformLeads(status?);  // website requests; act.updateLead
 *   const log     = usePlatformAuditLog();
 *
 * Errors: actions throw ConvexError with data.code (INVALID_ARGUMENT + data.fields,
 * CONFLICT, FORBIDDEN, …) and a ready-to-show data.message.
 *
 * Modes (fixed at build time):
 *   live → convex/platform.ts (needs the backend on the deployment).
 *   mock → NEXT_PUBLIC_MOCK_PLATFORM=1, or no Convex URL: in-memory schools
 *          (ASTER trial, BLUEBELL paid, CEDAR read-only, PAUSED suspended) and
 *          sign-in with PLATFORM / OPS-001 / any password.
 */
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { useAuthActions } from "@convex-dev/auth/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { ModuleKey } from "@convex/core/modules";
import { DAY_MS, deletionDueAt, lifecycleOf, TRIAL_DEFAULT_DAYS, type LifecycleStatus } from "@convex/model/schoolLifecycle";
import { canonicalSchoolCode } from "@convex/model/schoolLogin";
import { isConvexConfigured } from "@/lib/convex/config";

export const PLATFORM_MOCK = !isConvexConfigured || process.env.NEXT_PUBLIC_MOCK_PLATFORM === "1";
export const PLATFORM_SCHOOL_CODE = "PLATFORM";

export type PlatformSchoolRow = FunctionReturnType<typeof api.platform.listSchools>[number];
export type PlatformSchoolDetail = FunctionReturnType<typeof api.platform.getSchool>;
export type PlatformLead = FunctionReturnType<typeof api.platform.listLeads>[number];
export type PlatformAuditEntry = FunctionReturnType<typeof api.platform.auditLog>[number];
export type LeadStatus = PlatformLead["status"];
export type CreateSchoolInput = {
  name: string; code: string; city: string; state: string; board?: string;
  adminName: string; adminEmail?: string; adminPhone?: string;
  modules?: ModuleKey[]; plan: "trial" | "paid"; trialDays?: number; leadId?: Id<"leads">;
};
export type CreateSchoolResult = { schoolId: Id<"schools">; schoolCode: string; adminLoginId: string; temporaryPassword: string };
export type PlatformSessionStatus = "loading" | "signedOut" | "notOperator" | "passwordChangeRequired" | "signedIn";

export type PlatformActions = {
  createSchool: (a: CreateSchoolInput) => Promise<CreateSchoolResult>;
  extendTrial: (schoolId: Id<"schools">, days: number) => Promise<unknown>;
  setPlan: (schoolId: Id<"schools">, plan: "trial" | "paid" | "self_hosted", trialDays?: number) => Promise<unknown>;
  makeReadOnly: (schoolId: Id<"schools">, reason?: string) => Promise<unknown>;
  suspend: (schoolId: Id<"schools">, reason?: string) => Promise<unknown>;
  reactivate: (schoolId: Id<"schools">) => Promise<unknown>;
  setModules: (schoolId: Id<"schools">, modules: ModuleKey[]) => Promise<unknown>;
  /** Returns a download link (JSON lines file). */
  exportSchool: (schoolId: Id<"schools">) => Promise<{ url: string | null; rows: number; bytes: number }>;
  /** Only when getSchool(...).canDelete; `confirmCode` must be the school code the operator typed. */
  deleteSchool: (schoolId: Id<"schools">, confirmCode: string) => Promise<unknown>;
  updateLead: (leadId: Id<"leads">, status: LeadStatus, note?: string) => Promise<unknown>;
};

class MockError extends Error {
  data: { code: string; message: string; fields?: Record<string, string> };
  constructor(code: string, message: string, fields?: Record<string, string>) { super(message); this.data = { code, message, fields }; }
}

// ================================================================== live

/**
 * Operator data is asked for only once the operator is fully signed in. Before that (signed out,
 * a school account, or still on the temporary password) the server refuses these queries, and the
 * page would crash instead of showing /platform's sign-in or set-password screen.
 */
function useOperatorReady() {
  return useQuery(api.platform.me, {})?.status === "signedIn";
}

function useLiveSession() {
  const me = useQuery(api.platform.me, {});
  const { signIn, signOut } = useAuthActions();
  const changePassword = useAction(api.account.changePassword);
  return {
    status: (me?.status ?? "loading") as PlatformSessionStatus,
    operator: me && "operator" in me ? me.operator : null,
    signIn: useCallback(async (a: { loginId: string; password: string }) => {
      await signIn("password", { flow: "signIn", schoolCode: PLATFORM_SCHOOL_CODE, loginId: a.loginId.trim(), password: a.password });
    }, [signIn]),
    signOut: useCallback(() => signOut(), [signOut]),
    changePassword: useCallback((currentPassword: string, newPassword: string) => changePassword({ currentPassword, newPassword }), [changePassword]),
  };
}

function useLiveActions(): PlatformActions {
  const create = useAction(api.platform.createSchool);
  const exportAction = useAction(api.platform.exportSchool);
  const extend = useMutation(api.platform.extendTrial);
  const plan = useMutation(api.platform.setPlan);
  const ro = useMutation(api.platform.makeReadOnly);
  const sus = useMutation(api.platform.suspend);
  const re = useMutation(api.platform.reactivate);
  const mods = useMutation(api.platform.setModules);
  const del = useMutation(api.platform.deleteSchool);
  const lead = useMutation(api.platform.updateLead);
  return useMemo(() => ({
    createSchool: (a) => create(a),
    extendTrial: (schoolId, days) => extend({ schoolId, days }),
    setPlan: (schoolId, p, trialDays) => plan({ schoolId, plan: p, ...(trialDays ? { trialDays } : {}) }),
    makeReadOnly: (schoolId, reason) => ro({ schoolId, ...(reason ? { reason } : {}) }),
    suspend: (schoolId, reason) => sus({ schoolId, ...(reason ? { reason } : {}) }),
    reactivate: (schoolId) => re({ schoolId }),
    setModules: (schoolId, modules) => mods({ schoolId, modules }),
    exportSchool: async (schoolId) => { const r = await exportAction({ schoolId }); return { url: r.url, rows: r.rows, bytes: r.bytes }; },
    deleteSchool: (schoolId, confirmCode) => del({ schoolId, confirmCode }),
    updateLead: (leadId, status, note) => lead({ leadId, status, ...(note !== undefined ? { note } : {}) }),
  }), [create, exportAction, extend, plan, ro, sus, re, mods, del, lead]);
}

// ================================================================== mock store

type MockSchool = {
  schoolId: Id<"schools">; code: string; name: string; city: string; state: string; board: string | null;
  plan: "trial" | "paid" | "self_hosted"; trialEndsAt?: number; readOnlySince?: number; status: "active" | "suspended" | "archived";
  students: number; teachers: number; createdAt: number; modules: ModuleKey[]; admins: { displayName: string; loginId: string; status: "active" }[];
  lastExportAt: number | null; log: { at: number; action: string; summary: string; by: string | null }[]; deleted: null | "purged";
};
type MockState = { signedIn: boolean; schools: MockSchool[]; leads: PlatformLead[] };

const ALL_MODULES: ModuleKey[] = ["students", "academics", "attendance", "finance", "administration"];
const now0 = Date.now();
const id = <T extends "schools" | "leads" | "schoolExports">(p: string) => `${p}_${Math.random().toString(36).slice(2, 10)}` as unknown as Id<T>;
const seedSchool = (code: string, name: string, city: string, x: Partial<MockSchool>): MockSchool => ({
  schoolId: id<"schools">("mock"), code, name, city, state: "Madhya Pradesh", board: "CBSE", plan: "paid", status: "active",
  students: 640, teachers: 38, createdAt: now0 - 200 * DAY_MS, modules: ALL_MODULES,
  admins: [{ displayName: "Principal", loginId: "ADMIN-001", status: "active" }], lastExportAt: null, log: [], deleted: null, ...x,
});

let state: MockState = {
  signedIn: false,
  schools: [
    seedSchool("ASTER", "Aster Academy", "Indore", { plan: "trial", trialEndsAt: now0 + 87 * DAY_MS, students: 412, teachers: 26, createdAt: now0 - 33 * DAY_MS }),
    seedSchool("BLUEBELL", "Bluebell Public School", "Bhopal", {}),
    seedSchool("CEDAR", "Cedar International", "Jabalpur", { plan: "trial", trialEndsAt: now0 - 5 * DAY_MS, students: 155, teachers: 12, createdAt: now0 - 125 * DAY_MS }),
    seedSchool("PAUSED", "Paused Valley School", "Ujjain", { status: "suspended", students: 980, teachers: 51 }),
  ],
  leads: [
    { leadId: id<"leads">("lead"), kind: "trial", name: "Neha Gupta", role: "Principal", schoolName: "Green Valley School", city: "Gwalior", state: "Madhya Pradesh", studentBand: "300_1000", phone: "9876543210", email: "neha@greenvalley.test", modules: ["attendance", "finance"], message: "We want to start in April.", status: "new", note: null, createdAt: now0 - 2 * 3600_000, schoolId: null },
    { leadId: id<"leads">("lead"), kind: "demo", name: "Arun Mehta", role: "Owner", schoolName: "Sunrise Convent", city: "Sagar", state: "Madhya Pradesh", studentBand: "lt300", phone: "9123456780", email: "arun@sunrise.test", modules: [], message: null, status: "contacted", note: "Demo on Friday", createdAt: now0 - 3 * DAY_MS, schoolId: null },
  ],
};
const listeners = new Set<() => void>();
const set = (next: Partial<MockState>) => { state = { ...state, ...next }; listeners.forEach((l) => l()); };
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };
const useMockState = () => useSyncExternalStore(subscribe, () => state, () => state);
const delay = () => new Promise((r) => setTimeout(r, 350));

function mockRow(s: MockSchool): PlatformSchoolRow {
  const l = lifecycleOf(s, Date.now());
  return { schoolId: s.schoolId, code: s.code, name: s.name, city: s.city, state: s.state, status: l.status, reason: l.reason, plan: l.plan, trialEndsAt: l.trialEndsAt, daysLeft: l.daysLeft, students: s.students, teachers: s.teachers, createdAt: s.createdAt, deleted: s.deleted, deletionDueAt: s.deleted ? null : deletionDueAt(s, Date.now()) };
}
function mockDetail(s: MockSchool): PlatformSchoolDetail {
  const now = Date.now();
  return {
    ...mockRow(s), lifecycle: lifecycleOf(s, now), board: s.board, phone: null, email: null, address: `${s.city}, ${s.state}`,
    scopedLoginIds: true, modules: s.modules, admins: s.admins, licence: null, lastExportAt: s.lastExportAt,
    exports: s.lastExportAt ? [{ exportId: id<"schoolExports">("exp"), createdAt: s.lastExportAt, rows: s.students * 40, bytes: s.students * 40 * 300 }] : [],
    log: s.log, canDelete: !s.deleted && s.status === "suspended" && (s.lastExportAt ?? 0) >= now - 7 * DAY_MS,
  };
}
function update(schoolId: Id<"schools">, action: string, summary: string, patch: (s: MockSchool) => Partial<MockSchool>) {
  const s = state.schools.find((x) => x.schoolId === schoolId);
  if (!s) throw new MockError("NOT_FOUND", "School not found.");
  if (s.deleted) throw new MockError("CONFLICT", "This school has been deleted.");
  const next = { ...s, ...patch(s) };
  next.log = [{ at: Date.now(), action: `platform.${action}`, summary: `${s.name}: ${summary}`, by: "You (mock)" }, ...s.log];
  set({ schools: state.schools.map((x) => (x.schoolId === schoolId ? next : x)) });
  return lifecycleOf(next, Date.now());
}

const mockActions: PlatformActions = {
  createSchool: async (a) => {
    await delay();
    const code = canonicalSchoolCode(a.code);
    if (!code) throw new MockError("INVALID_ARGUMENT", "School code must be 3–10 letters or digits, starting with a letter (e.g. ASTER).", { code: "Invalid" });
    if (code === PLATFORM_SCHOOL_CODE || state.schools.some((s) => s.code === code)) throw new MockError("INVALID_ARGUMENT", `School code ${code} is already used by another school.`, { code: "Taken" });
    if (!a.name.trim() || !a.city.trim() || !a.state.trim() || !a.adminName.trim()) throw new MockError("INVALID_ARGUMENT", "Please fill in the required fields.");
    const s = seedSchool(code, a.name.trim(), a.city.trim(), {
      state: a.state.trim(), board: a.board?.trim() || null, plan: a.plan, students: 0, teachers: 0, createdAt: Date.now(),
      trialEndsAt: a.plan === "trial" ? Date.now() + (a.trialDays ?? TRIAL_DEFAULT_DAYS) * DAY_MS : undefined,
      modules: a.modules ?? ALL_MODULES, admins: [{ displayName: a.adminName.trim(), loginId: "ADMIN-001", status: "active" }],
      log: [{ at: Date.now(), action: "platform.school_created", summary: `School ${a.name.trim()} (${code}) created`, by: "You (mock)" }],
    });
    set({ schools: [s, ...state.schools], leads: a.leadId ? state.leads.map((l) => (l.leadId === a.leadId ? { ...l, status: "converted", schoolId: s.schoolId } : l)) : state.leads });
    return { schoolId: s.schoolId, schoolCode: code, adminLoginId: "ADMIN-001", temporaryPassword: "Kq7m-x3Rt-9pWd" };
  },
  extendTrial: async (schoolId, days) => { await delay(); return update(schoolId, "trial_extended", `trial extended by ${days} days`, (s) => ({ trialEndsAt: Math.max(s.trialEndsAt ?? Date.now(), Date.now()) + days * DAY_MS })); },
  setPlan: async (schoolId, plan, trialDays) => { await delay(); return update(schoolId, "plan_changed", `plan changed to ${plan}`, () => ({ plan, trialEndsAt: plan === "trial" ? Date.now() + (trialDays ?? TRIAL_DEFAULT_DAYS) * DAY_MS : undefined })); },
  makeReadOnly: async (schoolId) => { await delay(); return update(schoolId, "made_read_only", "made read-only", (s) => ({ readOnlySince: s.readOnlySince ?? Date.now() })); },
  suspend: async (schoolId) => { await delay(); return update(schoolId, "suspended", "access suspended", () => ({ status: "suspended" })); },
  reactivate: async (schoolId) => { await delay(); return update(schoolId, "reactivated", "access reactivated", () => ({ status: "active", readOnlySince: undefined })); },
  setModules: async (schoolId, modules) => { await delay(); update(schoolId, "modules_set", `modules set to ${modules.join(", ") || "none"}`, () => ({ modules })); return { enabled: modules }; },
  exportSchool: async (schoolId) => {
    await new Promise((r) => setTimeout(r, 900));
    let rows = 0;
    update(schoolId, "school_exported", "data exported", (s) => { rows = Math.max(1, s.students * 40); return { lastExportAt: Date.now() }; });
    const blob = new Blob([JSON.stringify({ table: "schools", doc: { note: "mock export" } }) + "\n"], { type: "application/x-ndjson" });
    return { url: URL.createObjectURL(blob), rows, bytes: rows * 300 };
  },
  deleteSchool: async (schoolId, confirmCode) => {
    await delay();
    const s = state.schools.find((x) => x.schoolId === schoolId);
    if (!s) throw new MockError("NOT_FOUND", "School not found.");
    if (confirmCode.trim().toUpperCase() !== s.code) throw new MockError("INVALID_ARGUMENT", `Type the school code (${s.code}) to confirm.`, { confirmCode: "Does not match" });
    if (s.status !== "suspended") throw new MockError("INVALID_ARGUMENT", "Suspend the school before deleting it.");
    if ((s.lastExportAt ?? 0) < Date.now() - 7 * DAY_MS) throw new MockError("INVALID_ARGUMENT", "Export the school's data first (within the last 7 days).");
    update(schoolId, "school_deleted", "deletion started", () => ({ status: "archived", deleted: "purged", students: 0, teachers: 0 }));
    return { deleting: true };
  },
  updateLead: async (leadId, status, note) => {
    await delay();
    set({ leads: state.leads.map((l) => (l.leadId === leadId ? { ...l, status, ...(note !== undefined ? { note } : {}) } : l)) });
    return { ok: true };
  },
};

function useMockSession() {
  const s = useMockState();
  return {
    status: (s.signedIn ? "signedIn" : "signedOut") as PlatformSessionStatus,
    operator: s.signedIn ? { displayName: "Asha (Support)", loginId: "OPS-001", schoolCode: PLATFORM_SCHOOL_CODE } : null,
    signIn: useCallback(async (a: { loginId: string; password: string }) => {
      await delay();
      if (a.loginId.trim().toUpperCase() !== "OPS-001" || !a.password) throw new MockError("INVALID_CREDENTIALS", "The Login ID or password you entered is incorrect.");
      set({ signedIn: true });
    }, []),
    signOut: useCallback(async () => { set({ signedIn: false }); }, []),
    changePassword: useCallback(async () => ({ ok: true as const }), []),
  };
}

// ================================================================== exported hooks

export type PlatformSession = ReturnType<typeof useLiveSession>;

export const usePlatformSession: () => PlatformSession = PLATFORM_MOCK ? useMockSession : useLiveSession;
export const usePlatformActions: () => PlatformActions = PLATFORM_MOCK ? () => mockActions : useLiveActions;

export const usePlatformSchools: (filter?: { search?: string; status?: LifecycleStatus }) => PlatformSchoolRow[] | undefined = PLATFORM_MOCK
  ? (filter) => {
    const s = useMockState();
    const term = filter?.search?.trim().toLowerCase() ?? "";
    return s.schools.map(mockRow).filter((r) => (!term || `${r.name} ${r.code} ${r.city} ${r.state}`.toLowerCase().includes(term)) && (!filter?.status || r.status === filter.status));
  }
  : (filter) => useQuery(api.platform.listSchools, useOperatorReady() ? { ...(filter?.search ? { search: filter.search } : {}), ...(filter?.status ? { status: filter.status } : {}) } : "skip");

export const usePlatformSchool: (schoolId: Id<"schools"> | null) => PlatformSchoolDetail | null | undefined = PLATFORM_MOCK
  ? (schoolId) => {
    const s = useMockState().schools.find((x) => x.schoolId === schoolId);
    return s ? mockDetail(s) : null;
  }
  : (schoolId) => useQuery(api.platform.getSchool, useOperatorReady() && schoolId ? { schoolId } : "skip");

export const usePlatformLeads: (status?: LeadStatus) => PlatformLead[] | undefined = PLATFORM_MOCK
  ? (status) => useMockState().leads.filter((l) => !status || l.status === status)
  : (status) => useQuery(api.platform.listLeads, useOperatorReady() ? (status ? { status } : {}) : "skip");

export const usePlatformAuditLog: () => PlatformAuditEntry[] | undefined = PLATFORM_MOCK
  ? () => useMockState().schools.flatMap((s) => s.log.map((e) => ({ ...e, schoolId: s.schoolId }))).sort((a, b) => b.at - a.at)
  : () => useQuery(api.platform.auditLog, useOperatorReady() ? {} : "skip");
