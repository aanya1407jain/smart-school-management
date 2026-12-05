/**
 * Admin dashboard & school-isolated exports (Core).
 *
 *  - adminDashboard     `reports:read` and/or `reports:finance` / `fees:manage`
 *  - exportSchoolData   school-scoped 6-module export with permission checks & audit logging
 *  - listRecentExports  latest export audit entries for the school
 */
import { v } from "convex/values";
import type { QueryCtx } from "./_generated/server";
import { schoolMutation, schoolQuery } from "./core/functions";
import { enabledList, moduleStateOf } from "./model/modules";
import type { ModuleKey } from "./core/modules";
import { getCurrentAcademicYearId, hasPermission, requireAnyPermission, requirePermission } from "./core/authorization";
import { isSchoolDay, todayIn } from "./model/calendar";
import { audienceLabel } from "./notices";
import { maybeProvider } from "./core/registry";
import type { Actor } from "./core/actor";
import { fullName, teacherDisplayName } from "./model/academics";
import { accountState } from "./accounts";
import { writeAudit } from "./model/audit";

type Ctx = QueryCtx & { actor: Actor };

const vExportType = v.union(
  v.literal("students"),
  v.literal("teachers"),
  v.literal("login_ids"),
  v.literal("attendance"),
  v.literal("fees"),
  v.literal("marks"),
);

// ================================================================ admin dashboard
export const adminDashboard = schoolQuery({
  args: {},
  handler: async (ctx) => {
    requireAnyPermission(ctx.actor, ["reports:read", "reports:finance", "fees:manage"]);
    const schoolWide = hasPermission(ctx.actor, "reports:read");
    const finance = hasPermission(ctx.actor, "reports:finance") || hasPermission(ctx.actor, "fees:manage");
    const school = (await ctx.db.get(ctx.actor.schoolId))!;
    const settings = (await ctx.db.query("schoolSettings").withIndex("by_school", (q) => q.eq("schoolId", school._id)).unique())!;
    const today = todayIn(school.timezone);
    const yearId = settings.currentAcademicYearId ?? null;
    const year = yearId ? await ctx.db.get(yearId) : null;
    const moduleState = await moduleStateOf(ctx, school._id);
    const on = (k: ModuleKey) => moduleState.enabled.has(k);
    const base = {
      school: { name: school.name, shortName: school.shortName, code: school.code },
      academicYear: year ? { academicYearId: year._id, name: year.name } : null,
      today,
      modules: enabledList(moduleState),
    };
    if (!year) return { ...base, overview: null, fees: null };

    let overview = null;
    if (schoolWide) {
      const sections = await ctx.db.query("sections").withIndex("by_school_year", (q) => q.eq("schoolId", school._id).eq("academicYearId", year._id)).collect();
      const teachers = await ctx.db.query("teachers").withIndex("by_school_status", (q) => q.eq("schoolId", school._id).eq("status", "active")).collect();
      const todaySchoolDay = await isSchoolDay(ctx, school, settings, today);
      const roster = on("students") ? maybeProvider("students.roster") : null;
      const attendance = on("attendance") ? maybeProvider("attendance.overview") : null;
      const examsP = on("academics") ? maybeProvider("examinations.overview") : null;
      const att = attendance ? await attendance.dashboard(ctx, { schoolId: school._id, yearId: year._id, today, lateCounts: settings.attendance.lateCountsAsPresent, isSchoolDay: todaySchoolDay, sectionCount: sections.length }) : null;
      const ex = examsP ? await examsP.dashboard(ctx, school._id, year._id, today) : null;
      const noticeRows = !on("administration")
        ? []
        : (await ctx.db.query("notices").withIndex("by_school_status_publish", (q) => q.eq("schoolId", school._id).eq("status", "published").lte("publishDate", today)).order("desc").take(20))
            .filter((n) => !n.expiresOn || n.expiresOn >= today)
            .slice(0, 4);
      const notices = [];
      for (const n of noticeRows) {
        notices.push({
          noticeId: n._id,
          title: n.title,
          body: n.body,
          type: n.type,
          priority: n.priority,
          publishDate: n.publishDate,
          eventDate: n.eventDate ?? null,
          audienceLabel: await audienceLabel(ctx as Ctx, n.audience),
        });
      }
      overview = {
        students: roster ? await roster.enrolledCount(ctx, school._id, year._id) : null,
        sections: sections.length,
        teachers: teachers.length,
        teachersOnLeave: att ? att.teachersOnLeave : null,
        attendance: att ? att.attendance : null,
        attendanceTrend: att ? att.attendanceTrend : [],
        performance: ex ? ex.performance : { examName: null, rows: [] },
        upcomingExams: ex ? ex.upcomingExams : [],
        notices,
        tasks: { unmarkedToday: att ? att.unmarkedToday : null, pendingLeave: att ? att.pendingLeave : null, isSchoolDay: todaySchoolDay },
      };
    }

    const feesP = finance && on("finance") ? maybeProvider("fees.overview") : null;
    const fees = feesP ? await feesP.dashboard(ctx, school._id, year._id, today) : null;
    return { ...base, overview, fees };
  },
});

