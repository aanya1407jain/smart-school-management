/**
 * Fee reports (Fees): billed / concession / collected / outstanding per class. Moved from convex/reports.ts.
 */
import { v } from "convex/values";
import { moduleMutation, moduleQuery } from "./core/functions";
import { requireModule } from "./model/modules";
import { getCurrentAcademicYearId, getInSchool, requireAnyPermission } from "./core/authorization";
import { todayIn } from "./model/calendar";
import { feeByClass } from "./model/feeRecords";
import { fullName } from "./model/academics";
import { exportContext, recordExport, type ExportSheet } from "./model/exportSheets";

const administrationQuery = moduleQuery("administration");
/** Data exports: allowed while the school is read-only (reading, audited). */
const administrationReadMutation = moduleMutation("administration", { allowReadOnly: true });

/** Fee position for the year, per class. Reads each enrolled student's ledger once (≤ 5000 students). */
export const feeSummary = administrationQuery({
  args: { academicYearId: v.optional(v.id("academicYears")) },
  handler: async (ctx, { academicYearId }) => {
    await requireModule(ctx, ctx.actor.schoolId, "finance"); // data comes from that module (administration checked by the wrapper)
    requireAnyPermission(ctx.actor, ["reports:finance", "fees:manage"]);
    const yearId = academicYearId ? (await getInSchool(ctx, "academicYears", academicYearId, "Academic year"))._id : await getCurrentAcademicYearId(ctx, ctx.actor.schoolId);
    const year = (await ctx.db.get(yearId))!;
    const school = (await ctx.db.get(ctx.actor.schoolId))!;
    const today = todayIn(school.timezone);
    return { academicYear: year.name, ...(await feeByClass(ctx, ctx.actor.schoolId, yearId, today)) };
  },
});

// ================================================================ data export (Reports → Data exports)
// Built here so only schools with this module can export it. Shared rules: model/exportSheets.ts.

/** Billed / paid / pending per student for the current year, as a sheet. Allowed while read-only. */
export const exportFeeSheet = administrationReadMutation({
  args: {},
  handler: async (ctx): Promise<ExportSheet> => {
    const { actor } = ctx;
    await requireModule(ctx, ctx.actor.schoolId, "finance");
    requireAnyPermission(actor, ["reports:finance", "fees:manage"]);
    const { school, yearId, sectionName, enrollmentOf } = await exportContext(ctx, actor.schoolId);
    const headers = ["Student Name", "Scholar No", "Class & Section", "Total Billed (INR)", "Total Paid (INR)", "Pending Balance (INR)"];
    const students = await ctx.db.query("students").withIndex("by_school_status_name", (q) => q.eq("schoolId", actor.schoolId)).collect();
    const fees = await ctx.db.query("studentFees").withIndex("by_school_year", (q) => q.eq("schoolId", actor.schoolId).eq("academicYearId", yearId)).collect();
    const payments = await ctx.db.query("feePayments").withIndex("by_school_year", (q) => q.eq("schoolId", actor.schoolId).eq("academicYearId", yearId)).collect();
    const billed = new Map<string, number>();
    for (const f of fees) if (f.status === "active") billed.set(f.studentId, (billed.get(f.studentId) ?? 0) + f.amountMinor);
    const paid = new Map<string, number>();
    for (const p of payments) if (p.status === "completed") paid.set(p.studentId, (paid.get(p.studentId) ?? 0) + p.amountMinor);
    const rupees = (minor: number) => (minor / 100).toFixed(2);
    const rows: string[][] = [];
    for (const s of students) {
      const b = billed.get(s._id) ?? 0, pd = paid.get(s._id) ?? 0;
      if (b === 0 && pd === 0) continue;
      const enr = enrollmentOf.get(s._id);
      rows.push([fullName(s), s.scholarNo ?? "", enr ? (sectionName.get(enr.sectionId) ?? "") : "", rupees(b), rupees(pd), rupees(Math.max(0, b - pd))]);
    }
    return await recordExport(ctx, actor, school, "fees", headers, rows);
  },
});
