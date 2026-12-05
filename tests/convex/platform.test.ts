/**
 * Platform console (convex/platform.ts): operators only, schools created with
 * a trial and a first admin, lifecycle actions, export, and delete (purge).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { DAY_MS, TRIAL_DEFAULT_DAYS } from "../../convex/model/schoolLifecycle";
import { EXPORT_TABLES, NOT_EXPORTED_SCHOOL_TABLES } from "../../convex/model/schoolTables";
import { as, createSchool, enableSignIn, errorCode, makeTest, type T } from "./fixtures";

beforeAll(() => enableSignIn());
afterEach(() => { vi.useRealTimers(); });

const signIn = async (t: T, params: Record<string, string>) => {
  try {
    const r = (await t.action(api.auth.signIn, { provider: "password", params: { flow: "signIn", ...params } })) as { tokens?: { token: string } | null };
    return r.tokens?.token ? "OK" : "NO_TOKEN";
  } catch (e) {
    return (e as { data?: { code?: string } }).data?.code ?? (e instanceof Error ? e.message : String(e));
  }
};

/** A platform operator with their first password already changed. */
async function operator(t: T) {
  const created = await t.action(internal.platform.createOperator, { displayName: "Asha (Support)" });
  const userId = await t.run(async (ctx) => {
    const u = (await ctx.db.query("users").withIndex("by_login_id", (q) => q.eq("loginId", `PLATFORM.${created.loginId}`)).first())!;
    await ctx.db.patch(u._id, { requiresPasswordChange: undefined });
    return u._id;
  });
  return { created, userId, op: await as(t, userId) };
}

const newSchool = { name: "Aster Academy", code: "aster", city: "Indore", state: "Madhya Pradesh", board: "CBSE", adminName: "Rajesh Sharma", adminEmail: "office@aster.test", plan: "trial" as const };

describe("operators", () => {
  test("operators sign in with school code PLATFORM; must change the first password", async () => {
    const t = makeTest();
    const created = await t.action(internal.platform.createOperator, { displayName: "Asha" });
    expect(created).toMatchObject({ schoolCode: "PLATFORM", loginId: "OPS-001" });
    expect(await signIn(t, { schoolCode: "PLATFORM", loginId: "ops-001", password: created.temporaryPassword })).toBe("OK");
    const userId = await t.run(async (ctx) => (await ctx.db.query("users").withIndex("by_login_id", (q) => q.eq("loginId", "PLATFORM.OPS-001")).first())!._id);
    const op = await as(t, userId);
    expect(await op.query(api.platform.me, {})).toMatchObject({ status: "passwordChangeRequired" });
    expect(await errorCode(op.query(api.platform.listSchools, {}))).toBe("PASSWORD_CHANGE_REQUIRED");
  });

  test("only operators reach the console; operators reach no school data", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const admin = await as(t, A.users.admin);
    expect(await errorCode(admin.query(api.platform.listSchools, {}))).toBe("FORBIDDEN");
    expect(await admin.query(api.platform.me, {})).toEqual({ status: "notOperator" });
    expect(await t.query(api.platform.me, {})).toEqual({ status: "signedOut" });
    const { op } = await operator(t);
    expect(await op.query(api.platform.me, {})).toMatchObject({ status: "signedIn", operator: { loginId: "OPS-001", schoolCode: "PLATFORM" } });
    expect(await errorCode(op.query(api.schools.current, {}))).toBe("NO_SCHOOL_ACCESS");
  });

  test("a disabled operator is refused at once", async () => {
    const t = makeTest();
    const { op } = await operator(t);
    await t.mutation(internal.platform.setOperatorStatus, { loginId: "OPS-001", status: "disabled" });
    expect(await errorCode(op.query(api.platform.listSchools, {}))).toBe("FORBIDDEN");
  });
});

