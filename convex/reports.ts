/**
 * Admin dashboard & school-isolated exports (Core).
 *
 *  - adminDashboard     `reports:read` and/or `reports:finance` / `fees:manage`
 *  - exportSchoolData   Core data exports (students, teachers, Login IDs); module sheets live
 *                       with their modules — see convex/model/exportSheets.ts
 *  - listRecentExports  latest export audit entries for the school
 */
import { v } from "convex/values";
import type { QueryCtx } from "./_generated/server";
import { schoolQuery, schoolReadMutation } from "./core/functions";
import { enabledList, moduleStateOf } from "./model/modules";
import type { ModuleKey } from "./core/modules";
import { hasPermission, requireAnyPermission, requirePermission } from "./core/authorization";
import { isSchoolDay, todayIn } from "./model/calendar";
import { audienceLabel } from "./notices";
import { maybeProvider } from "./core/registry";
import type { Actor } from "./core/actor";
import { fullName, teacherDisplayName } from "./model/academics";
import { accountState } from "./accounts";
import { exportContext, recordExport, type ExportSheet } from "./model/exportSheets";

type Ctx = QueryCtx & { actor: Actor };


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

// ================================================================ data exports (Core sheets)
// Students, teachers and Login IDs are Core / base-module data. Attendance, fees and marks are
// exported by their own modules (attendanceReports.ts, feeReports.ts, examReports.ts), so a school
// without a module cannot export its data. Shared rules: convex/model/exportSheets.ts.

/** Download a Core sheet. Allowed while the school is read-only; every download is audited. */
export const exportSchoolData = schoolReadMutation({
  args: { exportType: v.union(v.literal("students"), v.literal("teachers"), v.literal("login_ids")) },
  handler: async (ctx, { exportType }): Promise<ExportSheet> => {
    const { actor } = ctx;
    if (exportType === "login_ids") requirePermission(actor, "users:manage");
    else requirePermission(actor, "reports:read");
    const { school, sectionName, enrollmentOf } = await exportContext(ctx, actor.schoolId);

    if (exportType === "students") {
      const headers = ["Scholar No", "Admission No", "Full Name", "Class & Section", "Roll No", "Gender", "Status", "Phone", "Email"];
      const students = await ctx.db.query("students").withIndex("by_school_status_name", (q) => q.eq("schoolId", actor.schoolId)).collect();
      const rows = students.map((s) => {
        const enr = enrollmentOf.get(s._id);
        return [
          s.scholarNo ?? "", s.admissionNo, fullName(s),
          enr ? (sectionName.get(enr.sectionId) ?? "") : "Not enrolled",
          enr?.rollNo !== undefined ? String(enr.rollNo) : "",
          s.gender ?? "", s.status, s.phone ?? "", s.email ?? "",
        ];
      });
      return await recordExport(ctx, actor, school, "students", headers, rows);
    }

    if (exportType === "teachers") {
      const headers = ["Employee ID", "Name", "Designation", "Qualification", "Email", "Phone", "Joining Date", "Status"];
      const teachers = await ctx.db.query("teachers").withIndex("by_school_status", (q) => q.eq("schoolId", actor.schoolId)).collect();
      const rows = teachers.map((t) => [t.employeeId, teacherDisplayName(t), t.designation ?? "", t.qualification ?? "", t.email ?? "", t.phone ?? "", t.joiningDate ?? "", t.status]);
      return await recordExport(ctx, actor, school, "teachers", headers, rows);
    }

    // Login IDs: never includes passwords or hashes.
    const headers = ["Display Name", "Role", "Login ID", "Account Status", "Contact Email"];
    const rows: string[][] = [];
    for (const role of ["admin", "teacher", "student"] as const) {
      const members = await ctx.db.query("schoolMemberships").withIndex("by_school_role", (q) => q.eq("schoolId", actor.schoolId).eq("role", role)).collect();
      for (const m of members) {
        if (m.guardianId) continue;
        rows.push([m.displayName, m.role, m.loginId ?? "", accountState(m), m.email ?? ""]);
      }
    }
    return await recordExport(ctx, actor, school, "login_ids", headers, rows);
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
