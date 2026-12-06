"use client";
/**
 * The LIVE student portal's My Attendance page (Attendance module).
 */
import { api } from "@convex/_generated/api";
import { useSchoolQuery } from "@/lib/convex/membership";
import { LoadingState, PageHeader } from "@/components/ui";
import { AttendanceOverview } from "./attendance-overview";
import { MissingRecord, EnrollmentNotice, useMyProfile } from "@/features/student-portal/live-portal";

export function LiveMyAttendance() {
  const p = useMyProfile();
  const h = useSchoolQuery(api.attendance.studentHistory, p?.state === "ok" && p.academicYear ? { studentId: p.student.studentId } : "skip");
  if (p === undefined || (p.state === "ok" && p.academicYear && h === undefined)) return <LoadingState variant="page" label="Loading attendance" />;
  if (p.state === "no_student_record") return <MissingRecord />;
  if (!p.academicYear || !h) {
    return <><PageHeader title="My Attendance" /><EnrollmentNotice p={p} /></>;
  }
  return (
    <div data-testid="live-attendance">
      <PageHeader title="My Attendance" description={`Your attendance for ${p.academicYear.name}, updated as soon as your teacher saves the register.`} />
      <EnrollmentNotice p={p} />
      <AttendanceOverview records={h.records} threshold={h.lowAttendanceThreshold} lateCountsAsPresent={h.lateCountsAsPresent} />
    </div>
  );
}
