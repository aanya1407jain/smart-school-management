/**
 * Platform console backend (Part C of docs/contracts/TEACHER_CHECKIN_AND_PLATFORM.md).
 *
 * Used by platform operators only (convex/model/platform.ts): every function
 * here calls requireOperator, and operators cannot call any school function.
 *
 *   me                     session for the /platform pages (never throws)
 *   listSchools / getSchool
 *   createSchool           school + first administrator (temporary password, shown once)
 *   extendTrial / setPlan / makeReadOnly / suspend / reactivate / setModules
 *   exportSchool           all of a school's records as JSON lines (download link)
 *   deleteSchool           after suspend + a recent export; purge runs in batches (platformPurge.ts)
 *   listLeads / updateLead website trial/demo requests (convex/leads.ts)
 *   auditLog               what operators did
 *
 * Operators are created from the CLI only:
 *   npx convex run platform:createOperator '{"displayName":"Asha (Support)"}'
 *   → { schoolCode: "PLATFORM", loginId: "OPS-001", temporaryPassword }  (must be changed at first sign-in)
 */
import { customAction, customMutation, customQuery } from "convex-helpers/server/customFunctions";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { action, internalAction, internalMutation, internalQuery, mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import { getCurrentUser, passwordChangePending } from "./core/actor";
import { conflict, invalid, notFound } from "./core/errors";
import { MODULE_KEYS, vModuleKey } from "./core/modules";
import { assertNonEmpty } from "./core/validators";
import { generateSecurePassword, provisionAccount } from "./model/accounts";
import { writeAudit } from "./model/audit";
import { enabledList, moduleStateOf, applyModuleSelection } from "./model/modules";
import { isPlatformLoginId, operatorOf, PLATFORM_LOGIN_PREFIX, requireOperator, writePlatformAudit, type Operator } from "./model/platform";
import { DAY_MS, deletionDueAt, lifecycleOf, TRIAL_DEFAULT_DAYS, type LifecycleStatus } from "./model/schoolLifecycle";
import { canonicalSchoolCode, isReservedSchoolCode, localLoginId, PLATFORM_LOGIN_CODE, SCHOOL_CODE_RULES_TEXT } from "./model/schoolLogin";
import { createSchoolWithAdmin, currentAcademicYear } from "./model/schoolSetup";
import { EXPORT_TABLES } from "./model/schoolTables";

// ------------------------------------------------------------------ builders

const platformQuery = customQuery(query, {
  args: {},
  input: async (ctx) => ({ ctx: { operator: await requireOperator(ctx) }, args: {} }),
});
const platformMutation = customMutation(mutation, {
  args: {},
  input: async (ctx) => ({ ctx: { operator: await requireOperator(ctx) }, args: {} }),
});
/** Actions authorize inside the internal functions they call (the caller's identity is propagated). */
const platformAction = customAction(action, { args: {}, input: async () => ({ ctx: {}, args: {} }) });

const MAX_SCHOOLS_LISTED = 2000;
const COUNT_CAP = 10_000;
const EXPORT_MAX_AGE_FOR_DELETE_MS = 7 * DAY_MS;
const vPlanChoice = v.union(v.literal("trial"), v.literal("paid"), v.literal("self_hosted"));
const vLifecycleStatus = v.union(v.literal("active"), v.literal("trial"), v.literal("read_only"), v.literal("suspended"));

// ------------------------------------------------------------------ session

/** The /platform session. Never throws, so the page can show the right state. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return { status: "signedOut" as const };
    const op = await operatorOf(ctx, user._id);
    if (!op) return { status: "notOperator" as const };
    const operator = { displayName: op.displayName, loginId: localLoginId(PLATFORM_LOGIN_CODE, op.loginId), schoolCode: PLATFORM_LOGIN_CODE };
    if (passwordChangePending(user)) return { status: "passwordChangeRequired" as const, operator };
    return { status: "signedIn" as const, operator };
  },
});

// ------------------------------------------------------------------ reading

async function countUpTo(ctx: QueryCtx, schoolId: Id<"schools">, table: "students" | "teachers") {
  const rows = table === "students"
    ? await ctx.db.query("students").withIndex("by_school_status_name", (q) => q.eq("schoolId", schoolId).eq("status", "active")).take(COUNT_CAP + 1)
    : await ctx.db.query("teachers").withIndex("by_school_status", (q) => q.eq("schoolId", schoolId).eq("status", "active")).take(COUNT_CAP + 1);
  return rows.length;
}

async function schoolRow(ctx: QueryCtx, s: Doc<"schools">, now: number) {
  const l = lifecycleOf(s, now);
  const purged = s.deletion?.purgedAt !== undefined;
  return {
    schoolId: s._id,
    code: s.loginCode ?? null,
    name: s.name,
    city: s.city ?? null,
    state: s.state ?? null,
    status: l.status,
    reason: l.reason,
    plan: l.plan,
    trialEndsAt: l.trialEndsAt,
    daysLeft: l.daysLeft,
    /** Capped at 10,000 ("10000+" in the UI when equal to 10001). */
    students: purged ? 0 : await countUpTo(ctx, s._id, "students"),
    teachers: purged ? 0 : await countUpTo(ctx, s._id, "teachers"),
    createdAt: s.createdAt ?? s._creationTime,
    deleted: s.deletion ? (purged ? ("purged" as const) : ("purging" as const)) : null,
    /** Suspended long enough that its data should now be exported and deleted (null = not yet / not suspended). */
    deletionDueAt: s.deletion ? null : deletionDueAt(s, now),
  };
}

