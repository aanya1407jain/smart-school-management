/**
 * Examination reports (Examinations): performance of a published exam. Moved from convex/reports.ts.
 */
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { moduleMutation, moduleQuery } from "./core/functions";
import { requireModule } from "./model/modules";
import { getInSchool, requirePermission } from "./core/authorization";
import { conflict } from "./core/errors";
import { fullName } from "./model/academics";
import { currentYear } from "./model/studentRecords";
import { exportContext, recordExport, type ExportSheet } from "./model/exportSheets";

const administrationQuery = moduleQuery("administration");
/** Data exports: allowed while the school is read-only (reading, audited). */
const administrationReadMutation = moduleMutation("administration", { allowReadOnly: true });

export const examPerformance = administrationQuery({
  args: { examId: v.id("exams") },
  handler: async (ctx, { examId }) => {
    await requireModule(ctx, ctx.actor.schoolId, "academics"); // data comes from that module (administration checked by the wrapper)
    requirePermission(ctx.actor, "reports:read");
    const exam = await getInSchool(ctx, "exams", examId, "Exam");
    if (exam.status !== "published") throw conflict("Performance reports use published results only.");
    const sections = new Map<Id<"sections">, { results: Doc<"results">[] }>();
    for (const classId of exam.classIds) {
      const secs = await ctx.db.query("sections").withIndex("by_class_year", (q) => q.eq("classId", classId).eq("academicYearId", exam.academicYearId)).collect();
      for (const s of secs.filter((x) => x.schoolId === ctx.actor.schoolId)) {
        sections.set(s._id, { results: await ctx.db.query("results").withIndex("by_exam_section", (q) => q.eq("examId", exam._id).eq("sectionId", s._id)).collect() });
      }
    }
    const all = [...sections.values()].flatMap((s) => s.results);
    const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) / 100 : null);
    const subjectStats = new Map<Id<"subjects">, { pct: number[]; passed: number; sat: number }>();
    for (const r of all) {
      for (const s of r.subjects) {
        const st = subjectStats.get(s.subjectId) ?? { pct: [], passed: 0, sat: 0 };
        st.sat++;
        if (s.passed) st.passed++;
        st.pct.push(s.isAbsent ? 0 : ((s.marks ?? 0) / s.maxMarks) * 100);
        subjectStats.set(s.subjectId, st);
      }
    }
    const subjects = [];
    for (const [subjectId, st] of subjectStats) {
      const subj = await ctx.db.get(subjectId);
      subjects.push({ subjectId, subject: subj?.name ?? "", averagePercentage: avg(st.pct), passRate: st.sat ? Math.round((st.passed / st.sat) * 1000) / 10 : null, students: st.sat });
    }
    const sectionRows = [];
    for (const [sectionId, { results }] of sections) {
      const s = await ctx.db.get(sectionId);
      sectionRows.push({ sectionId, section: s?.displayName ?? "", students: results.length, averagePercentage: avg(results.map((r) => r.percentage)), passRate: results.length ? Math.round((results.filter((r) => r.subjects.every((x) => x.passed)).length / results.length) * 1000) / 10 : null });
    }
    return {
      examId: exam._id, name: exam.name, students: all.length, averagePercentage: avg(all.map((r) => r.percentage)),
      passRate: all.length ? Math.round((all.filter((r) => r.subjects.every((x) => x.passed)).length / all.length) * 1000) / 10 : null,
      subjects: subjects.sort((a, b) => a.subject.localeCompare(b.subject)),
      sections: sectionRows.sort((a, b) => a.section.localeCompare(b.section, undefined, { numeric: true })),
    };
  },
});

/**
 * Academic trend: each subject's average across this year's published exams,
 * oldest first. Built from the result snapshots written at publication, so it
 * only moves when a new exam's results are published.
 */
