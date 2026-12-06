/**
 * Student achievements (Students): honours an administrator records on a
 * student's profile — sports, academic or special recognition. Shown on the
 * profile and, for the current academic year, on the principal's dashboard.
 * Read: students:read:all. Add/remove: students:write (audited).
 */
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { moduleMutation, moduleQuery } from "./core/functions";
import { getInSchool, requirePermission } from "./core/authorization";
import { invalid } from "./core/errors";
import { assertIsoDate, assertNonEmpty } from "./core/validators";
import { fullName } from "./model/academics";
import { writeAudit } from "./model/audit";
import { currentYear, placement } from "./model/studentRecords";

const studentsQuery = moduleQuery("students");
const studentsMutation = moduleMutation("students");

const vCategory = v.union(v.literal("sports"), v.literal("academic"), v.literal("special"));

const row = (a: Doc<"studentAchievements">) => ({
  achievementId: a._id, studentId: a.studentId, category: a.category, title: a.title, highlight: a.highlight ?? "", date: a.date,
});

/** One student's achievements, newest first. */
export const listForStudent = studentsQuery({
  args: { studentId: v.id("students") },
  handler: async (ctx, { studentId }) => {
    requirePermission(ctx.actor, "students:read:all");
    await getInSchool(ctx, "students", studentId, "Student");
    const rows = await ctx.db.query("studentAchievements").withIndex("by_student", (q) => q.eq("studentId", studentId)).collect();
    return rows.filter((a) => a.schoolId === ctx.actor.schoolId).sort((a, b) => b.date.localeCompare(a.date)).map(row);
  },
});

/** The school's achievements dated in the current academic year (newest first, at most 50), with names and classes. */
export const recent = studentsQuery({
  args: {},
  handler: async (ctx) => {
    requirePermission(ctx.actor, "students:read:all");
    const year = await currentYear(ctx, ctx.actor.schoolId);
    if (!year) return [];
    const rows = await ctx.db.query("studentAchievements")
      .withIndex("by_school_date", (q) => q.eq("schoolId", ctx.actor.schoolId).gte("date", year.startDate).lte("date", year.endDate))
      .order("desc").take(50);
    const out = [];
    for (const a of rows) {
      const student = await ctx.db.get(a.studentId);
      if (!student || student.schoolId !== ctx.actor.schoolId) continue;
      const p = await placement(ctx, student, year);
      out.push({ ...row(a), studentName: fullName(student), classLabel: p.enrollment?.sectionDisplayName ?? "" });
    }
    return out;
  },
});

export const add = studentsMutation({
  args: { studentId: v.id("students"), category: vCategory, title: v.string(), highlight: v.optional(v.string()), date: v.string() },
  handler: async (ctx, a) => {
    requirePermission(ctx.actor, "students:write");
    const student = await getInSchool(ctx, "students", a.studentId, "Student");
    const title = assertNonEmpty(a.title, "title", 120);
    const highlight = a.highlight?.trim().slice(0, 300) || undefined;
    const date = assertIsoDate(a.date, "date");
    if (date > new Date().toISOString().slice(0, 10)) throw invalid("The date cannot be in the future", { date: "In the future" });
    const id = await ctx.db.insert("studentAchievements", { schoolId: ctx.actor.schoolId, studentId: student._id, category: a.category, title, highlight, date, createdByUserId: ctx.actor.userId });
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "student.achievement_added", entity: { table: "studentAchievements", id },
      summary: `Achievement recorded for ${fullName(student)}: ${title}`, metadata: { studentId: student._id, category: a.category, date },
    });
    return { achievementId: id };
  },
});

export const remove = studentsMutation({
  args: { achievementId: v.id("studentAchievements") },
  handler: async (ctx, { achievementId }) => {
    requirePermission(ctx.actor, "students:write");
    const a = await getInSchool(ctx, "studentAchievements", achievementId, "Achievement");
    const student = await ctx.db.get(a.studentId);
    await ctx.db.delete(a._id);
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "student.achievement_removed", entity: { table: "studentAchievements", id: a._id },
      summary: `Achievement removed for ${student ? fullName(student) : "a student"}: ${a.title}`, metadata: { studentId: a.studentId },
    });
    return null;
  },
});