export const listSchools = platformQuery({
  args: { search: v.optional(v.string()), status: v.optional(vLifecycleStatus) },
  handler: async (ctx, { search, status }) => {
    const now = Date.now();
    const term = search?.trim().toLowerCase() ?? "";
    const schools = await ctx.db.query("schools").order("desc").take(MAX_SCHOOLS_LISTED);
    const rows = [];
    for (const s of schools) {
      if (term && !`${s.name} ${s.loginCode ?? ""} ${s.city ?? ""} ${s.state ?? ""}`.toLowerCase().includes(term)) continue;
      if (status && lifecycleOf(s, now).status !== (status as LifecycleStatus)) continue;
      rows.push(await schoolRow(ctx, s, now));
    }
    return rows;
  },
});

export const getSchool = platformQuery({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const s = await ctx.db.get(schoolId);
    if (!s) throw notFound("School");
    const now = Date.now();
    const prefix = s.loginScope === "school" ? (s.loginCode ?? null) : null;
    const admins = (await ctx.db.query("schoolMemberships").withIndex("by_school_role", (q) => q.eq("schoolId", schoolId).eq("role", "admin")).take(50))
      .map((m) => ({ displayName: m.displayName, loginId: m.loginId ? localLoginId(prefix, m.loginId) : null, status: m.status }));
    const exports = await ctx.db.query("schoolExports").withIndex("by_school_created", (q) => q.eq("schoolId", schoolId)).order("desc").take(5);
    const log = await ctx.db.query("platformAuditLogs").withIndex("by_school_at", (q) => q.eq("schoolId", schoolId)).order("desc").take(30);
    const modules = await moduleStateOf(ctx, schoolId);
    return {
      ...(await schoolRow(ctx, s, now)),
      lifecycle: lifecycleOf(s, now),
      board: s.affiliation ?? null,
      phone: s.phone ?? null,
      email: s.email ?? null,
      address: s.address ?? null,
      scopedLoginIds: s.loginScope === "school",
      modules: enabledList(modules),
      admins,
      licence: s.licence ?? null,
      lastExportAt: s.lastExportAt ?? null,
      exports: exports.map((e) => ({ exportId: e._id, createdAt: e.createdAt, rows: e.rows, bytes: e.bytes })),
      log: log.map((e) => ({ at: e.at, action: e.action, summary: e.summary, by: e.actorName ?? null })),
      canDelete: !s.deletion && s.status === "suspended" && (s.lastExportAt ?? 0) >= now - EXPORT_MAX_AGE_FOR_DELETE_MS,
    };
  },
});

