import { Suspense } from "react";
import type { Metadata } from "next";
import { PlatformCreateSchool } from "@/features/platform/console/create-school";

export const metadata: Metadata = { title: "Create school · Platform", robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense>
      <PlatformCreateSchool />
    </Suspense>
  );
}
