"use client";
/** Fees' tile on the student dashboard (contributed, see src/modules/fees/contributions.tsx). Amounts arrive in paise. */
import { api } from "@convex/_generated/api";
import { useSchoolQuery } from "@/lib/convex/membership";
import { StatusBadge } from "@/components/ui";
import type { StudentDashboardSlot } from "@/lib/contributions/types";
import { SummaryTile } from "@/features/dashboard/student-tiles";
import { formatCurrency } from "@/lib/utils/format";
import { formatShortDate, todayISO } from "@/lib/utils/dates";

export function FeeStatusTile({ studentId }: StudentDashboardSlot) {
  const f = useSchoolQuery(api.fees.myFees, { studentId });
  const today = todayISO();
  if (!f || f.state !== "ok") {
    return <SummaryTile href="/student/fees" label="Fee status" value="—" hint={f === undefined ? "Loading…" : "No fees for this year"} tone="lavender" wide testId="dash-fees" />;
  }
  const open = f.obligations.filter((o) => o.outstandingMinor > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const next = open[0];
  const outstanding = f.totals.outstandingMinor;
  const standing = outstanding <= 0 ? "paid" : open.some((o) => o.dueDate < today) ? "overdue" : "pending";
  return (
    <SummaryTile
      href="/student/fees" label="Fee status" tone="lavender" wide testId="dash-fees"
      value={f.obligations.length === 0 ? "—" : outstanding > 0 ? formatCurrency(outstanding / 100) : "Paid"}
      hint={f.obligations.length === 0 ? "No fees assigned yet" : next ? `${next.label} · due ${formatShortDate(next.dueDate)}` : "No dues pending"}
      badge={f.obligations.length > 0 ? <StatusBadge status={standing} /> : undefined}
    />
  );
}