// ------------------------------------------------------------------ create

const vCreateSchool = {
  name: v.string(),
  /** School code people type at sign-in, e.g. "ASTER" (3–10 letters/digits, starting with a letter). */
  code: v.string(),
  city: v.string(),
  state: v.string(),
  board: v.optional(v.string()),
  adminName: v.string(),
  adminEmail: v.optional(v.string()),
  adminPhone: v.optional(v.string()),
  modules: v.optional(v.array(vModuleKey)),
  plan: v.union(v.literal("trial"), v.literal("paid")),
  trialDays: v.optional(v.number()),
  /** Website request this school came from (marked "converted"). */
  leadId: v.optional(v.id("leads")),
};

function trialDaysOf(days: number | undefined) {
  const d = days ?? TRIAL_DEFAULT_DAYS;
  if (!Number.isInteger(d) || d < 1 || d > 365) throw invalid("Trial length must be 1–365 days.", { trialDays: "1–365" });
  return d;
}

export const createSchoolRecord = internalMutation({
  args: vCreateSchool,
  handler: async (ctx, a) => {
    const operator = await requireOperator(ctx);
    const code = canonicalSchoolCode(a.code);
    if (!code) throw invalid(`School code must be ${SCHOOL_CODE_RULES_TEXT}`, { code: "Invalid" });
    if (isReservedSchoolCode(code)) throw invalid(`${code} is reserved and cannot be a school code.`, { code: "Reserved" });
    if (await ctx.db.query("schools").withIndex("by_login_code", (q) => q.eq("loginCode", code)).first()) {
      throw invalid(`School code ${code} is already used by another school.`, { code: "Taken" });
    }
    const name = assertNonEmpty(a.name, "name", 160);
    const city = assertNonEmpty(a.city, "city", 80);
    const state = assertNonEmpty(a.state, "state", 80);
    const email = a.adminEmail?.trim() || undefined;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalid("Enter a valid email address.", { adminEmail: "Invalid" });
    const now = Date.now();
    const trialEndsAt = a.plan === "trial" ? now + trialDaysOf(a.trialDays) * DAY_MS : undefined;
    const lead = a.leadId ? await ctx.db.get(a.leadId) : null;
    if (a.leadId && !lead) throw notFound("Request");

    const { schoolId, loginId } = await createSchoolWithAdmin(ctx, {
      school: {
        name, shortName: name.length > 60 ? name.slice(0, 60).trim() : name,
        code: code.slice(0, 8), slug: code.toLowerCase(),
        timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR",
        address: `${city}, ${state}`,
        ...(a.board?.trim() ? { affiliation: a.board.trim().slice(0, 80) } : {}),
        ...(a.adminPhone?.trim() ? { phone: a.adminPhone.trim().slice(0, 20) } : {}),
        ...(email ? { email } : {}),
      },
      // New schools on the shared platform always use school-scoped Login IDs (ASTER.ADMIN-001).
      extras: { loginCode: code, loginScope: "school", plan: a.plan, ...(trialEndsAt ? { trialEndsAt } : {}), city, state, createdAt: now },
      academicYear: currentAcademicYear(now),
      admin: { displayName: a.adminName, ...(email ? { email } : {}) },
      ...(a.modules ? { modules: a.modules } : {}),
      updatedBy: `platform:${operator.loginId}`,
    });
    if (lead) await ctx.db.patch(lead._id, { status: "converted", schoolId, updatedAt: now });
    const summary = `School ${name} (${code}) created${a.plan === "trial" ? ` with a ${trialDaysOf(a.trialDays)}-day trial` : " (paid)"}`;
    await writePlatformAudit(ctx, operator, { action: "platform.school_created", schoolId, summary, metadata: { code, plan: a.plan, modules: a.modules ?? [...MODULE_KEYS] } });
    await writeAudit(ctx, { schoolId, actor: null, action: "school.created", entity: { table: "schools", id: schoolId }, summary: `${summary} by the platform team` });
    return { schoolId, loginId, code };
  },
});

