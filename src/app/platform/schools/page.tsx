import type { Metadata } from "next";
import { PlatformSchools } from "@/features/platform/console/schools-list";

export const metadata: Metadata = { title: "Schools · Platform", robots: { index: false, follow: false } };

export default function Page() {
  return <PlatformSchools />;
}
