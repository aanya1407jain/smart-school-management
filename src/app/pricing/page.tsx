import type { Metadata } from "next";
import { PricingPage } from "@/features/marketing/info-pages";

export const metadata: Metadata = {
  title: "Pricing: free trial and yearly licence",
  description: "Start with a free trial for your school, then a yearly licence priced for the modules you use. Talk to us for a quote.",
};

export default function Page() {
  return <PricingPage />;
}
