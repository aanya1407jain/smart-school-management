/**
 * Teacher self check-in (convex/staffCheckIn.ts): the pure flag rules, and the
 * server contract — admin-only settings and review, teachers check in only for
 * themselves once a day after consent, two schools never see each other's
 * check-ins, review marks staff attendance, and the retention job removes selfies.
 */
import { describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { assessCheckIn, distanceM, regionMismatch, utcOffsetMinutes, CHECK_IN_CONSENT_VERSION } from "../../convex/staffCheckIn";
import { todayIn } from "../../convex/model/calendar";
import { as, createSchool, errorCode, makeTest } from "./fixtures";

// A school in Bhopal and points around it.
const SCHOOL = { latitude: 23.2599, longitude: 77.4126 };
const NEAR = { latitude: 23.2603, longitude: 77.4129, accuracyM: 12 };     // ~50 m away
const FAR = { latitude: 23.2899, longitude: 77.4126, accuracyM: 10 };      // ~3.3 km away
const rules = { ...SCHOOL, radiusM: 150, selfieRequired: false };
const NOW = Date.UTC(2026, 11, 3, 4, 0, 0);

describe("check-in rules (pure)", () => {
  test("distance is about right", () => {
    expect(Math.round(distanceM(SCHOOL, NEAR))).toBeGreaterThan(40);
    expect(Math.round(distanceM(SCHOOL, NEAR))).toBeLessThan(60);
    expect(Math.round(distanceM(SCHOOL, FAR) / 100)).toBe(33);
  });

  test("an honest check-in near the school has no flags", () => {
    expect(assessCheckIn({ school: rules, reading: NEAR, hasSelfie: true, clientTime: NOW, serverNow: NOW }).flags).toEqual([]);
  });

  test("each suspicious signal raises its own flag", () => {
    const flags = (over: Partial<Parameters<typeof assessCheckIn>[0]>) => assessCheckIn({ school: rules, reading: NEAR, hasSelfie: true, clientTime: NOW, serverNow: NOW, ...over }).flags;
    expect(flags({ reading: FAR })).toContain("outside_radius");
    expect(flags({ reading: null })).toEqual(["no_location"]);
    expect(flags({ reading: { ...NEAR, accuracyM: 400 } })).toContain("low_accuracy");
    expect(flags({ reading: { ...NEAR, accuracyM: 0.5 } })).toContain("suspicious_accuracy");
    expect(flags({ clientTime: NOW - 30 * 60_000 })).toContain("clock_mismatch");
    expect(flags({ capturedAt: NOW - 3_600_000 })).toEqual(["synced_late"]);
    expect(flags({ school: { ...rules, selfieRequired: true }, hasSelfie: false })).toEqual(["no_selfie"]);
    expect(flags({ school: { radiusM: 150, selfieRequired: false } })).toEqual(["school_location_unset"]);
    // 300 km in 10 minutes.
    expect(flags({ previous: { latitude: 26.0, longitude: 77.4, at: NOW - 600_000 } })).toContain("impossible_jump");
  });

  test("a phone set to another region than the school is flagged (VPN / location apps)", () => {
    const flags = (device: { timeZone?: string; utcOffsetMin?: number } | null) =>
      assessCheckIn({ school: rules, reading: NEAR, hasSelfie: true, clientTime: NOW, serverNow: NOW, schoolTimeZone: "Asia/Kolkata", device }).flags;
    expect(utcOffsetMinutes("Asia/Kolkata", NOW)).toBe(330);
    expect(utcOffsetMinutes("Not/AZone", NOW)).toBeNull();
    // Same region: by offset, by name, or by the old alias name.
    expect(flags({ timeZone: "Asia/Kolkata", utcOffsetMin: 330 })).toEqual([]);
    expect(flags({ timeZone: "Asia/Calcutta" })).toEqual([]);
    expect(flags(null)).toEqual([]);
    // Another region.
    expect(flags({ timeZone: "America/New_York", utcOffsetMin: -300 })).toEqual(["region_mismatch"]);
    expect(flags({ timeZone: "Europe/Amsterdam" })).toEqual(["region_mismatch"]);
    expect(flags({ utcOffsetMin: 480 })).toEqual(["region_mismatch"]);
    // Unknown values never raise the flag on their own.
    expect(flags({ timeZone: "Not/AZone" })).toEqual([]);
    expect(regionMismatch(undefined, { utcOffsetMin: -300 }, NOW)).toBe(false);
  });

  test("the fence grows with an imprecise reading (indoors), capped", () => {
    const edge = { latitude: 23.2617, longitude: 77.4126 }; // ~200 m north
    expect(assessCheckIn({ school: rules, reading: { ...edge, accuracyM: 10 }, hasSelfie: true, clientTime: NOW, serverNow: NOW }).flags).toContain("outside_radius");
    expect(assessCheckIn({ school: rules, reading: { ...edge, accuracyM: 80 }, hasSelfie: true, clientTime: NOW, serverNow: NOW }).flags).toEqual([]);
  });
});

describe("check-in (server)", () => {
  async function setup() {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const B = await createSchool(t, "beta");
    const adminA = await as(t, A.users.admin);
    const teacherA = await as(t, A.users.classTeacher);
    return { t, A, B, adminA, teacherA, today: todayIn("Asia/Kolkata") };
  }
  const enable = (admin: Awaited<ReturnType<typeof as>>, over: Record<string, unknown> = {}) =>
    admin.mutation(api.staffCheckIn.saveCheckInSettings, { enabled: true, ...SCHOOL, radiusM: 150, selfieRequired: false, selfieRetentionDays: 30, ...over });
  const now = () => Date.now();

  test("only admins manage settings; check-in needs the location first", async () => {
    const { adminA, teacherA } = await setup();
    expect(await errorCode(teacherA.mutation(api.staffCheckIn.saveCheckInSettings, { enabled: true, ...SCHOOL, radiusM: 150, selfieRequired: false, selfieRetentionDays: 30 }))).toBe("FORBIDDEN");
    expect(await errorCode(adminA.mutation(api.staffCheckIn.saveCheckInSettings, { enabled: true, radiusM: 150, selfieRequired: false, selfieRetentionDays: 30 }))).toBe("INVALID_ARGUMENT");
    expect(await errorCode(enable(adminA, { radiusM: 5 }))).toBe("INVALID_ARGUMENT");
    const s = await enable(adminA);
    expect(s).toMatchObject({ configured: true, enabled: true, radiusM: 150 });
    expect(await adminA.query(api.staffCheckIn.checkInSettings, {})).toMatchObject({ latitude: SCHOOL.latitude });
  });

  test("a teacher checks in once a day after consent; an honest check-in marks them present", async () => {
    const { t, A, adminA, teacherA, today } = await setup();
    expect(await teacherA.query(api.staffCheckIn.myCheckIn, { date: today })).toEqual({ available: false, reason: "not_enabled" });
    await enable(adminA);
    expect(await teacherA.query(api.staffCheckIn.myCheckIn, { date: today })).toMatchObject({ available: true, consentGiven: false, today: null });
    expect(await errorCode(teacherA.mutation(api.staffCheckIn.checkIn, { location: NEAR, clientTime: now() }))).toBe("FORBIDDEN");
    await teacherA.mutation(api.staffCheckIn.acceptCheckInConsent, { version: CHECK_IN_CONSENT_VERSION });
    const r = await teacherA.mutation(api.staffCheckIn.checkIn, { location: NEAR, clientTime: now() });
    expect(r).toMatchObject({ status: "ok", flags: [] });
    expect(await errorCode(teacherA.mutation(api.staffCheckIn.checkIn, { location: NEAR, clientTime: now() }))).toBe("CONFLICT");
    const marks = await t.run((ctx) => ctx.db.query("staffAttendance").withIndex("by_teacher_date", (q) => q.eq("teacherId", A.classTeacher).eq("date", today)).collect());
    expect(marks.map((m) => m.status)).toEqual(["present"]);
    expect((await teacherA.query(api.staffCheckIn.myCheckIn, { date: today })).today).toMatchObject({ status: "ok" });
  });

  test("a far-away check-in is flagged, not refused; the principal decides", async () => {
    const { t, A, adminA, teacherA, today } = await setup();
    await enable(adminA);
    await teacherA.mutation(api.staffCheckIn.acceptCheckInConsent, { version: CHECK_IN_CONSENT_VERSION });
    const r = await teacherA.mutation(api.staffCheckIn.checkIn, { location: FAR, clientTime: now() });
    expect(r.status).toBe("flagged");
    expect(r.flags).toContain("outside_radius");
    // Flagged: no staff-attendance mark yet.
    const before = await t.run((ctx) => ctx.db.query("staffAttendance").withIndex("by_teacher_date", (q) => q.eq("teacherId", A.classTeacher).eq("date", today)).collect());
    expect(before).toEqual([]);
    const list = await adminA.query(api.staffCheckIn.checkInsByDate, { date: today });
    expect(list.counts).toMatchObject({ checkedIn: 1, flagged: 1 });
    expect(list.rows[0].checkIn?.status).toBe("flagged");
    expect(await errorCode(adminA.mutation(api.staffCheckIn.reviewCheckIn, { checkInId: r.checkInId, decision: "reject" }))).toBe("INVALID_ARGUMENT");
    await adminA.mutation(api.staffCheckIn.reviewCheckIn, { checkInId: r.checkInId, decision: "approve", note: "Was at the district office" });
    const after = await t.run((ctx) => ctx.db.query("staffAttendance").withIndex("by_teacher_date", (q) => q.eq("teacherId", A.classTeacher).eq("date", today)).collect());
    expect(after.map((m) => m.status)).toEqual(["present"]);
    expect((await adminA.query(api.audit.list, { action: "staff_attendance.check_in_approved" })).length).toBe(1);
  });

  test("a check-in from a phone set to another region is flagged and shows the phone's time zone", async () => {
    const { adminA, teacherA, today } = await setup();
    await enable(adminA);
    await teacherA.mutation(api.staffCheckIn.acceptCheckInConsent, { version: CHECK_IN_CONSENT_VERSION });
    const r = await teacherA.mutation(api.staffCheckIn.checkIn, { location: NEAR, clientTime: now(), device: { timeZone: "America/New_York", utcOffsetMin: -300 } });
    expect(r.status).toBe("flagged");
    expect(r.flags).toEqual(["region_mismatch"]);
    const list = await adminA.query(api.staffCheckIn.checkInsByDate, { date: today });
    expect(list.rows.find((x) => x.checkIn)?.checkIn).toMatchObject({ deviceTimeZone: "America/New_York", flags: ["region_mismatch"] });
  });

  test("schools are isolated; teachers cannot review or list", async () => {
    const { t, B, adminA, teacherA, today } = await setup();
    await enable(adminA);
    await teacherA.mutation(api.staffCheckIn.acceptCheckInConsent, { version: CHECK_IN_CONSENT_VERSION });
    const r = await teacherA.mutation(api.staffCheckIn.checkIn, { location: FAR, clientTime: now() });
    const adminB = await as(t, B.users.admin);
    expect((await adminB.query(api.staffCheckIn.checkInsByDate, { date: today })).counts.checkedIn).toBe(0);
    expect(await errorCode(adminB.mutation(api.staffCheckIn.reviewCheckIn, { checkInId: r.checkInId, decision: "approve" }))).toBe("NOT_FOUND");
    expect(await errorCode(teacherA.query(api.staffCheckIn.checkInsByDate, { date: today }))).toBe("FORBIDDEN");
    expect(await errorCode(teacherA.mutation(api.staffCheckIn.reviewCheckIn, { checkInId: r.checkInId, decision: "approve" }))).toBe("FORBIDDEN");
    // School B never enabled check-in, so its teachers cannot check in.
    const teacherB = await as(t, B.users.classTeacher);
    expect(await errorCode(teacherB.mutation(api.staffCheckIn.checkIn, { location: NEAR, clientTime: now() }))).toBe("FORBIDDEN");
  });

  test("a required selfie is checked and old selfies are deleted by the retention job", async () => {
    const { t, adminA, teacherA, today } = await setup();
    await enable(adminA, { selfieRequired: true, selfieRetentionDays: 1 });
    await teacherA.mutation(api.staffCheckIn.acceptCheckInConsent, { version: CHECK_IN_CONSENT_VERSION });
    expect((await teacherA.mutation(api.staffCheckIn.checkIn, { location: NEAR, clientTime: now() })).flags).toEqual(["no_selfie"]);
    // An old check-in (10 days ago) with a selfie.
    const storageId = await t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(2000)], { type: "image/jpeg" })));
    const old = await t.run(async (ctx) => {
      const c = await ctx.db.query("staffCheckIns").first();
      return await ctx.db.insert("staffCheckIns", { ...c!, _id: undefined, _creationTime: undefined, date: "2026-01-02", selfieStorageId: storageId } as never);
    });
    expect((await t.mutation(internal.staffCheckIn.purgeExpiredSelfies, {})).deleted).toBeGreaterThanOrEqual(1);
    const row = await t.run((ctx) => ctx.db.get(old));
    expect(row?.selfieStorageId).toBeUndefined();
    expect(row?.selfieDeletedAt).toBeTypeOf("number");
    expect(await t.run((ctx) => ctx.storage.get(storageId))).toBeNull();
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  test("only the principal opens a photo, one at a time, and every view is audited", async () => {
    const { t, B, adminA, teacherA, today } = await setup();
    await enable(adminA, { selfieRequired: true });
    await teacherA.mutation(api.staffCheckIn.acceptCheckInConsent, { version: CHECK_IN_CONSENT_VERSION });
    const selfieStorageId = await t.run((ctx) => ctx.storage.store(new Blob([new Uint8Array(3000)], { type: "image/jpeg" })));
    const r = await teacherA.mutation(api.staffCheckIn.checkIn, { location: NEAR, selfieStorageId, clientTime: now() });
    // The list never carries photo URLs.
    const row = (await adminA.query(api.staffCheckIn.checkInsByDate, { date: today })).rows.find((x) => x.checkIn?.checkInId === r.checkInId)!;
    expect(row.checkIn).toMatchObject({ hasSelfie: true, selfieDeleted: false });
    expect(JSON.stringify(row)).not.toMatch(/https?:/);
    const opened = await adminA.mutation(api.staffCheckIn.openCheckInSelfie, { checkInId: r.checkInId });
    expect(opened.url).toMatch(/^https?:/);
    await adminA.mutation(api.staffCheckIn.openCheckInSelfie, { checkInId: r.checkInId });
    expect((await adminA.query(api.audit.list, { action: "staff_attendance.check_in_selfie_viewed" })).length).toBe(2);
    // Teachers cannot open photos; another school cannot see this one.
    expect(await errorCode(teacherA.mutation(api.staffCheckIn.openCheckInSelfie, { checkInId: r.checkInId }))).toBe("FORBIDDEN");
    const adminB = await as(t, B.users.admin);
    expect(await errorCode(adminB.mutation(api.staffCheckIn.openCheckInSelfie, { checkInId: r.checkInId }))).toBe("NOT_FOUND");
    // A deleted photo cannot be opened.
    await t.run((ctx) => ctx.db.patch(r.checkInId, { selfieStorageId: undefined, selfieDeletedAt: Date.now() }));
    expect(await errorCode(adminA.mutation(api.staffCheckIn.openCheckInSelfie, { checkInId: r.checkInId }))).toBe("NOT_FOUND");
  });
});
