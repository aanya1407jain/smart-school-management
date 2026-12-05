import type { Metadata } from "next";
import { PlatformActivity } from "@/features/platform/console/activity";

export const metadata: Metadata = { title: "Activity · Platform", robots: { index: false, follow: false } };

export default function Page() {
  return <PlatformActivity />;
}
