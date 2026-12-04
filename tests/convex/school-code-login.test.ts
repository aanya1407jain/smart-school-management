/**
 * School-code sign-in (centralized deployment): School code + Login ID + Password.
 * Two schools may give out the SAME Login ID; each person signs in to their own
 * school only, with real Convex Auth sign-ins. Plain (unscoped) schools keep
 * working without a code.
 */
import { beforeAll, describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { canonicalSchoolCode, localLoginId, scopeLoginId } from "../../convex/model/schoolLogin";
import { as, createSchool, enableSignIn, errorCode, makeTest, type T } from "./fixtures";

beforeAll(() => enableSignIn());

const signIn = async (t: T, params: Record<string, string>) => {
  try {
    const r = (await t.action(api.auth.signIn, { provider: "password", params: { flow: "signIn", ...params } })) as { tokens?: { token: string } | null };
    return r.tokens?.token ? "OK" : "NO_TOKEN";
  } catch (e) {
    return (e as { data?: { code?: string } }).data?.code ?? (e instanceof Error ? e.message : String(e));
  }
};
const lastSessionSchool = (t: T) =>
  t.run(async (ctx) => {
    const s = await ctx.db.query("authSessions").order("desc").first();
    const ms = await ctx.db.query("schoolMemberships").withIndex("by_user", (q) => q.eq("userId", s!.userId)).collect();
    return ms.map((m) => m.schoolId);
  });

/** Make a school school-scoped with a code (directly: fixture schools already have accounts). */
const scope = (t: T, schoolId: Id<"schools">, code: string) => t.run((ctx) => ctx.db.patch(schoolId, { loginCode: code, loginScope: "school" }));
/** Give a student a scholar number (= their Login ID). */
const scholar = (t: T, studentId: Id<"students">, no: string) => t.run((ctx) => ctx.db.patch(studentId, { scholarNo: no, scholarNoKey: no.toUpperCase() }));

describe("school code rules (pure)", () => {
  test("codes, scoping and display", () => {
    expect(canonicalSchoolCode(" aster ")).toBe("ASTER");
    expect(canonicalSchoolCode("1AB")).toBeNull();
    expect(canonicalSchoolCode("AB")).toBeNull();
    expect(scopeLoginId("ASTER", "TCH-00012")).toBe("ASTER.TCH-00012");
    expect(scopeLoginId("ASTER", "ASTER.TCH-00012")).toBe("ASTER.TCH-00012");
    expect(scopeLoginId(null, "TCH-00012")).toBe("TCH-00012");
    expect(scopeLoginId("ASTER", "X".repeat(40))).toBeNull();
    expect(localLoginId("ASTER", "ASTER.TCH-00012")).toBe("TCH-00012");
    expect(localLoginId(null, "ASTER.TCH-00012")).toBe("ASTER.TCH-00012");
  });
});

describe("school-code sign-in (real Convex Auth)", () => {
  async function setup() {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const B = await createSchool(t, "beta");
    await scope(t, A.schoolId, "ALPHA");
    await scope(t, B.schoolId, "BETA");
    // The same scholar number — and so the same Login ID — in both schools.
    await scholar(t, A.studentB, "S1001");
    await scholar(t, B.studentB, "S1001");
    return { t, A, B, adminA: await as(t, A.users.admin), adminB: await as(t, B.users.admin) };
  }

  test("two schools issue the same Login ID; each person reaches only their own school", async () => {
    const { t, A, B, adminA, adminB } = await setup();
    const a = await adminA.action(api.accounts.create, { person: { kind: "student", studentId: A.studentB } });
    const b = await adminB.action(api.accounts.create, { person: { kind: "student", studentId: B.studentB } });
    expect(a.loginId).toBe("ALPHA.S1001");
    expect(b.loginId).toBe("BETA.S1001");

    expect(await signIn(t, { schoolCode: "alpha", loginId: "s1001", password: a.temporaryPassword })).toBe("OK");
    expect(await lastSessionSchool(t)).toEqual([A.schoolId]);
    expect(await signIn(t, { schoolCode: "BETA", loginId: "S1001", password: b.temporaryPassword })).toBe("OK");
    expect(await lastSessionSchool(t)).toEqual([B.schoolId]);

    // Right ID + password, wrong school → fails like a wrong password.
    expect(await signIn(t, { schoolCode: "BETA", loginId: "S1001", password: a.temporaryPassword })).toMatch(/InvalidSecret/);
    // No code / unknown code / malformed code → no account matched.
    expect(await signIn(t, { loginId: "S1001", password: a.temporaryPassword })).not.toBe("OK");
    expect(await signIn(t, { schoolCode: "GAMMA", loginId: "S1001", password: a.temporaryPassword })).not.toBe("OK");
    expect(await signIn(t, { schoolCode: "1!", loginId: "S1001", password: a.temporaryPassword })).not.toBe("OK");
  });

  test("new Login IDs get the school code in front; typing the ID without the code is accepted", async () => {
    const { A, B, adminA, adminB } = await setup();
    const a = await adminA.action(api.accounts.create, { person: { kind: "student", studentId: A.studentB } });
    expect(a.loginId.startsWith("ALPHA.")).toBe(true);
    // Students must use their scholar number; typing it with or without the code is accepted.
    const b = await adminB.action(api.accounts.create, { person: { kind: "student", studentId: B.studentB }, loginId: "s1001" });
    expect(b.loginId).toBe("BETA.S1001");
  });

  test("a plain (unscoped) school still signs in without a code", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const admin = await as(t, A.users.admin);
    const acc = await admin.action(api.accounts.create, { person: { kind: "student", studentId: A.studentB } });
    expect(acc.loginId).toBe("ALPHABALA");
    expect(await signIn(t, { loginId: "alphabala", password: acc.temporaryPassword })).toBe("OK");
  });
});

