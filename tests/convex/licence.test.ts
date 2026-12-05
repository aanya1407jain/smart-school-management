/**
 * Self-hosted licences: only a licence signed with the provider's key is
 * accepted; it sets the plan, end date and modules; an expired licence makes
 * the school read-only and a renewed one restores it.
 */
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { DAY_MS } from "../../convex/model/schoolLifecycle";
import { generateLicenceKeys, signLicence, verifyLicence, type LicencePayload } from "../../convex/model/licenceFormat";
import { as, createSchool, errorCode, makeTest } from "./fixtures";

let keys: { publicKey: string; privateKey: string };
let otherKeys: { publicKey: string; privateKey: string };
const before = process.env.LICENCE_PUBLIC_KEY;

beforeAll(async () => {
  keys = await generateLicenceKeys();
  otherKeys = await generateLicenceKeys();
  process.env.LICENCE_PUBLIC_KEY = keys.publicKey;
});
afterAll(() => {
  if (before === undefined) delete process.env.LICENCE_PUBLIC_KEY;
  else process.env.LICENCE_PUBLIC_KEY = before;
});

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const payload = (x: Partial<LicencePayload> = {}): LicencePayload => ({
  v: 1, licenceId: "AL-2027-001", holder: "School alpha", issuedAt: iso(Date.now()), expiresAt: iso(Date.now() + 365 * DAY_MS),
  modules: ["students", "attendance"], maxStudents: 1, ...x,
});

describe("format (pure)", () => {
  test("sign → verify; tampering or another key is refused", async () => {
    const text = await signLicence(payload(), keys.privateKey);
    expect(text.startsWith("ATRIUM-LICENCE-1.")).toBe(true);
    expect(await verifyLicence(text, keys.publicKey)).toMatchObject({ ok: true, payload: { licenceId: "AL-2027-001" } });
    expect(await verifyLicence(text, otherKeys.publicKey)).toMatchObject({ ok: false });
    const [p, body, sig] = text.split(".");
    const forged = JSON.stringify({ ...payload(), maxStudents: 99999 });
    const forgedBody = btoa(forged).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(await verifyLicence(`${p}.${forgedBody}.${sig}`, keys.publicKey)).toMatchObject({ ok: false });
    expect(body.length).toBeGreaterThan(10);
    expect(await verifyLicence("hello", keys.publicKey)).toMatchObject({ ok: false, reason: "This is not a licence file." });
    await expect(signLicence(payload({ modules: ["nope"] }), keys.privateKey)).rejects.toThrow(/modules/);
  });
});

describe("installing", () => {
  test("an admin installs a licence: plan, end date, modules and student limit", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const admin = await as(t, A.users.admin);
    const r = await admin.action(api.licence.install, { licenceText: await signLicence(payload({ schoolCode: "AL" }), keys.privateKey) });
    expect(r.licenceId).toBe("AL-2027-001");
    const status = await admin.query(api.licence.status, {});
    expect(status.lifecycle).toMatchObject({ status: "active", plan: "self_hosted" });
    expect(status.licence).toMatchObject({ holder: "School alpha", modules: ["students", "attendance"], maxStudents: 1 });
    expect(status).toMatchObject({ activeStudents: 2, overStudentLimit: true });
    const session = await admin.query(api.users.session, {});
    if (session.status !== "signedIn") throw new Error(session.status);
    expect(session.viewer.modules).toEqual(["students", "attendance"]);
    // Teachers cannot install or read licences.
    const teacher = await as(t, A.users.classTeacher);
    expect(await errorCode(teacher.query(api.licence.status, {}))).toBe("FORBIDDEN");
  });

  test("refused: another school's code, already expired, bad signature, no public key configured", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const admin = await as(t, A.users.admin);
    expect(await errorCode(admin.action(api.licence.install, { licenceText: await signLicence(payload({ schoolCode: "ZZ" }), keys.privateKey) }))).toBe("INVALID_ARGUMENT");
    expect(await errorCode(admin.action(api.licence.install, { licenceText: await signLicence(payload({ issuedAt: "2020-01-01", expiresAt: "2020-12-31" }), keys.privateKey) }))).toBe("INVALID_ARGUMENT");
    expect(await errorCode(admin.action(api.licence.install, { licenceText: await signLicence(payload(), otherKeys.privateKey) }))).toBe("INVALID_ARGUMENT");
    delete process.env.LICENCE_PUBLIC_KEY;
    try {
      expect(await errorCode(admin.action(api.licence.install, { licenceText: await signLicence(payload(), keys.privateKey) }))).toBe("INVALID_ARGUMENT");
    } finally {
      process.env.LICENCE_PUBLIC_KEY = keys.publicKey;
    }
    expect((await t.run((ctx) => ctx.db.get(A.schoolId)))?.plan).toBeUndefined();
  });

  test("an expired licence makes the school read-only; installing a renewal (allowed while read-only) restores it", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const admin = await as(t, A.users.admin);
    await admin.action(api.licence.install, { licenceText: await signLicence(payload(), keys.privateKey) });
    await t.run(async (ctx) => {
      const s = (await ctx.db.get(A.schoolId))!;
      await ctx.db.patch(A.schoolId, { licence: { ...s.licence!, expiresAt: Date.now() - DAY_MS } });
    });
    expect(await errorCode(admin.mutation(api.schools.updateProfile, { tagline: "x" }))).toBe("SCHOOL_READ_ONLY");
    await admin.action(api.licence.install, { licenceText: await signLicence(payload({ licenceId: "AL-2028-001" }), keys.privateKey) });
    expect(await errorCode(admin.mutation(api.schools.updateProfile, { tagline: "x" }))).toBe("NO_ERROR");
  });

  test("the deployment operator can install from the CLI (e.g. when the school is suspended)", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    await t.run((ctx) => ctx.db.patch(A.schoolId, { plan: "self_hosted" }));
    const r = await t.action(internal.licence.installFromCli, { licenceText: await signLicence(payload(), keys.privateKey) });
    expect(r.licenceId).toBe("AL-2027-001");
    const audit = await t.run((ctx) => ctx.db.query("auditLogs").withIndex("by_school_action", (q) => q.eq("schoolId", A.schoolId).eq("action", "licence.installed")).collect());
    expect(audit).toHaveLength(1);
  });
});
