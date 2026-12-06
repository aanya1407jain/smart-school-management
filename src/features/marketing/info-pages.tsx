"use client";
/** /pricing and /faq (MARKETING_SITE.md §6, §8). Plans are shown; prices are quoted per school until approved. */
import Link from "next/link";
import { FaqList, GroupsBand, PlanComparison, PricingTiers, TrialStrip } from "@/features/landing/more";
import { Reveal } from "@/features/landing/bits";
import { PRICING_FAQS } from "./content";

const H2 = "text-[30px] font-semibold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[38px]";
import { useTrialFacts } from "./site-api";
import { CtaBand, MarketingShell, PageIntro } from "./marketing-shell";

export function PricingPage() {
  const trial = useTrialFacts();
  const days = trial?.trialDays ?? 120;
  const grace = trial?.readOnlyDaysAfterTrial ?? 30;
  const steps: [string, string, string][] = [
    ["Free trial", `${days} days`, "Your own school with the modules you asked for. Import students and staff and use it every day."],
    ["Choose a plan", "Any time", "Pick Starter, Standard or Complete. Everything you set up during the trial carries over."],
    ["If you don't choose yet", `${grace} days`, "The school stays open to view and export, but not change. After that, sign-in pauses until you choose."],
  ];
  return (
    <MarketingShell>
      <PageIntro
        title={<>Plans that fit your school<span className="text-marigold">.</span></>}
        text="Start with a free trial. When you're ready, choose the plan with the modules you need, and we'll quote a yearly licence for your school's size."
      />
      <section className="mx-auto max-w-[1200px] space-y-4 px-5 sm:px-8">
        <TrialStrip />
        <PricingTiers />
        <p className="pt-2 text-center text-[13px] text-ink-muted">Need only some modules? Each school can be set up with any combination. <Link href="/get-started?kind=demo" className="font-medium text-brand-700 hover:text-brand-800">Ask us</Link>.</p>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
        <Reveal>
          <h2 className={H2}>Compare plans</h2>
          <p className="mt-3 max-w-[560px] text-[15.5px] leading-relaxed text-ink-muted">Every plan shares the same records, accounts and security. Plans differ only in which modules are switched on.</p>
          <div className="mt-8"><PlanComparison /></div>
        </Reveal>
      </section>

      <GroupsBand />

      <section className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
        <Reveal>
          <h2 className={H2}>From trial to licence</h2>
          <ol className="relative mt-10 grid gap-4 md:grid-cols-3">
            <span aria-hidden className="absolute left-[16%] right-[16%] top-5 hidden h-[3px] rounded-full bg-gradient-to-r from-brand-600 via-marigold to-line md:block" />
            {steps.map(([t, when, d], k) => (
              <li key={t} className="relative flex flex-col items-center text-center">
                <span className="figures relative z-[1] grid h-10 w-10 place-items-center rounded-full bg-brand-600 text-[15px] font-semibold text-white ring-[6px] ring-surface">{k + 1}</span>
                <div className="depth mt-5 w-full flex-1 rounded-[22px] bg-surface p-6 text-left">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-brand-700">{when}</p>
                  <p className="mt-1 text-[17px] font-semibold text-ink">{t}</p>
                  <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </Reveal>
      </section>

      <section className="bg-ground py-20">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 sm:px-8 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <h2 className={H2}>Pricing questions</h2>
            <p className="mt-3 text-[15.5px] leading-relaxed text-ink-muted">Anything else about plans or licences? <Link href="/get-started?kind=demo" className="font-medium text-brand-700 hover:text-brand-800">Talk to our team</Link>.</p>
          </div>
          <FaqList items={PRICING_FAQS} />
        </div>
      </section>
      <CtaBand />
    </MarketingShell>
  );
}

export function FaqPage() {
  const topics: [string, string][] = [["Setup", "Getting your school started and importing data"], ["Data safety", "Who sees what, audit log and exports"], ["Phones", "Installs like an app, no app store"], ["Accounts", "Login IDs and passwords issued by the school"]];
  return (
    <MarketingShell>
      <PageIntro title={<>Questions schools ask<span className="text-marigold">.</span></>} text="Straight answers about setup, your data, phones and accounts." />
      <section className="mx-auto grid max-w-[1200px] gap-10 px-5 sm:px-8 lg:grid-cols-[0.75fr_1.25fr]">
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="depth rounded-[24px] bg-surface p-6">
            <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-brand-700">What&apos;s covered</p>
            <ul className="mt-4 space-y-3">
              {topics.map(([t, d]) => (
                <li key={t} className="flex gap-3"><span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-marigold" /><span><span className="block text-[14.5px] font-semibold text-ink">{t}</span><span className="text-[13px] text-ink-muted">{d}</span></span></li>
              ))}
            </ul>
          </div>
          <div className="relative overflow-hidden rounded-[24px] bg-brand-700 p-6 text-white">
            <span aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-[0.08]" />
            <p className="relative text-[17px] font-semibold">Didn&apos;t find your answer?</p>
            <p className="relative mt-1.5 text-[14px] leading-relaxed text-white/75">Book a short demo and ask us anything about your school.</p>
            <Link href="/get-started?kind=demo" className="relative mt-5 inline-flex h-10 items-center rounded-xl bg-white px-4 text-[14px] font-medium text-ink hover:bg-surface-2">Book a demo</Link>
          </div>
        </aside>
        <div className="depth rounded-[24px] bg-surface px-5 sm:px-8"><FaqList /></div>
      </section>
      <CtaBand title="Still have a question?" text="Book a demo and ask us anything, or request a free trial and see for yourself." />
    </MarketingShell>
  );
}

