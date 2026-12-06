/** Student dashboard → Upcoming examination: the student's next paper from today on. */
import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { as, createSchool, makeTest } from "./fixtures";

describe("exams.myNextPaper", () => {
  test("earliest paper from today in the student's class; drafts, past papers and other classes are skipped", async () => {
    const t = makeTest();
    const A = await createSchool(t, "alpha");
    const B = await createSchool(t, "beta");
    const student = await as(t, A.users.student);
    const today = "2026-09-10";

    expect(await student.query(api.exams.myNextPaper, { today })).toEqual({ state: "ok", next: null });

    await t.run(async (ctx) => {
      const paper = (examId: never, classId: typeof A.classId, schoolId: typeof A.schoolId, subjectId: typeof A.subjectId, date: string, startTime: string) =>
        ctx.db.insert("examSubjects", { schoolId, examId, classId, subjectId, date, startTime, endTime: "12:00", maxMarks: 80, passMarks: 27 });
      const mk = (S: typeof A, name: string, status: "draft" | "scheduled" | "published") =>
        ctx.db.insert("exams", { schoolId: S.schoolId, academicYearId: S.yearId, name, classIds: [S.classId], startDate: "2026-09-01", endDate: "2026-09-30", status });
      const term = await mk(A, "Half-Yearly", "scheduled");
      await paper(term as never, A.classId, A.schoolId, A.subjectId, "2026-09-05", "09:00"); // past
      await paper(term as never, A.classId, A.schoolId, A.subjectId, "2026-09-14", "09:00");
      await paper(term as never, A.classId, A.schoolId, A.subjectId, "2026-09-12", "10:30"); // the next one
      const draft = await mk(A, "Draft test", "draft");
      await paper(draft as never, A.classId, A.schoolId, A.subjectId, "2026-09-11", "09:00");
      const done = await mk(A, "Unit Test", "published");
      await paper(done as never, A.classId, A.schoolId, A.subjectId, "2026-09-11", "09:00");
      const other = await mk(B, "Other school", "scheduled");
      await paper(other as never, B.classId, B.schoolId, B.subjectId, "2026-09-10", "09:00");
    });

    expect(await student.query(api.exams.myNextPaper, { today })).toEqual({
      state: "ok",
      next: { examName: "Half-Yearly", subject: "Mathematics", date: "2026-09-12", startTime: "10:30", maxMarks: 80 },
    });
  });
});