/** Create a school and its first administrator. The temporary password is returned once — show it, never store it. */
export const createSchool = platformAction({
  args: vCreateSchool,
  handler: async (ctx, a): Promise<{ schoolId: Id<"schools">; schoolCode: string; adminLoginId: string; temporaryPassword: string }> => {
    const created: { schoolId: Id<"schools">; loginId: string; code: string } = await ctx.runMutation(internal.platform.createSchoolRecord, a);
    const temporaryPassword = generateSecurePassword();
    await provisionAccount(ctx, { loginId: created.loginId, password: temporaryPassword, requiresPasswordChange: true });
    return { schoolId: created.schoolId, schoolCode: created.code, adminLoginId: localLoginId(created.code, created.loginId), temporaryPassword };
  },
});

// ------------------------------------------------------------------ lifecycle actions

async function liveSchool(ctx: QueryCtx, schoolId: Id<"schools">) {
  const s = await ctx.db.get(schoolId);
  if (!s) throw notFound("School");
  if (s.deletion) throw conflict("This school has been deleted.");
  return s;
}

async function logBoth(ctx: MutationCtx, operator: Operator, school: Doc<"schools">, action: string, summary: string, metadata?: Record<string, unknown>) {
  await writePlatformAudit(ctx, operator, { action: `platform.${action}`, schoolId: school._id, summary: `${school.name}: ${summary}`, ...(metadata ? { metadata } : {}) });
  await writeAudit(ctx, { schoolId: school._id, actor: null, action: `school.${action}`, entity: { table: "schools", id: school._id }, summary: `${summary} (platform team)`, ...(metadata ? { metadata } : {}) });
}

const reasonArg = { reason: v.optional(v.string()) };
const cleanReason = (r?: string) => (r?.trim() ? r.trim().slice(0, 300) : undefined);

export const extendTrial = platformMutation({
  args: { schoolId: v.id("schools"), days: v.number() },
  handler: async (ctx, { schoolId, days }) => {
    const s = await liveSchool(ctx, schoolId);
    if (s.plan !== "trial") throw invalid("This school is not on a trial.");
    if (!Number.isInteger(days) || days < 1 || days > 365) throw invalid("Add 1–365 days.", { days: "1–365" });
    const now = Date.now();
    const trialEndsAt = Math.max(s.trialEndsAt ?? now, now) + days * DAY_MS;
    await ctx.db.patch(schoolId, { trialEndsAt });
    await logBoth(ctx, ctx.operator, s, "trial_extended", `trial extended by ${days} days to ${new Date(trialEndsAt).toISOString().slice(0, 10)}`, { days, trialEndsAt });
    return lifecycleOf({ ...s, trialEndsAt }, now);
  },
});

export const setPlan = platformMutation({
  args: { schoolId: v.id("schools"), plan: vPlanChoice, trialDays: v.optional(v.number()) },
  handler: async (ctx, { schoolId, plan, trialDays }) => {
    const s = await liveSchool(ctx, schoolId);
    const now = Date.now();
    const patch = plan === "trial"
      ? { plan, trialEndsAt: now + trialDaysOf(trialDays) * DAY_MS }
      : { plan, trialEndsAt: undefined };
    await ctx.db.patch(schoolId, patch);
    await logBoth(ctx, ctx.operator, s, "plan_changed", `plan changed from ${s.plan ?? "paid"} to ${plan}`, { from: s.plan ?? "paid", to: plan });
    return lifecycleOf({ ...s, ...patch }, now);
  },
});

