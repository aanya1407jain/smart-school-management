"use client";
/** Attendance's tile on the student dashboard (contributed, see src/modules/attendance/contributions.tsx). */
import Link from "next/link";
import { api } from "@convex/_generated/api";
import { useSchoolQuery } from "@/lib/convex/membership";
import { Badge, GlassCard, ProgressRing } from "@/components/ui";
import type { StudentDashboardSlot } from "@/lib/contributions/types";

export function AttendanceDashboardTile({ studentId, active }: StudentDashboardSlot) {
  const h = useSchoolQuery(api.attendance.studentHistory, active ? { studentId } : "skip");
  const counted = h ? h.records.filter((r) => r.status !== "excused").length : 0;
  const attended = h ? h.totals.presentCount + h.totals.lateCount : 0;
  const low = h?.percentage != null && h.percentage < h.lowAttendanceThreshold;
  return (
    <Link href="/student/attendance" data-testid="dash-attendance" className="group col-span-2 block rounded-[22px] focus-visible:shadow-focus xl:col-span-1">
      <GlassCard hover className="lift flex h-full items-center gap-4 rounded-[22px] p-5">
        <ProgressRing value={h?.percentage ?? null} size={84} stroke={8} tone={low ? "plum" : "teal"} />
        <div>
          <p className="text-[13px] font-medium text-ink-muted">Attendance</p>
          <p className="mt-1 text-sm text-ink-soft">{!active ? "Not enrolled this year" : !h ? "Loading…" : h.percentage == null ? "No attendance marked yet" : `${attended} of ${counted} days`}</p>
          {h && h.percentage != null && (low ? <Badge tone="plum" className="mt-2">Below {h.lowAttendanceThreshold}%</Badge> : <Badge tone="teal" className="mt-2">On track</Badge>)}
        </div>
      </GlassCard>
    </Link>
  );
}
