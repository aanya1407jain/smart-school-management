/**
 * School data exports (Reports → Data exports). Each sheet is built by the
 * module that owns its data — Core: students, teachers, Login IDs
 * (convex/reports.ts); Attendance (attendanceReports.ts); Fees
 * (feeReports.ts); Examinations (examReports.ts) — so a school without a
 * module cannot export its data, and no module reads another's tables.
 *
 * Every export is permission-checked by its function, scoped to the caller's
 * school, allowed while the school is read-only (that is when schools export
 * their data), and written to the audit log here. The browser turns the rows
 * into an .xlsx file. Passwords and hashes are never part of any sheet.
 */
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Actor } from "../core/actor";
import { getCurrentAcademicYearId } from "../core/authorization";
import { todayIn } from "./calendar";
import { writeAudit } from "./audit";

export const EXPORT_LABELS = {
  students: "Students",
  teachers: "Teachers",
  login_ids: "Login IDs & Account Status",
  attendance: "Attendance",
  fees: "Fees",
  marks: "Marks",
} as const;
export type ExportType = keyof typeof EXPORT_LABELS;

/** What an export function returns; the browser writes it as `<filename>.xlsx`. */
export type ExportSheet = { filename: string; sheet: string; headers: string[]; rows: string[][] };

/** The school, its current year, section names and active enrollments (shared by every sheet). */
export async function exportContext(ctx: QueryCtx, schoolId: Id<"schools">) {
  const school = (await ctx.db.get(schoolId))!;
  const yearId = await getCurrentAcademicYearId(ctx, schoolId);
  const sections = await ctx.db.query("sections").withIndex("by_school_year", (q) => q.eq("schoolId", schoolId).eq("academicYearId", yearId)).collect();
  const enrollments = await ctx.db.query("enrollments").withIndex("by_school_year", (q) => q.eq("schoolId", schoolId).eq("academicYearId", yearId)).collect();
  return {
    school,
    yearId,
    sections,
    sectionName: new Map<Id<"sections">, string>(sections.map((s) => [s._id, s.displayName])),
    enrollmentOf: new Map<Id<"students">, Doc<"enrollments">>(enrollments.filter((e) => e.status === "active").map((e) => [e.studentId, e])),
  };
}

/** Write the audit entry for one export and return the sheet. */
export async function recordExport(
  ctx: MutationCtx,
  actor: Actor,
  school: Doc<"schools">,
  exportType: ExportType,
  headers: string[],
  rows: string[][],
): Promise<ExportSheet> {
  const label = EXPORT_LABELS[exportType];
  await writeAudit(ctx, {
    schoolId: actor.schoolId,
    actor,
    action: "report.exported",
    entity: { table: "schools", id: actor.schoolId },
    summary: `Exported ${label} sheet (${rows.length} rows)`,
    metadata: { exportType, label, rowCount: rows.length },
  });
  return { filename: `${school.slug}-${exportType}-${todayIn(school.timezone)}`, sheet: label, headers, rows };
}
