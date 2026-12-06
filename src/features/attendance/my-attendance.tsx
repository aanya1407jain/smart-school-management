"use client";

/**
 * "My Attendance" for DEMO sessions (Aster Academy demo personas). Live
 * school accounts get `LiveMyAttendance` (student-portal/live-portal.tsx,
 * Convex `attendance.studentHistory`) — see src/app/student/attendance/page.tsx.
 *
 * Data comes from the demo dataset through `services.attendance`, which checks
 * that the signed-in student may see the selected student. Nothing
 * is invented: with no records the page shows empty states.
 *
 * Layout (summary card, month-by-month chart, calendar) from d78a25d; the
 * arithmetic follows the product rules in ./attendance-summary.ts.
 */
import { services } from "@/lib/services";
import { useQuery } from "@/lib/hooks/use-query";
import { useActiveStudentId } from "@/features/auth/session-provider";
import { EmptyState, PageHeader, QueryView } from "@/components/ui";
import { AttendanceOverview } from "./attendance-overview";

export function MyAttendance() {
  const studentId = useActiveStudentId();
  const q = useQuery(() => services.attendance.getStudentAttendance(studentId!), [studentId], { enabled: !!studentId });

  return (
    <div>
      <PageHeader
        title="My Attendance"
        description="Your attendance for the 2026–27 academic year, updated as soon as your teacher saves the register."
      />
      {!studentId ? (
        <EmptyState title="No student selected" description="This account is not linked to a student record." />
      ) : (
        <QueryView query={q}>
          {(d) => <AttendanceOverview key={studentId} records={d.records} threshold={d.threshold} lateCountsAsPresent={d.lateCountsAsPresent} />}
        </QueryView>
      )}
    </div>
  );
}
