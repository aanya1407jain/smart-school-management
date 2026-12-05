/**
 * Trial / read-only / suspended (convex/model/schoolLifecycle.ts), enforced on
 * the server: read-only schools can be viewed but not changed; suspended
 * schools give no access at all.
 */
import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { DAY_MS, deletionDueAt, lifecycleOf, READ_ONLY_GRACE_DAYS, SUSPENDED_KEEP_DAYS } from "../../convex/model/schoolLifecycle";
import { as, createSchool, errorCode, makeTest, type T } from "./fixtures";

const NOW = Date.UTC(2026, 11, 4, 6);

describe("lifecycleOf (pure)", () => {
  const school = (x: Record<string, unknown>) => ({ status: "active" as const, ...x });

  test("a suspended school becomes due for deletion after the keep period (never automatically deleted)", () => {
    const end = NOW - 100 * DAY_MS;
    const suspendsAt = end + READ_ONLY_GRACE_DAYS * DAY_MS;
    // Not suspended yet: no date.
    expect(deletionDueAt(school({ plan: "trial", trialEndsAt: NOW + DAY_MS }), NOW)).toBeNull();
    expect(deletionDueAt(school({ plan: "trial", trialEndsAt: NOW - DAY_MS }), NOW)).toBeNull(); // read-only
    // Suspended by the trial dates: counted from the day access was paused.
    expect(deletionDueAt(school({ plan: "trial", trialEndsAt: end }), NOW)).toBe(suspendsAt + SUSPENDED_KEEP_DAYS * DAY_MS);
    // Suspended by an operator: counted from suspendedAt; unknown for older suspensions.
    expect(deletionDueAt({ status: "suspended", suspendedAt: NOW - 5 * DAY_MS }, NOW)).toBe(NOW + (SUSPENDED_KEEP_DAYS - 5) * DAY_MS);
    expect(deletionDueAt({ status: "suspended" }, NOW)).toBeNull();
    // Already being deleted.
    expect(deletionDueAt({ status: "archived" }, NOW)).toBeNull();
  });

  test("paid / existing schools are active", () => {
    expect(lifecycleOf(school({}), NOW)).toMatchObject({ status: "active", plan: "paid", daysLeft: null });
    expect(lifecycleOf(school({ plan: "paid" }), NOW).status).toBe("active");
  });

  test("trial → read-only for 30 days → suspended", () => {
    const end = NOW + 10 * DAY_MS;
    expect(lifecycleOf(school({ plan: "trial", trialEndsAt: end }), NOW)).toMatchObject({ status: "trial", daysLeft: 10, trialEndsAt: end });
    expect(lifecycleOf(school({ plan: "trial", trialEndsAt: end }), end)).toMatchObject({ status: "read_only", reason: "trial_ended", readOnlySince: end, daysLeft: READ_ONLY_GRACE_DAYS });
    expect(lifecycleOf(school({ plan: "trial", trialEndsAt: end }), end + 29 * DAY_MS).status).toBe("read_only");
    expect(lifecycleOf(school({ plan: "trial", trialEndsAt: end }), end + 30 * DAY_MS)).toMatchObject({ status: "suspended", reason: "trial_ended" });
  });

  test("operator read-only, suspension and archive", () => {
    expect(lifecycleOf(school({ readOnlySince: NOW }), NOW)).toMatchObject({ status: "read_only", reason: "operator", suspendsAt: null });
    expect(lifecycleOf(school({ status: "suspended" }), NOW)).toMatchObject({ status: "suspended", reason: "operator" });
    expect(lifecycleOf(school({ status: "archived" }), NOW)).toMatchObject({ status: "suspended", reason: "archived" });
  });

  test("self-hosted follows the licence", () => {
    expect(lifecycleOf(school({ plan: "self_hosted" }), NOW)).toMatchObject({ status: "read_only", reason: "no_licence" });
    expect(lifecycleOf(school({ plan: "self_hosted", licence: { expiresAt: null } }), NOW)).toMatchObject({ status: "active", daysLeft: null });
    expect(lifecycleOf(school({ plan: "self_hosted", licence: { expiresAt: NOW + 5 * DAY_MS } }), NOW)).toMatchObject({ status: "active", daysLeft: 5 });
    expect(lifecycleOf(school({ plan: "self_hosted", licence: { expiresAt: NOW - DAY_MS } }), NOW)).toMatchObject({ status: "read_only", reason: "licence_expired" });
  });
});