describe("sign-in page queries and the code setter", () => {
  test("signInOptions / findBySchoolCode expose only public fields", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    expect(await t.query(api.schools.signInOptions, {})).toEqual({ schoolCode: "hidden" });
    await scope(t, A.schoolId, "ALPHA");
    expect(await t.query(api.schools.signInOptions, {})).toEqual({ schoolCode: "required" });
    const found = await t.query(api.schools.findBySchoolCode, { code: " alpha " });
    expect(found).toMatchObject({ found: true, code: "ALPHA", scoped: true, status: "active" });
    expect(Object.keys(found).sort()).toEqual(["code", "found", "logoUrl", "name", "scoped", "shortName", "status"]);
    expect(await t.query(api.schools.findBySchoolCode, { code: "NOPE" })).toEqual({ found: false });
    expect(await t.query(api.schools.findBySchoolCode, { code: "!!" })).toEqual({ found: false });
  });

  test("setLoginCode: valid and unique codes; scoping only before any account exists", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const B = await createSchool(t, "beta");
    expect(await errorCode(t.mutation(internal.schools.setLoginCode, { schoolId: A.schoolId, code: "1X", scoped: false }))).toBe("INVALID_ARGUMENT");
    expect(await t.mutation(internal.schools.setLoginCode, { schoolId: A.schoolId, code: "alpha", scoped: false })).toEqual({ code: "ALPHA", scoped: false });
    expect(await errorCode(t.mutation(internal.schools.setLoginCode, { schoolId: B.schoolId, code: "ALPHA", scoped: false }))).toBe("INVALID_ARGUMENT");
    // Fixture schools already have accounts: their Login IDs are never rewritten.
    expect(await errorCode(t.mutation(internal.schools.setLoginCode, { schoolId: B.schoolId, code: "BETA", scoped: true }))).toBe("INVALID_ARGUMENT");
    // A fresh school (no accounts) can be school-scoped.
    const fresh = await t.run(async (ctx) => {
      const s = (await ctx.db.get(A.schoolId))!;
      const { _id, _creationTime, loginCode, loginScope, ...rest } = s;
      void _id; void _creationTime; void loginCode; void loginScope;
      return await ctx.db.insert("schools", { ...rest, slug: "gamma", name: "Gamma School" });
    });
    expect(await t.mutation(internal.schools.setLoginCode, { schoolId: fresh, code: "GAMMA", scoped: true })).toEqual({ code: "GAMMA", scoped: true });
    // Its code is now part of every Login ID, so it is locked.
    expect(await errorCode(t.mutation(internal.schools.setLoginCode, { schoolId: fresh, code: "GAMMA2", scoped: true }))).toBe("INVALID_ARGUMENT");
  });
});
