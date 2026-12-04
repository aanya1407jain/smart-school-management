"use client";
/**
 * SIH-style sign-in: School code + Login ID + Password, with School / Teacher /
 * Student tabs. The ONLY hook the login screen needs (contract:
 * docs/contracts/TEACHER_CHECKIN_AND_PLATFORM.md, Part B).
 *
 *   const { options, lookupSchool, signIn, rememberedCode, mode } = useSchoolLogin();
 *
 * Modes (fixed at build time):
 *   live → convex/schools.ts signInOptions / findBySchoolCode + the real sign-in.
 *   mock → NEXT_PUBLIC_MOCK_SCHOOL_LOGIN=1: school lookups come from MOCK_SCHOOLS
 *          below; signing in to ASTER still uses the real demo accounts.
 */
import { useCallback, useEffect, useState } from "react";
import { useConvex, useQuery } from "convex/react";
import { api } from "@convex/_generated/api";
import { canonicalSchoolCode } from "@convex/model/schoolLogin";
import { isConvexConfigured } from "@/lib/convex/config";
import type { Role } from "@/types/core";
import { useSession } from "./session-provider";

export type LoginTab = "admin" | "teacher" | "student";
export const LOGIN_TABS: { tab: LoginTab; label: string; idLabel: string; idPlaceholder: string }[] = [
  { tab: "admin", label: "School", idLabel: "Login ID", idPlaceholder: "e.g. ADMIN-001" },
  { tab: "teacher", label: "Teacher", idLabel: "Login ID", idPlaceholder: "e.g. TCH-00012" },
  { tab: "student", label: "Student", idLabel: "Scholar number", idPlaceholder: "e.g. 2026-0451" },
];

export type SchoolStatus = "active" | "suspended" | "archived";
export type FoundSchool = { found: true; code: string; name: string; shortName: string; logoUrl: string | null; status: SchoolStatus; scoped: boolean };
export type SchoolLookup = FoundSchool | { found: false };

export type SchoolLoginErrorCode = "SCHOOL_NOT_FOUND" | "SCHOOL_SUSPENDED" | "WRONG_ROLE_TAB" | "INVALID_CREDENTIALS" | "SCHOOL_CODE_REQUIRED";
export class SchoolLoginError extends Error {
  constructor(public code: SchoolLoginErrorCode, message: string) { super(message); }
}

const ROLE_TAB_LABEL: Record<LoginTab, string> = { admin: "School", teacher: "Teacher", student: "Student" };
const CODE_KEY = "atrium.login.schoolCode";

export const SCHOOL_LOGIN_MOCK = !isConvexConfigured || process.env.NEXT_PUBLIC_MOCK_SCHOOL_LOGIN === "1";

/** Mock schools: ASTER is the real dev/demo school (plain IDs), the others exercise each state. */
export const MOCK_SCHOOLS: FoundSchool[] = [
  { found: true, code: "ASTER", name: "Aster Academy", shortName: "Aster", logoUrl: null, status: "active", scoped: false },
  { found: true, code: "BLUEBELL", name: "Bluebell Public School", shortName: "Bluebell", logoUrl: null, status: "active", scoped: true },
  { found: true, code: "PAUSED", name: "Paused Valley School", shortName: "Paused", logoUrl: null, status: "suspended", scoped: true },
];

export type SchoolLoginApi = {
  /** undefined while loading. "hidden": single-school deployment — no School code field. */
  options: { schoolCode: "hidden" | "required" } | undefined;
  /** Look up a typed code (debounce in the UI). */
  lookupSchool: (code: string) => Promise<SchoolLookup>;
  /**
   * Sign in. Resolves "passwordChange" when the person must set a new password,
   * otherwise the signed-in user. Throws SchoolLoginError (code) or Error (message).
   */
  signIn: (a: { schoolCode?: string; loginId: string; password: string; tab: LoginTab }) => Promise<"passwordChange" | { role: Role }>;
  /** Last school code used on this device (prefill). */
  rememberedCode: string;
  mode: "mock" | "live";
};