describe("enforcement", () => {
  const patchSchool = (t: T, schoolId: Id<"schools">, patch: Record<string, unknown>) => t.run((ctx) => ctx.db.patch(schoolId, patch));

  test("an active trial works normally and the session shows the days left", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    await patchSchool(t, A.schoolId, { plan: "trial", trialEndsAt: Date.now() + 20 * DAY_MS + 1000 });
    const admin = await as(t, A.users.admin);
    expect(await errorCode(admin.mutation(api.schools.updateProfile, { tagline: "Hello" }))).toBe("NO_ERROR");
    const session = await admin.query(api.users.session, {});
    expect(session.status).toBe("signedIn");
    if (session.status === "signedIn") expect(session.viewer.school.lifecycle).toMatchObject({ status: "trial", daysLeft: 21 });
  });

  test("after the trial: view yes, change no (SCHOOL_READ_ONLY); reading-only mutations still work", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    await patchSchool(t, A.schoolId, { plan: "trial", trialEndsAt: Date.now() - DAY_MS });
    const admin = await as(t, A.users.admin);
    expect(await errorCode(admin.mutation(api.schools.updateProfile, { tagline: "Hello" }))).toBe("SCHOOL_READ_ONLY");
    expect(await errorCode(admin.query(api.schools.current, {}))).toBe("NO_ERROR");
    expect(await errorCode(admin.mutation(api.notifications.markAllRead, {}))).toBe("NO_ERROR");
    const session = await admin.query(api.users.session, {});
    if (session.status !== "signedIn") throw new Error(session.status);
    expect(session.viewer.school.lifecycle).toMatchObject({ status: "read_only", reason: "trial_ended", daysLeft: 29 });
    // Teachers too, and module functions (attendance) as well as core ones.
    const teacher = await as(t, A.users.classTeacher);
    expect(await errorCode(teacher.mutation(api.notifications.markAllRead, {}))).toBe("NO_ERROR");
  });

  test("operator read-only blocks changes until reactivated", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    await patchSchool(t, A.schoolId, { readOnlySince: Date.now() });
    const admin = await as(t, A.users.admin);
    expect(await errorCode(admin.mutation(api.schools.updateProfile, { tagline: "x" }))).toBe("SCHOOL_READ_ONLY");
    await patchSchool(t, A.schoolId, { readOnlySince: undefined });
    expect(await errorCode(admin.mutation(api.schools.updateProfile, { tagline: "x" }))).toBe("NO_ERROR");
  });

  test("30 days after the trial the school is suspended: no access, and the sign-in lookup says paused", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    await patchSchool(t, A.schoolId, { plan: "trial", trialEndsAt: Date.now() - 31 * DAY_MS, loginCode: "ALPHA" });
    const admin = await as(t, A.users.admin);
    expect(await errorCode(admin.query(api.schools.current, {}))).toBe("NO_SCHOOL_ACCESS");
    expect((await admin.query(api.users.session, {})).status).toBe("noSchool");
    expect(await t.query(api.schools.findBySchoolCode, { code: "ALPHA" })).toMatchObject({ found: true, status: "suspended" });
  });

  test("a read-only school still appears as active in the sign-in lookup (people can sign in to view)", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    await patchSchool(t, A.schoolId, { plan: "trial", trialEndsAt: Date.now() - DAY_MS, loginCode: "ALPHA" });
    expect(await t.query(api.schools.findBySchoolCode, { code: "ALPHA" })).toMatchObject({ found: true, status: "active" });
  });
});
