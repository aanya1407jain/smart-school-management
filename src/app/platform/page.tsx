import type { Metadata } from "next";
import { PlatformSignIn } from "@/features/platform/console/sign-in";

export const metadata: Metadata = { title: "Platform sign-in", robots: { index: false, follow: false } };

/** Operator sign-in for the platform console (our team only; every function re-checks the operator). */
export default function Page() {
  return <PlatformSignIn />;
}
