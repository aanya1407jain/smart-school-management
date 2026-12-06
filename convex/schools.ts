/**
 * School (tenant) profile & settings.
 */
import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { schoolMutation, schoolQuery } from "./core/functions";
import { getSchoolSettings, requirePermission } from "./core/authorization";
import { invalid, notFound } from "./core/errors";
import { assertNonEmpty } from "./core/validators";
import { writeAudit } from "./model/audit";
import { canonicalSchoolCode, SCHOOL_CODE_RULES_TEXT, isReservedSchoolCode } from "./model/schoolLogin";
import { lifecycleOf } from "./model/schoolLifecycle";

/**
 * Public branding for the splash/login screens, resolved by slug (e.g. from
 * the subdomain or a deployment env var). Exposes only public fields.
 */
export const publicProfile = query({
  args: { slug: v.string() },
  handler: async (ctx, { slug }) => {
    const school = await ctx.db.query("schools").withIndex("by_slug", (q) => q.eq("slug", slug.trim().toLowerCase())).unique();
    if (!school || school.status !== "active") return null;
    return {
      name: school.name,
      shortName: school.shortName,
      tagline: school.tagline ?? null,
      logoUrl: school.logoStorageId ? await ctx.storage.getUrl(school.logoStorageId) : null,
    };
  },
});

/**
 * Sign-in page: whether to show the School code field. "required" as soon as
 * any school on this deployment has a sign-in code (centralized deployment);
 * "hidden" for a single-school / self-hosted deployment.
 */
export const signInOptions = query({
  args: {},
  handler: async (ctx) => {
    const withCode = await ctx.db.query("schools").withIndex("by_login_code", (q) => q.gt("loginCode", "")).first();
    return { schoolCode: withCode ? ("required" as const) : ("hidden" as const) };
  },
});

/**
 * Sign-in page: the school behind a typed school code, so the page can show
 * its name/logo before the password is sent. Public fields only.
 * `scoped`: Login IDs of this school are joined with the code at sign-in
 * (send `schoolCode` with the sign-in); otherwise send only the Login ID.
 */
export const findBySchoolCode = query({
  args: { code: v.string() },
  handler: async (ctx, { code }) => {
    const c = canonicalSchoolCode(code);
    if (!c) return { found: false as const };
    const school = await ctx.db.query("schools").withIndex("by_login_code", (q) => q.eq("loginCode", c)).first();
    if (!school || school.status === "archived") return { found: false as const };
    return {
      found: true as const,
      code: c,
      name: school.name,
      shortName: school.shortName,
      logoUrl: school.logoStorageId ? await ctx.storage.getUrl(school.logoStorageId) : null,
      // Sign-in only needs to know whether access is paused (suspended, or past a trial's read-only period).
      status: lifecycleOf(school, Date.now()).status === "suspended" ? ("suspended" as const) : ("active" as const),
      scoped: school.loginScope === "school",
    };
  },
});

/**
 * Platform/CLI only: give a school its sign-in code. `scoped` (school-scoped
 * Login IDs, "ASTER.TCH-00012") can only be switched on before the school has
 * any accounts — existing Login IDs are never rewritten here.
 *   npx convex run schools:setLoginCode '{"schoolId":"…","code":"ASTER","scoped":true}'
 */
export const setLoginCode = internalMutation({
  args: { schoolId: v.id("schools"), code: v.string(), scoped: v.boolean() },
  handler: async (ctx, { schoolId, code, scoped }) => {
    const school = await ctx.db.get(schoolId);
    if (!school) throw notFound("School");
    const c = canonicalSchoolCode(code);
    if (!c) throw invalid(`School code must be ${SCHOOL_CODE_RULES_TEXT}`, { code: "Invalid" });
    if (isReservedSchoolCode(c)) throw invalid(`${c} is reserved and cannot be a school code.`, { code: "Reserved" });
    const holder = await ctx.db.query("schools").withIndex("by_login_code", (q) => q.eq("loginCode", c)).first();
    if (holder && holder._id !== schoolId) throw invalid(`School code ${c} is already used by another school.`, { code: "Taken" });
    const wasScoped = school.loginScope === "school";
    if (scoped !== wasScoped) {
      const anyAccount = await ctx.db.query("schoolMemberships").withIndex("by_school_role", (q) => q.eq("schoolId", schoolId)).first();
      if (anyAccount) throw invalid("This school already has accounts; its Login IDs cannot switch between plain and school-scoped here.", { scoped: "School has accounts" });
    }
    if (wasScoped && school.loginCode && school.loginCode !== c) {
      throw invalid("A school-scoped school's code is part of every Login ID and cannot be changed here.", { code: "Locked" });
    }
    await ctx.db.patch(schoolId, { loginCode: c, loginScope: scoped ? "school" : undefined });
    await writeAudit(ctx, {
      schoolId, actor: null, action: "school.login_code_set", entity: { table: "schools", id: schoolId },
      summary: `Sign-in school code set to ${c}${scoped ? " (school-scoped Login IDs)" : ""}`, metadata: { code: c, scoped },
    });
    return { code: c, scoped };
  },
});

/** The caller's school profile + settings (any member). */
export const current = schoolQuery({
  args: {},
  handler: async (ctx) => {
    const school = await ctx.db.get(ctx.actor.schoolId);
    if (!school) throw notFound("School");
    const settings = await getSchoolSettings(ctx, school._id);
    const { _id, name, shortName, slug, code, timezone, locale, currency, tagline, address, phone, email, website, affiliation, principalName } = school;
    const logoUrl = school.logoStorageId ? await ctx.storage.getUrl(school.logoStorageId) : null;
    return {
      school: { _id, name, shortName, slug, code, timezone, locale, currency, tagline, address, phone, email, website, affiliation, principalName, logoUrl },
      settings: {
        currentAcademicYearId: settings.currentAcademicYearId ?? null,
        workingDays: settings.workingDays,
        attendance: settings.attendance,
        grading: settings.grading,
        notifications: settings.notifications,
      },
    };
  },
});