// ================================================================ school-isolated exports
const EXPORT_LABELS = {
  students: "Students",
  teachers: "Teachers",
  login_ids: "Login IDs & Account Status",
  attendance: "Attendance",
  fees: "Fees",
  marks: "Marks",
} as const;

export const exportSchoolData = schoolMutation({
  args: { exportType: vExportType },
  handler: async (ctx, { exportType }): Promise<{ filename: string; headers: string[]; rows: string[][] }> => {
    const { actor } = ctx;
    if (exportType === "login_ids") {
      requirePermission(actor, "users:manage");
    } else if (exportType === "fees") {
      requireAnyPermission(actor, ["reports:finance", "fees:manage"]);
    } else {
      requirePermission(actor, "reports:read");
    }

    const school = (await ctx.db.get(actor.schoolId))!;
    const yearId = await getCurrentAcademicYearId(ctx, actor.schoolId);
    const sections = await ctx.db
      .query("sections")
      .withIndex("by_school_year", (q) => q.eq("schoolId", actor.schoolId).eq("academicYearId", yearId))
      .collect();
    const sectionNameById = new Map(sections.map((s) => [s._id, s.displayName]));

    let headers: string[] = [];
    const rows: string[][] = [];

    if (exportType === "students") {
      headers = ["Scholar No", "Admission No", "Full Name", "Class & Section", "Roll No", "Gender", "Status", "Phone", "Email"];
      const students = await ctx.db
        .query("students")
        .withIndex("by_school_status_name", (q) => q.eq("schoolId", actor.schoolId))
        .collect();
      const enrollments = await ctx.db
        .query("enrollments")
        .withIndex("by_school_year", (q) => q.eq("schoolId", actor.schoolId).eq("academicYearId", yearId))
        .collect();
      const enrByStudent = new Map(enrollments.filter((e) => e.status === "active").map((e) => [e.studentId, e]));

      for (const s of students) {
        const enr = enrByStudent.get(s._id);
        rows.push([
          s.scholarNo ?? "",
          s.admissionNo,
          fullName(s),
          enr ? (sectionNameById.get(enr.sectionId) ?? "") : "Not enrolled",
          enr?.rollNo !== undefined ? String(enr.rollNo) : "",
          s.gender ?? "",
          s.status,
          s.phone ?? "",
          s.email ?? "",
        ]);
      }
    } else if (exportType === "teachers") {
      headers = ["Employee ID", "Name", "Designation", "Qualification", "Email", "Phone", "Joining Date", "Status"];
      const teachers = await ctx.db
        .query("teachers")
        .withIndex("by_school_status", (q) => q.eq("schoolId", actor.schoolId))
        .collect();
      for (const t of teachers) {
        rows.push([
          t.employeeId,
          teacherDisplayName(t),
          t.designation ?? "",
          t.qualification ?? "",
          t.email ?? "",
          t.phone ?? "",
          t.joiningDate ?? "",
          t.status,
        ]);
      }
    } else if (exportType === "login_ids") {
      // Never includes passwords or hashes.
      headers = ["Display Name", "Role", "Login ID", "Account Status", "Contact Email"];
      for (const role of ["admin", "teacher", "student"] as const) {
        const members = await ctx.db
          .query("schoolMemberships")
          .withIndex("by_school_role", (q) => q.eq("schoolId", actor.schoolId).eq("role", role))
          .collect();
        for (const m of members) {
          if (m.guardianId) continue;
          rows.push([m.displayName, m.role, m.loginId ?? "", accountState(m), m.email ?? ""]);
        }
      }
    } else if (exportType === "attendance") {
      headers = ["Student Name", "Scholar No", "Class & Section", "Present", "Absent", "Late", "Excused", "Total Marked"];
      const students = await ctx.db
        .query("students")
        .withIndex("by_school_status_name", (q) => q.eq("schoolId", actor.schoolId).eq("status", "active"))
        .collect();
      const enrollments = await ctx.db
        .query("enrollments")
        .withIndex("by_school_year", (q) => q.eq("schoolId", actor.schoolId).eq("academicYearId", yearId))
        .collect();
      const enrByStudent = new Map(enrollments.filter((e) => e.status === "active").map((e) => [e.studentId, e]));

      for (const s of students) {
        const recs = await ctx.db
          .query("attendanceRecords")
          .withIndex("by_student_date", (q) => q.eq("studentId", s._id))
          .collect();
        const schoolRecs = recs.filter((r) => r.schoolId === actor.schoolId);
        let present = 0, absent = 0, late = 0, excused = 0;
        for (const r of schoolRecs) {
          if (r.status === "present") present++;
          else if (r.status === "absent") absent++;
          else if (r.status === "late") late++;
          else if (r.status === "excused") excused++;
        }
        const enr = enrByStudent.get(s._id);
        rows.push([
          fullName(s),
          s.scholarNo ?? "",
          enr ? (sectionNameById.get(enr.sectionId) ?? "") : "",
          String(present),
          String(absent),
          String(late),
          String(excused),
          String(schoolRecs.length),
        ]);
      }
    } else if (exportType === "fees") {
      headers = ["Student Name", "Scholar No", "Class & Section", "Total Billed (INR)", "Total Paid (INR)", "Pending Balance (INR)"];
      const students = await ctx.db
        .query("students")
        .withIndex("by_school_status_name", (q) => q.eq("schoolId", actor.schoolId))
        .collect();
      const enrollments = await ctx.db
        .query("enrollments")
        .withIndex("by_school_year", (q) => q.eq("schoolId", actor.schoolId).eq("academicYearId", yearId))
        .collect();
      const enrByStudent = new Map(enrollments.filter((e) => e.status === "active").map((e) => [e.studentId, e]));
      const fees = await ctx.db
        .query("studentFees")
        .withIndex("by_school_year", (q) => q.eq("schoolId", actor.schoolId).eq("academicYearId", yearId))
        .collect();
      const payments = await ctx.db
        .query("feePayments")
        .withIndex("by_school_year", (q) => q.eq("schoolId", actor.schoolId).eq("academicYearId", yearId))
        .collect();

      const billedMinorByStudent = new Map<string, number>();
      for (const f of fees) {
        if (f.status !== "active") continue;
        billedMinorByStudent.set(f.studentId, (billedMinorByStudent.get(f.studentId) ?? 0) + f.amountMinor);
      }
      const paidMinorByStudent = new Map<string, number>();
      for (const p of payments) {
        if (p.status !== "completed") continue;
        paidMinorByStudent.set(p.studentId, (paidMinorByStudent.get(p.studentId) ?? 0) + p.amountMinor);
      }

      for (const s of students) {
        const billed = billedMinorByStudent.get(s._id) ?? 0;
        const paid = paidMinorByStudent.get(s._id) ?? 0;
        if (billed === 0 && paid === 0) continue;
        const enr = enrByStudent.get(s._id);
        rows.push([
          fullName(s),
          s.scholarNo ?? "",
          enr ? (sectionNameById.get(enr.sectionId) ?? "") : "",
          (billed / 100).toFixed(2),
          (paid / 100).toFixed(2),
          (Math.max(0, billed - paid) / 100).toFixed(2),
        ]);
      }
    } else if (exportType === "marks") {
      headers = ["Student Name", "Scholar No", "Class & Section", "Exam", "Subject", "Marks Obtained", "Max Marks", "Absent"];
      const exams = await ctx.db
        .query("exams")
        .withIndex("by_school_year", (q) => q.eq("schoolId", actor.schoolId).eq("academicYearId", yearId))
        .collect();
      const subjects = await ctx.db
        .query("subjects")
        .withIndex("by_school_code", (q) => q.eq("schoolId", actor.schoolId))
        .collect();
      const subjectNameById = new Map(subjects.map((sub) => [sub._id, sub.name]));
      const students = await ctx.db
        .query("students")
        .withIndex("by_school_status_name", (q) => q.eq("schoolId", actor.schoolId))
        .collect();
      const studentById = new Map(students.map((st) => [st._id, st]));

      for (const exam of exams) {
        for (const classId of exam.classIds) {
          const papers = await ctx.db
            .query("examSubjects")
            .withIndex("by_exam_class", (q) => q.eq("examId", exam._id).eq("classId", classId))
            .collect();
          for (const paper of papers) {
            if (paper.schoolId !== actor.schoolId) continue;
            for (const sec of sections) {
              if (sec.classId !== classId) continue;
              const markRows = await ctx.db
                .query("marks")
                .withIndex("by_paper_section", (q) => q.eq("examSubjectId", paper._id).eq("sectionId", sec._id))
                .collect();
              for (const m of markRows) {
                const st = studentById.get(m.studentId);
                if (!st) continue;
                rows.push([
                  fullName(st),
                  st.scholarNo ?? "",
                  sec.displayName,
                  exam.name,
                  subjectNameById.get(paper.subjectId) ?? "",
                  m.marks !== undefined ? String(m.marks) : "",
                  String(paper.maxMarks),
                  m.isAbsent ? "Yes" : "No",
                ]);
              }
            }
          }
        }
      }
    }

    const label = EXPORT_LABELS[exportType];
    await writeAudit(ctx, {
      schoolId: actor.schoolId,
      actor,
      action: "report.exported",
      entity: { table: "schools", id: actor.schoolId },
      summary: `Exported ${label} sheet (${rows.length} rows)`,
      metadata: { exportType, label, rowCount: rows.length },
    });

    const dateTag = new Date().toISOString().slice(0, 10);
    return {
      filename: `${school.slug}-${exportType}-${dateTag}`,
      headers,
      rows,
    };
  },
});

export const listRecentExports = schoolQuery({
  args: {},
  handler: async (ctx) => {
    requireAnyPermission(ctx.actor, ["reports:read", "reports:finance", "fees:manage", "users:manage"]);
    const logs = await ctx.db
      .query("auditLogs")
      .withIndex("by_school_action", (q) => q.eq("schoolId", ctx.actor.schoolId).eq("action", "report.exported"))
      .order("desc")
      .take(15);

    const out = [];
    for (const log of logs) {
      let exportedBy = "System";
      if (log.actorUserId) {
        const members = await ctx.db
          .query("schoolMemberships")
          .withIndex("by_user", (q) => q.eq("userId", log.actorUserId!))
          .collect();
        const m = members.find((x) => x.schoolId === ctx.actor.schoolId);
        if (m) exportedBy = m.displayName;
      }
      const meta = (log.metadata ?? {}) as { label?: string; exportType?: string; rowCount?: number };
      out.push({
        id: log._id,
        label: meta.label ?? log.summary,
        rowCount: meta.rowCount ?? 0,
        exportedBy,
        at: log._creationTime,
      });
    }
    return out;
  },
});