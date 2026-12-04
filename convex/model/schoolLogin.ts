/**
 * School-code sign-in (centralized, multi-school deployment).
 *
 * People sign in with  School code + Login ID + Password  (e.g. ASTER / TCH-00012).
 *
 * How Login IDs stay unique across schools without touching the auth core:
 *  - A school that uses school-scoped Login IDs (`schools.loginScope = "school"`)
 *    stores every Login ID WITH its code in front: "ASTER.TCH-00012". That full
 *    form is what users.loginId, schoolMemberships.loginId and the Convex Auth
 *    account key hold, so global uniqueness, password change/reset and the
 *    session gate work exactly as before.
 *  - People never type the prefix: sign-in joins `schoolCode` + `loginId`
 *    (convex/auth.ts profile), and screens show the part after the code.
 *  - A school without `loginScope` (the existing school, self-hosted builds)
 *    keeps plain IDs ("TCH-00012"). It may still have a `loginCode`, so its
 *    people can use the same three-field sign-in page; the code then only
 *    identifies the school and the plain ID is the key.
 *
 * Dependency-free (no Convex imports) so the browser can share the rules.
 */
import { canonicalLoginId } from "./loginIds";

/** School code: 3–10 letters/digits, starting with a letter, stored UPPER CASE. */
export const SCHOOL_CODE_RULES_TEXT = "3–10 letters or digits, starting with a letter (e.g. ASTER).";
const SCHOOL_CODE_PATTERN = /^[A-Z][A-Z0-9]{2,9}$/;

/**
 * Platform operators sign in with this code (Login IDs "PLATFORM.OPS-001",
 * convex/platform.ts). No school may use it.
 */
export const PLATFORM_LOGIN_CODE = "PLATFORM";
const RESERVED_SCHOOL_CODES = new Set([PLATFORM_LOGIN_CODE, "ADMIN", "SYSTEM", "SUPPORT", "ATRIUM"]);
export const isReservedSchoolCode = (code: string) => RESERVED_SCHOOL_CODES.has(code);

export function canonicalSchoolCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.normalize("NFKC").trim().toUpperCase();
  return SCHOOL_CODE_PATTERN.test(v) ? v : null;
}

/** The prefix a school puts in front of its Login IDs, or null for plain (unscoped) IDs. */
export function loginPrefixOf(school: { loginCode?: string; loginScope?: "school" } | null | undefined): string | null {
  return school?.loginScope === "school" && school.loginCode ? school.loginCode : null;
}

/**
 * The stored Login ID for a canonical local ID in a school with this prefix:
 * "TCH-00012" → "ASTER.TCH-00012". Already-prefixed IDs are kept. Returns null
 * when the result would not be a valid Login ID (too long).
 */
export function scopeLoginId(prefix: string | null, localId: string): string | null {
  if (!prefix) return localId;
  if (localId.startsWith(`${prefix}.`)) return localId;
  return canonicalLoginId(`${prefix}.${localId}`);
}

/** The part people type and see: "ASTER.TCH-00012" → "TCH-00012" (unchanged when not prefixed with this code). */
export function localLoginId(prefix: string | null, storedId: string): string {
  return prefix && storedId.startsWith(`${prefix}.`) ? storedId.slice(prefix.length + 1) : storedId;
}