export const academicTrend = administrationQuery({
  args: {},
  handler: async (ctx) => {
    await requireModule(ctx, ctx.actor.schoolId, "academics");
    requirePermission(ctx.actor, "reports:read");
    const year = await currentYear(ctx, ctx.actor.schoolId);
    if (!year) return { exams: [], subjects: [] };
    const exams = (await ctx.db.query("exams").withIndex("by_school_year", (q) => q.eq("schoolId", ctx.actor.schoolId).eq("academicYearId", year._id)).collect())
      .filter((e) => e.status === "published")
      .sort((a, b) => a.startDate.localeCompare(b.startDate) || (a.publishedAt ?? 0) - (b.publishedAt ?? 0));
    const sums = new Map<Id<"subjects">, Map<Id<"exams">, { total: number; n: number }>>();
    for (const exam of exams) {
      for (const classId of exam.classIds) {
        const secs = await ctx.db.query("sections").withIndex("by_class_year", (q) => q.eq("classId", classId).eq("academicYearId", exam.academicYearId)).collect();
        for (const sec of secs) {
          if (sec.schoolId !== ctx.actor.schoolId) continue;
          const results = await ctx.db.query("results").withIndex("by_exam_section", (q) => q.eq("examId", exam._id).eq("sectionId", sec._id)).collect();
          for (const r of results) {
            for (const s of r.subjects) {
              const byExam = sums.get(s.subjectId) ?? new Map();
              const cell = byExam.get(exam._id) ?? { total: 0, n: 0 };
              cell.total += s.isAbsent || !s.maxMarks ? 0 : ((s.marks ?? 0) / s.maxMarks) * 100;
              cell.n++;
              byExam.set(exam._id, cell);
              sums.set(s.subjectId, byExam);
            }
          }
        }
      }
    }
    const subjects = [];
    for (const [subjectId, byExam] of sums) {
      const subj = await ctx.db.get(subjectId);
      subjects.push({
        subjectId, subject: subj?.name ?? "",
        points: exams.map((e) => { const c = byExam.get(e._id); return { examId: e._id, average: c ? Math.round((c.total / c.n) * 10) / 10 : null }; }),
      });
    }
    return {
      exams: exams.map((e) => ({ examId: e._id, name: e.name })),
      subjects: subjects.sort((a, b) => a.subject.localeCompare(b.subject)),
    };
  },
});

// ================================================================ data export (Reports → Data exports)
// Built here so only schools with this module can export it. Shared rules: model/exportSheets.ts.

/** Every mark entered this year (exam × subject × student), as a sheet. Allowed while read-only. */
export const exportMarksSheet = administrationReadMutation({
  args: {},
  handler: async (ctx): Promise<ExportSheet> => {
    const { actor } = ctx;
    await requireModule(ctx, ctx.actor.schoolId, "academics");
    requirePermission(actor, "reports:read");
    const { school, yearId, sections } = await exportContext(ctx, actor.schoolId);
    const headers = ["Student Name", "Scholar No", "Class & Section", "Exam", "Subject", "Marks Obtained", "Max Marks", "Absent"];
    const exams = await ctx.db.query("exams").withIndex("by_school_year", (q) => q.eq("schoolId", actor.schoolId).eq("academicYearId", yearId)).collect();
    const subjects = await ctx.db.query("subjects").withIndex("by_school_code", (q) => q.eq("schoolId", actor.schoolId)).collect();
    const subjectName = new Map(subjects.map((sub) => [sub._id, sub.name]));
    const students = await ctx.db.query("students").withIndex("by_school_status_name", (q) => q.eq("schoolId", actor.schoolId)).collect();
    const studentById = new Map(students.map((st) => [st._id, st]));
    const rows: string[][] = [];
    for (const exam of exams) {
      for (const classId of exam.classIds) {
        const papers = await ctx.db.query("examSubjects").withIndex("by_exam_class", (q) => q.eq("examId", exam._id).eq("classId", classId)).collect();
        for (const paper of papers) {
          if (paper.schoolId !== actor.schoolId) continue;
          for (const sec of sections) {
            if (sec.classId !== classId) continue;
            const markRows = await ctx.db.query("marks").withIndex("by_paper_section", (q) => q.eq("examSubjectId", paper._id).eq("sectionId", sec._id)).collect();
            for (const m of markRows) {
              const st = studentById.get(m.studentId);
              if (!st) continue;
              rows.push([
                fullName(st), st.scholarNo ?? "", sec.displayName, exam.name, subjectName.get(paper.subjectId) ?? "",
                m.marks !== undefined ? String(m.marks) : "", String(paper.maxMarks), m.isAbsent ? "Yes" : "No",
              ]);
            }
          }
        }
      }
    }
    return await recordExport(ctx, actor, school, "marks", headers, rows);
  },
});