export const makeReadOnly = platformMutation({
  args: { schoolId: v.id("schools"), ...reasonArg },
  handler: async (ctx, { schoolId, reason }) => {
    const s = await liveSchool(ctx, schoolId);
    const now = Date.now();
    await ctx.db.patch(schoolId, { readOnlySince: s.readOnlySince ?? now });
    await logBoth(ctx, ctx.operator, s, "made_read_only", "made read-only", { reason: cleanReason(reason) ?? null });
    return lifecycleOf({ ...s, readOnlySince: s.readOnlySince ?? now }, now);
  },
});

export const suspend = platformMutation({
  args: { schoolId: v.id("schools"), ...reasonArg },
  handler: async (ctx, { schoolId, reason }) => {
    const s = await liveSchool(ctx, schoolId);
    const now = Date.now();
    await ctx.db.patch(schoolId, { status: "suspended", suspendedAt: now });
    await logBoth(ctx, ctx.operator, s, "suspended", "access suspended", { reason: cleanReason(reason) ?? null });
    return lifecycleOf({ ...s, status: "suspended", suspendedAt: now }, now);
  },
});

/** Undo "Make read-only" / "Suspend". A trial that has run out also needs Extend trial or a plan change. */
export const reactivate = platformMutation({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    const s = await liveSchool(ctx, schoolId);
    await ctx.db.patch(schoolId, { status: "active", readOnlySince: undefined, suspendedAt: undefined });
    await logBoth(ctx, ctx.operator, s, "reactivated", "access reactivated");
    return lifecycleOf({ ...s, status: "active", readOnlySince: undefined, suspendedAt: undefined }, Date.now());
  },
});

export const setModules = platformMutation({
  args: { schoolId: v.id("schools"), modules: v.array(vModuleKey) },
  handler: async (ctx, { schoolId, modules }) => {
    const s = await liveSchool(ctx, schoolId);
    const result = await applyModuleSelection(ctx, { schoolId, enabled: modules, updatedBy: `platform:${ctx.operator.loginId}`, reason: "Changed in the platform console" });
    await writePlatformAudit(ctx, ctx.operator, { action: "platform.modules_set", schoolId, summary: `${s.name}: modules set to ${result.enabled.join(", ") || "none"}` });
    return { enabled: result.enabled };
  },
});

// ------------------------------------------------------------------ export

export const exportStart = internalQuery({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }) => {
    await requireOperator(ctx);
    const s = await ctx.db.get(schoolId);
    if (!s) throw notFound("School");
    if (s.deletion?.purgedAt) throw conflict("This school's data has already been deleted.");
    return { school: s };
  },
});

/** One page of a school's rows in one table (operators only). */
export const exportPage = internalQuery({
  args: { schoolId: v.id("schools"), table: v.string(), cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { schoolId, table, cursor }) => {
    await requireOperator(ctx);
    if (!(EXPORT_TABLES as readonly string[]).includes(table)) throw invalid("Unknown table.");
    const page = await ctx.db
      .query(table as (typeof EXPORT_TABLES)[number])
      .filter((q) => q.eq(q.field("schoolId"), schoolId))
      .paginate({ cursor, numItems: 500 });
    return { rows: page.page, cursor: page.continueCursor, isDone: page.isDone };
  },
});

export const recordExport = internalMutation({
  args: { schoolId: v.id("schools"), storageId: v.id("_storage"), rows: v.number(), bytes: v.number() },
  handler: async (ctx, { schoolId, storageId, rows, bytes }) => {
    const operator = await requireOperator(ctx);
    const s = await ctx.db.get(schoolId);
    if (!s) throw notFound("School");
    const now = Date.now();
    const exportId = await ctx.db.insert("schoolExports", { schoolId, storageId, createdAt: now, createdBy: operator.userId, rows, bytes });
    await ctx.db.patch(schoolId, { lastExportAt: now });
    await writePlatformAudit(ctx, operator, { action: "platform.school_exported", schoolId, summary: `${s.name}: data exported (${rows} records)`, metadata: { rows, bytes } });
    return exportId;
  },
});

