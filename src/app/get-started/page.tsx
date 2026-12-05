import { Suspense } from "react";
import type { Metadata } from "next";
import { GetStartedPage } from "@/features/marketing/get-started-form";

export const metadata: Metadata = {
  title: "Request a free trial or book a demo",
  description: "Tell us about your school to request a free trial of Atrium or book a demo.",
};

export default function Page() {
  return (
    <Suspense>
      <GetStartedPage />
    </Suspense>
  );
}
