/**
 * Offline demo build only (NEXT_PUBLIC_OFFLINE_DEMO=1): every page the demo can
 * open, including one per demo record, so the service worker (public/sw.js)
 * can download them all for use without a network. The demo seed is
 * deterministic, so these ids match the data each browser seeds for itself.
 */
import { NextResponse } from "next/server";
import { isOfflineDemo } from "@/lib/convex/config";
import { createSeedDatabase } from "@/lib/mock-data/seed";

const STATIC_ROUTES = [
  "/", "/login",
  "/admin/dashboard", "/admin/academics", "/admin/attendance", "/admin/audit", "/admin/examinations", "/admin/examinations/marks",
  "/admin/fees", "/admin/notices", "/admin/notifications", "/admin/profile", "/admin/promotions", "/admin/reports", "/admin/settings",
  "/admin/students", "/admin/students/new", "/admin/teachers", "/admin/teachers/new", "/admin/timetable",
  "/admin/accounts", "/admin/credentials", "/admin/permissions", "/account",
  "/teacher/dashboard", "/teacher/attendance", "/teacher/classes", "/teacher/examinations", "/teacher/examinations/marks",
  "/teacher/homework", "/teacher/notices", "/teacher/notifications", "/teacher/profile", "/teacher/remarks", "/teacher/timetable",
  "/student/dashboard", "/student/attendance", "/student/certificates", "/student/fees", "/student/homework", "/student/notices",
  "/student/notifications", "/student/profile", "/student/results", "/student/timetable",
];

export function GET() {
  if (!isOfflineDemo) return new NextResponse(null, { status: 404 });
  const db = createSeedDatabase();
  const routes = [
    ...STATIC_ROUTES,
    ...db.students.flatMap((s) => [`/admin/students/${s.id}`, `/admin/students/${s.id}/edit`, `/admin/fees/${s.id}`, `/teacher/students/${s.id}`]),
    ...db.teachers.flatMap((t) => [`/admin/teachers/${t.id}`, `/admin/teachers/${t.id}/edit`]),
    ...db.exams.flatMap((e) => [`/admin/examinations/${e.id}`, `/teacher/examinations/${e.id}`]),
    ...db.sections.map((s) => `/teacher/classes/${s.id}`),
    ...db.homework.map((h) => `/teacher/homework/${h.id}`),
  ];
  return NextResponse.json({ routes }, { headers: { "Cache-Control": "no-store" } });
}
