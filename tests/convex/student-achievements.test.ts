/** Student achievements: admins record them on a profile; the dashboard lists this year's. */
import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { as, createSchool, errorCode, makeTest } from "./fixtures";

describe("student achievements", () => {
  test("add, list, recent and remove; permissions and school boundaries hold", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const B = await createSchool(t, "beta");
    const admin = await as(t, A.users.admin);
    const year = await t.run((ctx) => ctx.db.get(A.yearId));
    const inYear = year!.startDate;

    const { achievementId } = await admin.mutation(api.studentAchievements.add, { studentId: A.studentA, category: "sports", title: "  District Chess Winner ", highlight: "1st place, U-14", date: inYear });
    await admin.mutation(api.studentAchievements.add, { studentId: A.studentB, category: "academic", title: "Olympiad merit", date: inYear });

    const list = await admin.query(api.studentAchievements.listForStudent, { studentId: A.studentA });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ title: "District Chess Winner", category: "sports", highlight: "1st place, U-14" });
    const recent = await admin.query(api.studentAchievements.recent, {});
    expect(recent).toHaveLength(2);
    expect(recent[0].studentName).toBeTruthy();

    // Validation
    expect(await errorCode(admin.mutation(api.studentAchievements.add, { studentId: A.studentA, category: "special", title: " ", date: inYear }))).toBe("INVALID_ARGUMENT");
    expect(await errorCode(admin.mutation(api.studentAchievements.add, { studentId: A.studentA, category: "special", title: "X", date: "2999-01-01" }))).toBe("INVALID_ARGUMENT");
    // Teachers and students cannot write; other schools see nothing.
    expect(await errorCode((await as(t, A.users.classTeacher)).mutation(api.studentAchievements.add, { studentId: A.studentA, category: "sports", title: "X", date: inYear }))).toBe("FORBIDDEN");
    expect(await errorCode((await as(t, A.users.student)).query(api.studentAchievements.recent, {}))).toBe("FORBIDDEN");
    const otherAdmin = await as(t, B.users.admin);
    expect(await errorCode(otherAdmin.query(api.studentAchievements.listForStudent, { studentId: A.studentA }))).toBe("NOT_FOUND");
    expect(await errorCode(otherAdmin.mutation(api.studentAchievements.remove, { achievementId }))).toBe("NOT_FOUND");
    expect(await otherAdmin.query(api.studentAchievements.recent, {})).toEqual([]);

    await admin.mutation(api.studentAchievements.remove, { achievementId });
    expect(await admin.query(api.studentAchievements.listForStudent, { studentId: A.studentA })).toEqual([]);
    const audit = await t.run((ctx) => ctx.db.query("auditLogs").collect());
    expect(audit.filter((x) => x.action.startsWith("student.achievement_")).map((x) => x.category)).toEqual(["STUDENTS", "STUDENTS", "STUDENTS"]);
  });
});