/**
 * Export every record of the school as JSON lines ({"table": …, "doc": …} per
 * line, the school row first). Sign-in secrets (password hashes, one-time
 * codes) are never included; uploaded files are listed by id, not copied.
 * Returns a download link (also available later from getSchool → exports / exportUrl).
 */
export const exportSchool = platformAction({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }): Promise<{ exportId: Id<"schoolExports">; url: string | null; rows: number; bytes: number }> => {
    const { school }: { school: Doc<"schools"> } = await ctx.runQuery(internal.platform.exportStart, { schoolId });
    const lines: string[] = [JSON.stringify({ table: "schools", doc: school })];
    for (const table of EXPORT_TABLES) {
      let cursor: string | null = null;
      for (;;) {
        const page: { rows: unknown[]; cursor: string; isDone: boolean } = await ctx.runQuery(internal.platform.exportPage, { schoolId, table, cursor });
        for (const doc of page.rows) lines.push(JSON.stringify({ table, doc }));
        if (page.isDone) break;
        cursor = page.cursor;
      }
    }
    const body = lines.join("\n") + "\n";
    const blob = new Blob([body], { type: "application/x-ndjson" });
    const storageId = await ctx.storage.store(blob);
    const exportId: Id<"schoolExports"> = await ctx.runMutation(internal.platform.recordExport, { schoolId, storageId, rows: lines.length, bytes: blob.size });
    return { exportId, url: await ctx.storage.getUrl(storageId), rows: lines.length, bytes: blob.size };
  },
});

/** A fresh download link for an earlier export. */
export const exportUrl = platformQuery({
  args: { exportId: v.id("schoolExports") },
  handler: async (ctx, { exportId }) => {
    const e = await ctx.db.get(exportId);
    if (!e) throw notFound("Export");
    return { url: await ctx.storage.getUrl(e.storageId) };
  },
});

// ------------------------------------------------------------------ delete

/**
 * Permanently delete a school's data. Allowed only when the school is
 * suspended and was exported in the last 7 days; the operator must type the
 * school code. Records are removed in batches in the background
 * (platformPurge.ts); the school row stays as a tombstone (name, code, dates).
 */
export const deleteSchool = platformMutation({
  args: { schoolId: v.id("schools"), confirmCode: v.string() },
  handler: async (ctx, { schoolId, confirmCode }) => {
    const s = await liveSchool(ctx, schoolId);
    const now = Date.now();
    const expected = s.loginCode ?? s.code;
    if (canonicalSchoolCode(confirmCode) !== expected && confirmCode.trim().toUpperCase() !== expected) {
      throw invalid(`Type the school code (${expected}) to confirm.`, { confirmCode: "Does not match" });
    }
    if (s.status !== "suspended") throw invalid("Suspend the school before deleting it.");
    if ((s.lastExportAt ?? 0) < now - EXPORT_MAX_AGE_FOR_DELETE_MS) throw invalid("Export the school's data first (within the last 7 days).");
    await ctx.db.patch(schoolId, { status: "archived", deletion: { requestedAt: now, requestedBy: ctx.operator.userId } });
    await writePlatformAudit(ctx, ctx.operator, { action: "platform.school_deleted", schoolId, summary: `${s.name} (${expected}): deletion started` });
    await ctx.scheduler.runAfter(0, internal.platformPurge.purgeStep, { schoolId, tableIndex: 0 });
    return { deleting: true };
  },
});

// ------------------------------------------------------------------ website requests

const vLeadStatus = v.union(v.literal("new"), v.literal("contacted"), v.literal("converted"), v.literal("closed"));

export const listLeads = platformQuery({
  args: { status: v.optional(vLeadStatus) },
  handler: async (ctx, { status }) => {
    const rows = status
      ? await ctx.db.query("leads").withIndex("by_status_created", (q) => q.eq("status", status)).order("desc").take(500)
      : await ctx.db.query("leads").withIndex("by_created").order("desc").take(500);
    return rows.map((l) => ({
      leadId: l._id, kind: l.kind, name: l.name, role: l.role, schoolName: l.schoolName, city: l.city, state: l.state,
      studentBand: l.studentBand, phone: l.phone, email: l.email, modules: l.modules, message: l.message ?? null,
      status: l.status, note: l.note ?? null, createdAt: l.createdAt, schoolId: l.schoolId ?? null,
    }));
  },
});

