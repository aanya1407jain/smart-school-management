/**
 * Creating a school with its first academic year, default settings, optional
 * module selection and first administrator (reserved; the password account is
 * created by the calling action). Shared by the deployment CLI
 * (convex/setup.ts, self-hosted: one school) and the platform console
 * (convex/platform.ts, centralized: many schools).
 */
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { invalid } from "../core/errors";
import { assertIsoDate, assertNonEmpty } from "../core/validators";
import { reserveAccount } from "./accounts";
import { applyModuleSelection } from "./modules";

export type NewSchool = {
  name: string;
  shortName: string;
  /** Short uppercase prefix for generated numbers (admission, employee, receipt), 1–8 letters/digits. */
  code: string;
  slug: string;
  timezone: string;
  locale: string;
  currency: string;
  tagline?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  affiliation?: string;
};

export type NewSchoolExtras = {
  loginCode?: string;
  loginScope?: "school";
  plan?: "trial" | "paid" | "self_hosted";
  trialEndsAt?: number;
  city?: string;
  state?: string;
  createdAt?: number;
};

export type NewSchoolSettings = {
  workingDays?: number[];
  lateCountsAsPresent?: boolean;
  lowAttendanceThreshold?: number;
  gradingScheme?: string;
  passPercentage?: number;
};

/** The Indian academic year (April–March) that contains `now`. */
export function currentAcademicYear(now: number): { name: string; startDate: string; endDate: string } {
  const d = new Date(now + 5.5 * 60 * 60 * 1000); // IST calendar date
  const y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return { name: `${y}-${String((y + 1) % 100).padStart(2, "0")}`, startDate: `${y}-04-01`, endDate: `${y + 1}-03-31` };
}

export async function createSchoolWithAdmin(
  ctx: MutationCtx,
  input: {
    school: NewSchool;
    extras?: NewSchoolExtras;
    academicYear: { name: string; startDate: string; endDate: string };
    settings?: NewSchoolSettings;
    admin: { displayName: string; loginId?: string; email?: string };
    modules?: readonly string[];
    updatedBy: string;
    createdByUserId?: Id<"users">;
  },
): Promise<{ schoolId: Id<"schools">; membershipId: Id<"schoolMemberships">; loginId: string }> {
  const { school, extras, academicYear, settings, admin, modules } = input;
  const code = school.code.trim().toUpperCase();
  if (!/^[A-Z0-9]{1,8}$/.test(code)) throw invalid("School code must be 1–8 letters or digits.", { code: "Invalid code" });
  const slug = school.slug.trim().toLowerCase();
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) throw invalid("Slug must be lowercase letters, digits and dashes.", { slug: "Invalid slug" });
  if (await ctx.db.query("schools").withIndex("by_slug", (q) => q.eq("slug", slug)).first()) {
    throw invalid(`Another school already uses the address name "${slug}".`, { slug: "Taken" });
  }
  assertIsoDate(academicYear.startDate, "startDate");
  assertIsoDate(academicYear.endDate, "endDate");
  if (academicYear.endDate <= academicYear.startDate) throw invalid("The academic year must end after it starts.");

  const schoolId = await ctx.db.insert("schools", {
    ...school,
    name: assertNonEmpty(school.name, "name", 160),
    shortName: assertNonEmpty(school.shortName, "shortName", 60),
    code, slug, status: "active",
    ...(extras ?? {}),
  });
  const yearId = await ctx.db.insert("academicYears", { schoolId, name: assertNonEmpty(academicYear.name, "academicYear.name", 40), startDate: academicYear.startDate, endDate: academicYear.endDate, status: "active" });
  await ctx.db.insert("schoolSettings", {
    schoolId,
    currentAcademicYearId: yearId,
    workingDays: settings?.workingDays ?? [1, 2, 3, 4, 5, 6],
    attendance: { lateCountsAsPresent: settings?.lateCountsAsPresent ?? true, lowAttendanceThreshold: settings?.lowAttendanceThreshold ?? 75 },
    grading: { scheme: settings?.gradingScheme ?? "percentage", passPercentage: settings?.passPercentage ?? 33 },
    notifications: { attendanceAlerts: true, feeReminders: true, homeworkAlerts: true, examAlerts: true, noticeAlerts: true },
  });
  if (modules !== undefined) {
    await applyModuleSelection(ctx, { schoolId, enabled: modules, updatedBy: input.updatedBy, reason: "Initial school setup" });
  }
  const reserved = await reserveAccount(ctx, {
    schoolId, role: "admin", kind: "admin", displayName: assertNonEmpty(admin.displayName, "admin.displayName", 120),
    loginId: admin.loginId, email: admin.email,
    ...(input.createdByUserId ? { createdByUserId: input.createdByUserId } : {}),
  });
  return { schoolId, ...reserved };
}
