import type { Metadata } from "next";
import { PlatformSchoolDetailScreen } from "@/features/platform/console/school-detail";

export const metadata: Metadata = { title: "School · Platform", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ schoolId: string }> }) {
  const { schoolId } = await params;
  return <PlatformSchoolDetailScreen schoolId={schoolId} />;
}
