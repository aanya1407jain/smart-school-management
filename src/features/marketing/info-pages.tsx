"use client";
/** /pricing and /faq (MARKETING_SITE.md §6, §8). No prices are shown until they are approved. */
import Link from "next/link";
import { FaqList, PricingTiers } from "@/features/landing/more";
import { useTrialFacts } from "./site-api";
import { CtaBand, MarketingShell, PageIntro } from "./marketing-shell";

export function PricingPage() {
  const trial = useTrialFacts();
  const days = trial?.trialDays ?? 120;
  const grace = trial?.readOnlyDaysAfterTrial ?? 30;
  const steps = [
    ["Trial", `${days} days with your own school and every module you asked for.`],
    ["View and export", `If you haven't chosen a plan when the trial ends, the school stays open for ${grace} more days to view and export, but not change.`],
    ["Paused", "After that, sign-in pauses until you choose a licence. Your data isn't shown to anyone else."],
  ];
  return (
    <MarketingShell>
      <PageIntro
        title={<>Start free. Pay yearly when you&apos;re ready<span className="text-marigold">.</span></>}
        text="Try Atrium with your own school first. The yearly licence is priced for your school, by the modules you use and its size, so we'll give you a quote."
      />
      <section className="mx-auto max-w-[1200px] px-5 sm:px-8"><PricingTiers /></section>

      <section className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
        <h2 className="text-[30px] font-semibold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[38px]">How the trial works</h2>
        <ol className="mt-8 grid gap-3 md:grid-cols-3">
          {steps.map(([t, d], k) => (
            <li key={t} className="rounded-[22px] bg-surface p-6 shadow-card">
              <span className="figures grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-[14px] font-semibold text-white">{k + 1}</span>
              <p className="mt-4 text-[16px] font-semibold text-ink">{t}</p>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">{d}</p>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-[14px] text-ink-muted">Moving to a licence keeps everything you set up during the trial. Questions about price? <Link href="/get-started?kind=demo" className="font-medium text-brand-700 hover:text-brand-800">Talk to us</Link>.</p>
      </section>
      <CtaBand />
    </MarketingShell>
  );
}

export function FaqPage() {
  return (
    <MarketingShell>
      <PageIntro title="Questions schools ask" text="Straight answers about setup, your data, phones and accounts." />
      <section className="mx-auto max-w-[1200px] px-5 sm:px-8"><FaqList /></section>
      <CtaBand title="Still have a question?" text="Book a demo and ask us anything, or request a free trial and see for yourself." />
    </MarketingShell>
  );
}