describe("creating schools", () => {
  test("school + trial + first admin; the admin signs in with School code + Login ID", async () => {
    const t = makeTest();
    const { op } = await operator(t);
    const r = await op.action(api.platform.createSchool, { ...newSchool, modules: ["students", "attendance"] });
    expect(r).toMatchObject({ schoolCode: "ASTER", adminLoginId: "ADMIN-001" });
    expect(await signIn(t, { schoolCode: "aster", loginId: "admin-001", password: r.temporaryPassword })).toBe("OK");

    const detail = await op.query(api.platform.getSchool, { schoolId: r.schoolId });
    expect(detail).toMatchObject({ code: "ASTER", status: "trial", plan: "trial", daysLeft: TRIAL_DEFAULT_DAYS, board: "CBSE", scopedLoginIds: true, modules: ["students", "attendance"], city: "Indore" });
    expect(detail.admins).toEqual([{ displayName: "Rajesh Sharma", loginId: "ADMIN-001", status: "active" }]);
    const list = await op.query(api.platform.listSchools, { search: "indore" });
    expect(list.map((s) => s.code)).toEqual(["ASTER"]);
    expect(await op.query(api.platform.listSchools, { status: "active" })).toEqual([]);
  });

  test("codes are unique, valid and not reserved; paid schools have no trial", async () => {
    const t = makeTest();
    const { op } = await operator(t);
    await op.action(api.platform.createSchool, newSchool);
    expect(await errorCode(op.action(api.platform.createSchool, { ...newSchool, name: "Other" }))).toBe("INVALID_ARGUMENT");
    expect(await errorCode(op.action(api.platform.createSchool, { ...newSchool, code: "PLATFORM" }))).toBe("INVALID_ARGUMENT");
    expect(await errorCode(op.action(api.platform.createSchool, { ...newSchool, code: "1X" }))).toBe("INVALID_ARGUMENT");
    const paid = await op.action(api.platform.createSchool, { ...newSchool, code: "BLUE", plan: "paid" });
    expect(await op.query(api.platform.getSchool, { schoolId: paid.schoolId })).toMatchObject({ status: "active", plan: "paid", trialEndsAt: null });
  });

  test("a website request becomes the school and is marked converted", async () => {
    const t = makeTest();
    const { op } = await operator(t);
    await t.mutation(api.leads.submit, { kind: "trial", name: "Rajesh", role: "Principal", schoolName: "Aster Academy", city: "Indore", state: "MP", studentBand: "300_1000", phone: "9876543210", email: "r@aster.test" });
    const [lead] = await op.query(api.platform.listLeads, {});
    const r = await op.action(api.platform.createSchool, { ...newSchool, leadId: lead.leadId });
    expect((await op.query(api.platform.listLeads, {}))[0]).toMatchObject({ status: "converted", schoolId: r.schoolId });
  });
});

describe("lifecycle actions", () => {
  test("extend, read-only, suspend, reactivate, plan, modules — each audited", async () => {
    const t = makeTest();
    const { op } = await operator(t);
    const { schoolId } = await op.action(api.platform.createSchool, newSchool);
    expect(await op.mutation(api.platform.extendTrial, { schoolId, days: 30 })).toMatchObject({ status: "trial", daysLeft: TRIAL_DEFAULT_DAYS + 30 });
    expect(await op.mutation(api.platform.makeReadOnly, { schoolId, reason: "Unpaid" })).toMatchObject({ status: "read_only", reason: "operator" });
    expect(await op.mutation(api.platform.suspend, { schoolId })).toMatchObject({ status: "suspended" });
    const suspendedRow = (await op.query(api.platform.listSchools, {})).find((r) => r.schoolId === schoolId);
    expect(suspendedRow?.deletionDueAt).toEqual(expect.any(Number));
    expect(await t.query(api.schools.findBySchoolCode, { code: "ASTER" })).toMatchObject({ status: "suspended" });
    expect(await op.mutation(api.platform.reactivate, { schoolId })).toMatchObject({ status: "trial" });
    expect(await op.mutation(api.platform.setPlan, { schoolId, plan: "paid" })).toMatchObject({ status: "active", plan: "paid" });
    expect(await errorCode(op.mutation(api.platform.extendTrial, { schoolId, days: 5 }))).toBe("INVALID_ARGUMENT");
    expect(await op.mutation(api.platform.setModules, { schoolId, modules: ["students", "finance"] })).toEqual({ enabled: ["students", "finance"] });
    const detail = await op.query(api.platform.getSchool, { schoolId });
    expect(detail.log.map((e) => e.action)).toEqual(expect.arrayContaining(["platform.trial_extended", "platform.made_read_only", "platform.suspended", "platform.reactivated", "platform.plan_changed", "platform.modules_set", "platform.school_created"]));
    const schoolLog = await t.run((ctx) => ctx.db.query("auditLogs").withIndex("by_school", (q) => q.eq("schoolId", schoolId)).collect());
    expect(schoolLog.map((e) => e.action)).toEqual(expect.arrayContaining(["school.suspended", "school.reactivated"]));
  });

  test("a suspended school's admin cannot sign in", async () => {
    const t = makeTest();
    const { op } = await operator(t);
    const r = await op.action(api.platform.createSchool, newSchool);
    await op.mutation(api.platform.suspend, { schoolId: r.schoolId });
    expect(await signIn(t, { schoolCode: "ASTER", loginId: "ADMIN-001", password: r.temporaryPassword })).toBe("NO_SCHOOL_ACCESS");
  });
});

