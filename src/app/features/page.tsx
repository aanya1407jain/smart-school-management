import type { Metadata } from "next";
import { FeaturesOverview } from "@/features/marketing/feature-pages";

export const metadata: Metadata = {
  title: "Features: school management software",
  description: "Student management, exams and report cards, attendance and teacher check-in, fees, notices and reports. Five modules for your school.",
};

export default function Page() {
  return <FeaturesOverview />;
}
