import type { Metadata } from "next";
import { Suspense } from "react";
import { TeacherCheckIn } from "@/features/attendance/check-in/teacher-check-in";

export const metadata: Metadata = { title: "Check in" };
export default function Page() {
  return <Suspense><TeacherCheckIn /></Suspense>;
}