export const updateLead = platformMutation({
  args: { leadId: v.id("leads"), status: vLeadStatus, note: v.optional(v.string()) },
  handler: async (ctx, { leadId, status, note }) => {
    const lead = await ctx.db.get(leadId);
    if (!lead) throw notFound("Request");
    await ctx.db.patch(leadId, { status, ...(note !== undefined ? { note: note.trim().slice(0, 1000) } : {}), updatedAt: Date.now() });
    await writePlatformAudit(ctx, ctx.operator, { action: "platform.lead_updated", summary: `Request from ${lead.schoolName}: ${status}` });
    return { ok: true as const };
  },
});

export const auditLog = platformQuery({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("platformAuditLogs").withIndex("by_at").order("desc").take(200);
    return rows.map((e) => ({ at: e.at, action: e.action, summary: e.summary, by: e.actorName ?? null, schoolId: e.schoolId ?? null }));
  },
});

// ------------------------------------------------------------------ operators (CLI only)

export const reserveOperator = internalMutation({
  args: { displayName: v.string(), email: v.optional(v.string()) },
  handler: async (ctx, { displayName, email }) => {
    const existing = await ctx.db.query("platformOperators").collect();
    const n = existing.length + 1;
    const loginId = `${PLATFORM_LOGIN_PREFIX}OPS-${String(n).padStart(3, "0")}`;
    if (existing.some((o) => o.loginId === loginId) || (await ctx.db.query("users").withIndex("by_login_id", (q) => q.eq("loginId", loginId)).first())) {
      throw conflict(`Login ID ${loginId} is already in use.`);
    }
    await ctx.db.insert("platformOperators", {
      loginId, displayName: assertNonEmpty(displayName, "displayName", 120), status: "invited", createdAt: Date.now(),
      ...(email?.trim() ? { email: email.trim() } : {}),
    });
    return { loginId };
  },
});

/** CLI: create a platform operator. Returns the sign-in details once (temporary password). */
export const createOperator = internalAction({
  args: { displayName: v.string(), email: v.optional(v.string()) },
  handler: async (ctx, args): Promise<{ schoolCode: string; loginId: string; temporaryPassword: string }> => {
    const { loginId }: { loginId: string } = await ctx.runMutation(internal.platform.reserveOperator, args);
    const temporaryPassword = generateSecurePassword();
    await provisionAccount(ctx, { loginId, password: temporaryPassword, requiresPasswordChange: true });
    return { schoolCode: PLATFORM_LOGIN_CODE, loginId: localLoginId(PLATFORM_LOGIN_CODE, loginId), temporaryPassword };
  },
});

/** CLI: disable or re-enable an operator (signs nothing out by itself; requireOperator refuses at once). */
export const setOperatorStatus = internalMutation({
  args: { loginId: v.string(), status: v.union(v.literal("active"), v.literal("disabled")) },
  handler: async (ctx, { loginId, status }) => {
    const full = isPlatformLoginId(loginId.toUpperCase()) ? loginId.toUpperCase() : `${PLATFORM_LOGIN_PREFIX}${loginId.toUpperCase()}`;
    const op = await ctx.db.query("platformOperators").withIndex("by_login_id", (q) => q.eq("loginId", full)).first();
    if (!op || op.status === "invited") throw notFound("Operator");
    await ctx.db.patch(op._id, { status });
    await writePlatformAudit(ctx, null, { action: `platform.operator_${status === "active" ? "enabled" : "disabled"}`, summary: `Platform operator ${full} ${status === "active" ? "enabled" : "disabled"}` });
    return { loginId: full, status };
  },
});
