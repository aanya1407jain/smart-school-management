import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminCheckIns } from "@/features/attendance/check-in/admin-check-ins";

export const metadata: Metadata = { title: "Teacher check-ins" };
export default function Page() {
  return <Suspense><AdminCheckIns /></Suspense>;
}
