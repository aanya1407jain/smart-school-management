/** Reports → Academic trend: subject averages across this year's published exams, oldest first. */
import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { as, createSchool, errorCode, makeTest } from "./fixtures";

describe("academic trend", () => {
  test("averages each subject per published exam, ignores drafts and other schools", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const B = await createSchool(t, "beta");
    const admin = await as(t, A.users.admin);

    expect(await admin.query(api.examReports.academicTrend, {})).toEqual({ exams: [], subjects: [] });

    const exam = async (S: typeof A, name: string, startDate: string, status: "published" | "draft", marks: number[]) =>
      t.run(async (ctx) => {
        const examId = await ctx.db.insert("exams", { schoolId: S.schoolId, academicYearId: S.yearId, name, classIds: [S.classId], startDate, endDate: startDate, status });
        const paper = await ctx.db.insert("examSubjects", { schoolId: S.schoolId, examId, classId: S.classId, subjectId: S.subjectId, date: startDate, startTime: "09:00", endTime: "10:00", maxMarks: 50, passMarks: 15 });
        const students: Id<"students">[] = [S.studentA, S.studentB];
        for (const [i, m] of marks.entries()) {
          await ctx.db.insert("results", {
            schoolId: S.schoolId, examId, studentId: students[i], sectionId: S.sectionA, totalMarks: m, maxMarks: 50, percentage: m * 2, publishedAt: 1,
            subjects: [{ examSubjectId: paper, subjectId: S.subjectId, marks: m, isAbsent: false, maxMarks: 50, passed: m >= 15 }],
          });
        }
        return examId;
      });
    // Inserted out of order: the report sorts by start date.
    await exam(A, "Half-Yearly Examination", "2026-10-01", "published", [40, 30]); // 70%
    await exam(A, "Unit Test 1", "2026-07-01", "published", [30, 20]);            // 50%
    await exam(A, "Draft Exam", "2026-11-01", "draft", [50, 50]);
    await exam(B, "Other school", "2026-08-01", "published", [0, 0]);

    const r = await admin.query(api.examReports.academicTrend, {});
    expect(r.exams.map((e) => e.name)).toEqual(["Unit Test 1", "Half-Yearly Examination"]);
    expect(r.subjects).toHaveLength(1);
    expect(r.subjects[0]).toMatchObject({ subject: "Mathematics", points: [{ average: 50 }, { average: 70 }] });

    expect(await errorCode((await as(t, A.users.classTeacher)).query(api.examReports.academicTrend, {}))).toBe("FORBIDDEN");
  });
});
