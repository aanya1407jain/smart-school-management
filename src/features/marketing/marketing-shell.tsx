"use client";
/** Frame for the public website pages (features, pricing, FAQ, get started): the landing nav and footer. */
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { landingRouteFor } from "@/lib/permissions";
import { LandingNav } from "@/features/landing/hero";
import { Footer } from "@/features/landing/sections";
import { cn } from "@/lib/utils/cn";
import { IconTile, type AppIconName } from "@/components/icons/app-icon";

export function MarketingShell({ children }: { children: React.ReactNode }) {
  const { status, user } = useSession();
  const signedIn = status === "authenticated" && !!user;
  return (
    <div className="min-h-screen bg-surface text-ink">
      <LandingNav signedIn={signedIn} home={user ? landingRouteFor(user) : "/login"} />
      <main>{children}</main>
      <Footer />
    </div>
  );
}

/** Module icons floating at different depths beside a page title (decorative; hidden on small screens). */
const FLOATERS: [AppIconName, string, string][] = [
  ["attendance", "left-[7%] top-[22%]", "0s"],
  ["fees", "left-[13%] top-[62%]", "1.2s"],
  ["exams", "right-[8%] top-[26%]", "0.6s"],
  ["students", "right-[14%] top-[64%]", "1.8s"],
];

export function PageIntro({ eyebrow, title, text, children, className }: { eyebrow?: React.ReactNode; title: React.ReactNode; text?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <section className={cn("relative overflow-hidden", className)}>
      <div aria-hidden className="aurora pointer-events-none absolute -top-56 left-1/2 h-[520px] w-[1000px] -translate-x-1/2" />
      <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[220px] overflow-hidden"><div className="grid-floor absolute inset-x-[-20%] top-0 h-[420px]" /></div>
      <div aria-hidden className="pointer-events-none absolute inset-0 hidden [perspective:900px] lg:block">
        {FLOATERS.map(([icon, pos, delay], k) => (
          <span key={icon} className={cn("absolute", pos)} style={{ transform: `rotateY(${k % 2 ? -18 : 18}deg) rotateX(8deg)` }}>
            <span className="float-y block rounded-2xl bg-surface p-2 shadow-lift" style={{ animationDelay: delay }}><IconTile name={icon} size="md" /></span>
          </span>
        ))}
      </div>
      <div className="relative mx-auto max-w-[1200px] px-5 pb-12 pt-14 text-center sm:px-8 sm:pt-20">
        {eyebrow && <div className="mb-5 flex justify-center">{eyebrow}</div>}
        <h1 className="mx-auto max-w-[820px] text-[40px] font-semibold leading-[1.04] tracking-[-0.05em] text-ink sm:text-[56px]">{title}</h1>
        {text && <p className="mx-auto mt-5 max-w-[580px] text-[17px] leading-relaxed text-ink-muted">{text}</p>}
        {children}
      </div>
    </section>
  );
}

export function TrialButtons({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2.5 sm:flex-row", className)}>
      <Link href="/get-started?kind=trial" className="group inline-flex h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 text-[15px] font-medium text-white shadow-button transition-colors hover:bg-brand-700">
        Request a free trial <ArrowRight className="icon-nudge h-4 w-4" />
      </Link>
      <Link href="/get-started?kind=demo" className="inline-flex h-11 items-center gap-2 rounded-xl bg-surface px-5 text-[15px] font-medium text-ink shadow-card transition-colors hover:bg-surface-2">Book a demo</Link>
    </div>
  );
}

export function CtaBand({ title = "See it with your own school.", text = "Request a free trial, or book a demo and we'll walk you through it." }: { title?: string; text?: string }) {
  return (
    <section className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8 sm:py-24">
      <div className="rounded-[32px] bg-marigold px-6 py-12 text-center sm:px-12 sm:py-16">
        <h2 className="mx-auto max-w-[620px] text-[32px] font-semibold leading-[1.05] tracking-[-0.045em] text-ink sm:text-[44px]">{title}</h2>
        <p className="mx-auto mt-3 max-w-[460px] text-[16px] text-ink/70">{text}</p>
        <TrialButtons className="mt-7" />
      </div>
    </section>
  );
}
