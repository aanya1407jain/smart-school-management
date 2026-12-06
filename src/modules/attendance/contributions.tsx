"use client";
/** Attendance's contributions to shared screens (src/lib/contributions/types.ts). */
import { api } from "@convex/_generated/api";
import { CalendarCheck2 } from "lucide-react";
import type { ModuleUiContributions } from "@/lib/contributions/types";
import { useSchoolMutation } from "@/lib/convex/membership";
import { RegistersAction, RegistersPanel, RegistersStat } from "@/features/attendance/teacher-dashboard-parts";
import { AttendanceDashboardTile } from "@/features/attendance/student-dashboard-card";
import { AttendanceMetric, AttendanceTrendOverview, attendanceAttention } from "@/features/attendance/admin-dashboard-parts";
import { AttendanceReport } from "@/features/attendance/attendance-report";
import { LeaveRequests, StaffAttendance } from "@/features/attendance/staff-admin";
import { MyLeave } from "@/features/attendance/my-leave";

export const attendanceUi: ModuleUiContributions = {
  dataExports: { module: "attendance", order: 20, items: [{
    type: "attendance",
    title: "Attendance Summary",
    description: "Student-wise present, absent, late and excused day counts.",
    Icon: CalendarCheck2,
    visible: (can) => can("reports:read") || can("attendance:read:all"),
    useRun: () => { const run = useSchoolMutation(api.attendanceReports.exportAttendanceSheet); return () => run({}); },
  }] },
  teachersWorkspace: { module: "attendance", order: 10, tabs: [{ value: "attendance", label: "Staff attendance", Content: StaffAttendance }, { value: "leave", label: "Leave", Content: LeaveRequests }] },
  staffProfile: { module: "attendance", order: 10, Section: MyLeave },
  reportTabs: { module: "attendance", order: 20, tabs: [{ value: "attendance", label: "Attendance", visible: (can) => can("reports:read") || can("attendance:read:all"), Content: AttendanceReport }] },
  adminDashboard: { module: "attendance", order: 10, Metric: AttendanceMetric, attention: attendanceAttention, Overview: AttendanceTrendOverview },
  studentDashboard: { module: "attendance", order: 10, Tile: AttendanceDashboardTile },
  teacherDashboard: { module: "attendance", order: 10, Actions: RegistersAction, Stats: RegistersStat, Panels: RegistersPanel },
};