describe("export and delete", () => {
  test("every school table is exported or deliberately excluded", () => {
    const schema = readFileSync(join(__dirname, "../../convex/schema.ts"), "utf8");
    const names = [...schema.matchAll(/^ {2}(\w+): defineTable\(/gm)].map((m) => m[1]);
    const withSchoolId = names.filter((n) => {
      const start = schema.indexOf(`  ${n}: defineTable(`);
      const next = names.map((o) => schema.indexOf(`  ${o}: defineTable(`)).filter((i) => i > start).sort((a, b) => a - b)[0] ?? schema.length;
      return /\n {4}schoolId: v\.id\("schools"\)/.test(schema.slice(start, next));
    });
    const covered = new Set<string>([...EXPORT_TABLES, ...NOT_EXPORTED_SCHOOL_TABLES, "schoolExports", "platformAuditLogs", "leads"]);
    expect(withSchoolId.filter((n) => !covered.has(n))).toEqual([]);
  });

  test("export has only this school's records and no secrets", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    await createSchool(t, "beta");
    const { op } = await operator(t);
    const r = await op.action(api.platform.exportSchool, { schoolId: A.schoolId });
    expect(r.rows).toBeGreaterThan(10);
    const text = await t.run(async (ctx) => {
      const e = (await ctx.db.get(r.exportId))!;
      return await (await ctx.storage.get(e.storageId))!.text();
    });
    const lines = text.trim().split("\n").map((l) => JSON.parse(l) as { table: string; doc: { schoolId?: string; _id: string } });
    expect(lines[0].table).toBe("schools");
    expect(lines.slice(1).every((l) => l.doc.schoolId === A.schoolId)).toBe(true);
    expect(lines.some((l) => l.table === "students")).toBe(true);
    expect(lines.some((l) => ["users", "authAccounts", "credentialOtps"].includes(l.table))).toBe(false);
    expect((await op.query(api.platform.getSchool, { schoolId: A.schoolId })).lastExportAt).not.toBeNull();
  });

  test("delete needs suspend + recent export + the typed code; then everything of that school is purged", async () => {
    vi.useFakeTimers();
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const B = await createSchool(t, "beta");
    await t.run((ctx) => ctx.db.patch(A.schoolId, { loginCode: "ALPHA" }));
    const { op } = await operator(t);

    expect(await errorCode(op.mutation(api.platform.deleteSchool, { schoolId: A.schoolId, confirmCode: "ALPHA" }))).toBe("INVALID_ARGUMENT"); // not suspended
    await op.mutation(api.platform.suspend, { schoolId: A.schoolId });
    expect(await errorCode(op.mutation(api.platform.deleteSchool, { schoolId: A.schoolId, confirmCode: "ALPHA" }))).toBe("INVALID_ARGUMENT"); // no export
    await op.action(api.platform.exportSchool, { schoolId: A.schoolId });
    expect(await errorCode(op.mutation(api.platform.deleteSchool, { schoolId: A.schoolId, confirmCode: "BETA" }))).toBe("INVALID_ARGUMENT"); // wrong code
    expect(await op.mutation(api.platform.deleteSchool, { schoolId: A.schoolId, confirmCode: "alpha" })).toEqual({ deleting: true });
    await t.finishAllScheduledFunctions(vi.runAllTimers);

    const left = await t.run(async (ctx) => {
      const count = async (schoolId: Id<"schools">) => {
        let n = 0;
        for (const table of [...EXPORT_TABLES, ...NOT_EXPORTED_SCHOOL_TABLES]) n += (await ctx.db.query(table).filter((q) => q.eq(q.field("schoolId"), schoolId)).collect()).length;
        return n;
      };
      return {
        alpha: await count(A.schoolId), beta: await count(B.schoolId),
        alphaAdminUser: await ctx.db.get(A.users.admin), betaAdminUser: await ctx.db.get(B.users.admin),
        tombstone: await ctx.db.get(A.schoolId),
      };
    });
    expect(left.alpha).toBe(0);
    expect(left.beta).toBeGreaterThan(10);
    expect(left.alphaAdminUser).toBeNull();
    expect(left.betaAdminUser).not.toBeNull();
    expect(left.tombstone).toMatchObject({ status: "archived", deletion: { purgedAt: expect.any(Number) } });
    expect(await op.query(api.platform.getSchool, { schoolId: A.schoolId })).toMatchObject({ deleted: "purged", students: 0 });
    expect(await errorCode(op.mutation(api.platform.reactivate, { schoolId: A.schoolId }))).toBe("CONFLICT");
  });

  test("delete is refused when the export is older than 7 days", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const { op } = await operator(t);
    await op.mutation(api.platform.suspend, { schoolId: A.schoolId });
    await t.run((ctx) => ctx.db.patch(A.schoolId, { lastExportAt: Date.now() - 8 * DAY_MS }));
    expect(await errorCode(op.mutation(api.platform.deleteSchool, { schoolId: A.schoolId, confirmCode: "AL" }))).toBe("INVALID_ARGUMENT");
  });
});
