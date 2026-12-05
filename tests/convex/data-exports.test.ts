/**
 * Reports → Data exports. Core sheets come from convex/reports.ts; attendance,
 * fees and marks from their modules, so a school without the module cannot
 * export it. Every export is permission-checked, school-scoped, allowed while
 * the school is read-only, audited, and never contains passwords.
 */
import { describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { MODULE_KEYS, type ModuleKey } from "../../convex/core/modules";
import { as, createSchool, errorCode, makeTest } from "./fixtures";

async function setup() {
  const t = makeTest();
  const A = await createSchool(t, "alpha");
  const B = await createSchool(t, "beta");
  return { t, A, B };
}

describe("data exports", () => {
  test("core sheets are school-scoped and audited", async () => {
    const { t, A } = await setup();
    const admin = await as(t, A.users.admin);
    const sheet = await admin.mutation(api.reports.exportSchoolData, { exportType: "students" });
    expect(sheet.filename).toMatch(/^alpha-students-\d{4}-\d{2}-\d{2}$/);
    expect(sheet.sheet).toBe("Students");
    expect(sheet.rows.map((r) => r[0]).sort()).toEqual(["ALPHAASHA", "ALPHABALA"]); // never beta's students
    const logins = await admin.mutation(api.reports.exportSchoolData, { exportType: "login_ids" });
    expect(logins.headers.join(" ").toLowerCase()).not.toContain("password");
    const recent = await admin.query(api.reports.listRecentExports, {});
    expect(recent.map((r) => r.label)).toEqual(expect.arrayContaining(["Students", "Login IDs & Account Status"]));
  });

  test("module sheets work when the module is on", async () => {
    const { t, A } = await setup();
    const admin = await as(t, A.users.admin);
    expect((await admin.mutation(api.attendanceReports.exportAttendanceSheet, {})).headers[3]).toBe("Present");
    expect((await admin.mutation(api.feeReports.exportFeeSheet, {})).sheet).toBe("Fees");
    expect((await admin.mutation(api.examReports.exportMarksSheet, {})).sheet).toBe("Marks");
  });

  test("a school without the module cannot export its data", async () => {
    const { t, A } = await setup();
    const off: ModuleKey[] = ["attendance", "finance", "academics"];
    await t.mutation(internal.schoolModules.setSchoolModules, {
      schoolSlug: "alpha", enabled: MODULE_KEYS.filter((k) => !off.includes(k)), updatedBy: "test-operator", reason: "export test",
    });
    const admin = await as(t, A.users.admin);
    expect(await errorCode(admin.mutation(api.attendanceReports.exportAttendanceSheet, {}))).toBe("MODULE_DISABLED");
    expect(await errorCode(admin.mutation(api.feeReports.exportFeeSheet, {}))).toBe("MODULE_DISABLED");
    expect(await errorCode(admin.mutation(api.examReports.exportMarksSheet, {}))).toBe("MODULE_DISABLED");
    // Core sheets still work.
    expect((await admin.mutation(api.reports.exportSchoolData, { exportType: "teachers" })).sheet).toBe("Teachers");
  });

  test("teachers and students cannot export; only user managers get Login IDs", async () => {
    const { t, A } = await setup();
    const student = await as(t, A.users.student);
    expect(await errorCode(student.mutation(api.reports.exportSchoolData, { exportType: "students" }))).toBe("FORBIDDEN");
    expect(await errorCode(student.mutation(api.feeReports.exportFeeSheet, {}))).toBe("FORBIDDEN");
    const teacher = await as(t, A.users.classTeacher);
    expect(await errorCode(teacher.mutation(api.reports.exportSchoolData, { exportType: "login_ids" }))).toBe("FORBIDDEN");
  });

  test("exports still work while the school is read-only", async () => {
    const { t, A } = await setup();
    await t.run((ctx) => ctx.db.patch(A.schoolId, { readOnlySince: Date.now() }));
    const admin = await as(t, A.users.admin);
    expect((await admin.mutation(api.reports.exportSchoolData, { exportType: "students" })).rows).toHaveLength(2);
    expect((await admin.mutation(api.feeReports.exportFeeSheet, {})).sheet).toBe("Fees");
  });
});
