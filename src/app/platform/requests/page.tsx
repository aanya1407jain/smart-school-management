import type { Metadata } from "next";
import { PlatformRequests } from "@/features/platform/console/requests";

export const metadata: Metadata = { title: "Website requests · Platform", robots: { index: false, follow: false } };

export default function Page() {
  return <PlatformRequests />;
}
