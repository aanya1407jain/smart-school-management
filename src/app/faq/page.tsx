import type { Metadata } from "next";
import { FaqPage } from "@/features/marketing/info-pages";

export const metadata: Metadata = {
  title: "FAQ: school management software questions",
  description: "Setup, importing your data, data safety, phones, student accounts and passwords: answers about Atrium.",
};

export default function Page() {
  return <FaqPage />;
}