function useRemembered() {
  const [code, setCode] = useState("");
  useEffect(() => { try { setCode(localStorage.getItem(CODE_KEY) ?? ""); } catch { /* ignore */ } }, []);
  const remember = (c: string) => { try { localStorage.setItem(CODE_KEY, c); } catch { /* ignore */ } };
  return [code, remember] as const;
}

/** Shared flow once the school is known: suspended check, sign-in, role-tab check. */
function useSignInFlow(lookupSchool: (code: string) => Promise<SchoolLookup>, codeRequired: () => boolean): SchoolLoginApi["signIn"] {
  const { login, logout } = useSession();
  const [, remember] = useRemembered();
  return useCallback(async ({ schoolCode, loginId, password, tab }) => {
    let scopedCode: string | undefined;
    const code = schoolCode?.trim() ? canonicalSchoolCode(schoolCode) : null;
    if (schoolCode?.trim() || codeRequired()) {
      if (!code) throw new SchoolLoginError(schoolCode?.trim() ? "SCHOOL_NOT_FOUND" : "SCHOOL_CODE_REQUIRED", schoolCode?.trim() ? "No school has this code. Check it with your school office." : "Enter your school code.");
      const school = await lookupSchool(code);
      if (!school.found) throw new SchoolLoginError("SCHOOL_NOT_FOUND", "No school has this code. Check it with your school office.");
      if (school.status !== "active") throw new SchoolLoginError("SCHOOL_SUSPENDED", `${school.name}'s access is paused. Contact your school office.`);
      if (school.scoped) scopedCode = school.code;
    }
    let result: Awaited<ReturnType<typeof login>>;
    try {
      result = await login({ loginId, password, ...(scopedCode ? { schoolCode: scopedCode } : {}) });
    } catch (e) {
      throw new SchoolLoginError("INVALID_CREDENTIALS", e instanceof Error ? e.message : "The Login ID or password you entered is incorrect.");
    }
    if (code) remember(code);
    if (result === "passwordChange") return "passwordChange";
    if (!result) throw new SchoolLoginError("INVALID_CREDENTIALS", "The Login ID or password you entered is incorrect.");
    if (result.role !== tab) {
      await logout();
      const right = ROLE_TAB_LABEL[result.role as LoginTab] ?? result.role;
      throw new SchoolLoginError("WRONG_ROLE_TAB", `This is a ${right.toLowerCase()} account — use the ${right} tab.`);
    }
    return { role: result.role };
  }, [login, logout, lookupSchool, codeRequired, remember]);
}

function useMockSchoolLogin(): SchoolLoginApi {
  const [rememberedCode] = useRemembered();
  const lookupSchool = useCallback(async (code: string): Promise<SchoolLookup> => {
    await new Promise((r) => setTimeout(r, 250));
    const c = canonicalSchoolCode(code);
    return MOCK_SCHOOLS.find((s) => s.code === c) ?? { found: false };
  }, []);
  const signIn = useSignInFlow(lookupSchool, () => true);
  return { options: { schoolCode: "required" }, lookupSchool, signIn, rememberedCode, mode: "mock" };
}

function useLiveSchoolLogin(): SchoolLoginApi {
  const convex = useConvex();
  const [rememberedCode] = useRemembered();
  const options = useQuery(api.schools.signInOptions, {});
  const lookupSchool = useCallback((code: string) => convex.query(api.schools.findBySchoolCode, { code }) as Promise<SchoolLookup>, [convex]);
  const signIn = useSignInFlow(lookupSchool, () => options?.schoolCode === "required");
  return { options, lookupSchool, signIn, rememberedCode, mode: "live" };
}

export const useSchoolLogin: () => SchoolLoginApi = SCHOOL_LOGIN_MOCK ? useMockSchoolLogin : useLiveSchoolLogin;