export const updateProfile = schoolMutation({
  args: {
    name: v.optional(v.string()),
    shortName: v.optional(v.string()),
    tagline: v.optional(v.string()),
    address: v.optional(v.string()),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    website: v.optional(v.string()),
    affiliation: v.optional(v.string()),
    principalName: v.optional(v.string()),
  },
  handler: async (ctx, patch) => {
    requirePermission(ctx.actor, "settings:manage");
    if (patch.name !== undefined) patch.name = assertNonEmpty(patch.name, "name", 120);
    if (patch.principalName !== undefined) patch.principalName = patch.principalName.trim().slice(0, 120) || undefined;
    if (patch.shortName !== undefined) patch.shortName = assertNonEmpty(patch.shortName, "shortName", 40);
    await ctx.db.patch(ctx.actor.schoolId, patch);
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "school.profile_updated",
      entity: { table: "schools", id: ctx.actor.schoolId }, summary: "Updated school profile", metadata: { fields: Object.keys(patch) },
    });
    return { ok: true };
  },
});

/** Logo files: raster images only (an SVG can carry script), up to 2 MB. */
const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_REJECTED = "The logo must be a PNG, JPEG or WebP image up to 2 MB.";
/** Why an uploaded file can't be a logo, or null when it can (from storage metadata). */
export function logoUploadProblem(meta: { contentType?: string; size: number }): string | null {
  return LOGO_TYPES.includes(meta.contentType ?? "") && meta.size > 0 && meta.size <= LOGO_MAX_BYTES ? null : LOGO_REJECTED;
}

/**
 * School logo, step 2 of the upload: the browser has POSTed the image to a URL
 * from files.generateUploadUrl and passes the storage id here. Type and size
 * come from Convex's own storage metadata. The previous logo file is deleted.
 */
export const setLogo = schoolMutation({
  args: { storageId: v.id("_storage") },
  handler: async (ctx, { storageId }) => {
    requirePermission(ctx.actor, "settings:manage");
    const meta = await ctx.db.system.get(storageId);
    if (!meta) throw notFound("Uploaded file");
    const problem = logoUploadProblem(meta);
    if (problem) {
      // Returned, not thrown: a throw would roll back this delete and leave the rejected file in storage.
      await ctx.storage.delete(storageId);
      return { ok: false as const, error: problem };
    }
    const school = await ctx.db.get(ctx.actor.schoolId);
    if (!school) throw notFound("School");
    if (school.logoStorageId === storageId) return { ok: true as const };
    const inUse = await ctx.db.query("files").withIndex("by_storage", (q) => q.eq("storageId", storageId)).first();
    if (inUse) throw invalid("This upload is already used by another file.");
    if (school.logoStorageId) {
      try { await ctx.storage.delete(school.logoStorageId); } catch { /* already gone */ }
    }
    await ctx.db.patch(ctx.actor.schoolId, { logoStorageId: storageId });
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "school.logo_updated",
      entity: { table: "schools", id: ctx.actor.schoolId }, summary: "Changed the school logo",
    });
    return { ok: true as const };
  },
});

/** Back to the default crest. */
export const removeLogo = schoolMutation({
  args: {},
  handler: async (ctx) => {
    requirePermission(ctx.actor, "settings:manage");
    const school = await ctx.db.get(ctx.actor.schoolId);
    if (!school) throw notFound("School");
    if (!school.logoStorageId) return { ok: true };
    try { await ctx.storage.delete(school.logoStorageId); } catch { /* already gone */ }
    await ctx.db.patch(ctx.actor.schoolId, { logoStorageId: undefined });
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "school.logo_removed",
      entity: { table: "schools", id: ctx.actor.schoolId }, summary: "Removed the school logo",
    });
    return { ok: true };
  },
});

export const updateSettings = schoolMutation({
  args: {
    workingDays: v.optional(v.array(v.number())),
    attendance: v.optional(v.object({ lateCountsAsPresent: v.boolean(), lowAttendanceThreshold: v.number() })),
    grading: v.optional(v.object({ scheme: v.string(), passPercentage: v.number() })),
    notifications: v.optional(v.object({
      attendanceAlerts: v.boolean(), feeReminders: v.boolean(), homeworkAlerts: v.boolean(), examAlerts: v.boolean(), noticeAlerts: v.boolean(),
    })),
  },
  handler: async (ctx, patch) => {
    requirePermission(ctx.actor, "settings:manage");
    if (patch.workingDays && (patch.workingDays.length === 0 || patch.workingDays.some((d) => !Number.isInteger(d) || d < 0 || d > 6))) {
      throw invalid("workingDays must contain weekday numbers 0–6", { workingDays: "Invalid" });
    }
    if (patch.attendance && (patch.attendance.lowAttendanceThreshold < 50 || patch.attendance.lowAttendanceThreshold > 100)) {
      throw invalid("Threshold must be between 50 and 100", { lowAttendanceThreshold: "50–100" });
    }
    if (patch.grading && (patch.grading.passPercentage < 0 || patch.grading.passPercentage > 100)) {
      throw invalid("Pass percentage must be between 0 and 100", { passPercentage: "0–100" });
    }
    const settings = await getSchoolSettings(ctx, ctx.actor.schoolId);
    await ctx.db.patch(settings._id, patch);
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "school.settings_updated",
      entity: { table: "schoolSettings", id: settings._id }, summary: "Updated school settings", metadata: { fields: Object.keys(patch) },
    });
    return { ok: true };
  },
});
