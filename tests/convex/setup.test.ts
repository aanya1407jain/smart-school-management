/**
 * Real-school onboarding (convex/setup.ts) — independent of the demo seed.
 * Internal-only: not callable from a browser client.
 */
import { describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { as, changeOwnPassword, errorCode, makeTest } from "./fixtures";

const input = {
  school: { name: "Green Valley School", shortName: "Green Valley", code: "gvs", slug: "green-valley", timezone: "Asia/Kolkata", locale: "en-IN", currency: "INR" },
  academicYear: { name: "2026-27", startDate: "2026-04-01", endDate: "2027-03-31" },
  admin: { displayName: "Principal" },
};

describe("setup:initSchool", () => {
  test("creates the school, current year and first admin with a temporary password; runs once", async () => {
    const t = makeTest();
    const r = await t.action(internal.setup.initSchool, input);
    expect(r.adminLoginId).toBe("ADMIN-001");
    expect(r.temporaryPassword).toMatch(/^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/);
    const state = await t.run(async (ctx) => ({
      school: await ctx.db.get(r.schoolId),
      years: await ctx.db.query("academicYears").collect(),
      user: await ctx.db.query("users").withIndex("by_login_id", (q) => q.eq("loginId", "ADMIN-001")).first(),
      membership: await ctx.db.query("schoolMemberships").withIndex("by_login_id", (q) => q.eq("loginId", "ADMIN-001")).first(),
    }));
    expect(state.school).toMatchObject({ code: "GVS", slug: "green-valley", status: "active" });
    expect(state.years).toHaveLength(1);
    expect(state.user?.mustChangePassword).toBeUndefined();
    expect(state.user?.requiresPasswordChange).toBe(true); // SEC-01: the operator-issued password is temporary
    expect(state.membership).toMatchObject({ role: "admin", status: "active", schoolId: r.schoolId, userId: state.user!._id });

    // The first admin must replace the temporary password, then has full access.
    expect((await (await as(t, state.user!._id)).query(api.users.session, {})).status).toBe("passwordChangeRequired");
    const admin = await changeOwnPassword(t, state.user!._id, r.temporaryPassword);
    const s = await admin.query(api.users.session, {});
    expect(s.status === "signedIn" && s.viewer.role === "admin" && s.viewer.school.slug === "green-valley").toBe(true);
    expect((await admin.query(api.accounts.listPeople, { kind: "teacher", paginationOpts: { numItems: 5, cursor: null } })).page).toHaveLength(0);

    expect(await errorCode(t.action(internal.setup.initSchool, { ...input, school: { ...input.school, slug: "other" } }))).toBe("CONFLICT");
    const second = await t.action(internal.setup.addAdministrator, { admin: { displayName: "Vice Principal" } });
    expect(second.loginId).toBe("ADMIN-002");
  });

  test("a self-hosted school starts on the licence plan (read-only until a licence is installed)", async () => {
    const t = makeTest();
    const plain = await t.action(internal.setup.initSchool, input);
    expect((await t.run((ctx) => ctx.db.get(plain.schoolId)))?.plan).toBeUndefined(); // central / cloud: unchanged
    const t2 = makeTest();
    const selfHosted = await t2.action(internal.setup.initSchool, { ...input, selfHosted: true });
    expect((await t2.run((ctx) => ctx.db.get(selfHosted.schoolId)))?.plan).toBe("self_hosted");
  });

  test("rejects invalid school codes and date ranges", async () => {
    const t = makeTest();
    expect(await errorCode(t.action(internal.setup.initSchool, { ...input, school: { ...input.school, code: "TOO-LONG-CODE" } }))).toBe("INVALID_ARGUMENT");
    expect(await errorCode(t.action(internal.setup.initSchool, { ...input, academicYear: { ...input.academicYear, endDate: "2026-01-01" } }))).toBe("INVALID_ARGUMENT");
    expect(await t.run((ctx) => ctx.db.query("schools").collect())).toHaveLength(0);
  });
});
