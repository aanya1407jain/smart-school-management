"use client";
/** /features and /features/[module] (MARKETING_SITE.md §5). */
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { AppIcon, IconTile } from "@/components/icons/app-icon";
import { Reveal } from "@/features/landing/bits";
import { CheckInCard, FaqList } from "@/features/landing/more";
import { CtaBand, MarketingShell, PageIntro, TrialButtons } from "./marketing-shell";
import { BackButton, SpotLink, useRestoreSpot } from "./back-nav";
import { FEATURE_PAGES, WITH_EVERY_MODULE, type FeaturePage } from "./content";
import { ScrollTilt, TiltCard } from "./motion3d";
import { ModulePreview } from "./previews";

/** What someone would type in Ask Atrium (⌘K) to open this module. */
const PROMPTS: Record<FeaturePage["slug"], string> = {
  students: "find Aarav Sharma",
  academics: "unit test 2 marks",
  attendance: "take attendance 10-A",
  fees: "who hasn't paid term 2",
  administration: "post a notice about sports day",
};

const H2 = "text-[30px] font-semibold leading-[1.08] tracking-[-0.04em] text-ink sm:text-[38px]";

export function FeaturesOverview() {
  useRestoreSpot();
  return (
    <MarketingShell>
      <PageIntro
        title={<>Everything a school runs on, in <span className="font-serif font-normal italic tracking-[-0.02em]">five modules</span><span className="text-marigold">.</span></>}
        text="Students, academics, attendance, fees and administration. Each school is set up with the modules it needs, and they all share the same records."
      >
        <TrialButtons className="mt-8" />
      </PageIntro>
      <section className="mx-auto max-w-[1200px] px-5 pb-8 sm:px-8">
        <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
          {FEATURE_PAGES.map((m) => (
            <TiltCard key={m.slug} className="h-full rounded-[24px]" max={5}>
              <SpotLink href={`/features/${m.slug}`} className="group grid h-full gap-5 rounded-[24px] bg-surface p-5 shadow-card transition-shadow duration-300 [transform-style:preserve-3d] hover:shadow-lift sm:grid-cols-[1fr_1.05fr] sm:p-6">
                <div className="flex flex-col">
                  <div className="flex items-center gap-3"><IconTile name={m.icon} size="md" /><h2 className="text-[18px] font-semibold tracking-[-0.02em] text-ink">{m.name}</h2></div>
                  <p className="mt-3 text-[14.5px] leading-relaxed text-ink-muted">{m.headline}</p>
                  <ul className="mt-4 flex flex-1 flex-wrap content-start gap-1.5">
                    {m.included.map((f) => <li key={f.title} className="rounded-lg bg-bg px-2.5 py-1 text-[12.5px] text-ink-soft">{f.title}</li>)}
                  </ul>
                  <span className="mt-5 inline-flex items-center gap-1 text-[13.5px] font-medium text-brand-700">Read more <ArrowRight className="icon-nudge h-3.5 w-3.5" /></span>
                </div>
                <div className="self-center rounded-[18px] bg-ground p-3.5 [transform:translateZ(30px)]"><ModulePreview slug={m.slug} /></div>
              </SpotLink>
            </TiltCard>
          ))}
          <div className="relative overflow-hidden rounded-[24px] bg-brand-700 p-6 text-white">
            <span aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-[0.08]" />
            <h2 className="relative text-[18px] font-semibold tracking-[-0.02em]">With every module</h2>
            <ul className="relative mt-4 grid gap-2 sm:grid-cols-2">
              {WITH_EVERY_MODULE.map((t) => <li key={t} className="flex gap-2 text-[14px] text-white/80"><Check className="mt-[3px] h-4 w-4 shrink-0 text-marigold" />{t}</li>)}
            </ul>
          </div>
        </div>
      </section>
      <CtaBand />
    </MarketingShell>
  );
}

export function FeatureModulePage({ page }: { page: FeaturePage }) {
  const others = FEATURE_PAGES.filter((p) => p.slug !== page.slug);
  useRestoreSpot();
  return (
    <MarketingShell>
      <div className="mx-auto max-w-[1200px] px-5 pt-6 sm:px-8"><BackButton /></div>
      <PageIntro
        eyebrow={<Link href="/features" className="inline-flex items-center gap-2 rounded-full bg-surface py-1 pl-1 pr-3 text-[13px] font-medium text-ink-soft shadow-card hover:text-ink"><IconTile name={page.icon} size="sm" />{page.name}</Link>}
        title={page.headline}
        text={page.problem}
      >
        <TrialButtons className="mt-8" />
      </PageIntro>

      <ScrollTilt className="mx-auto max-w-[880px] px-5 sm:px-8">
        <div className="rounded-[26px] bg-brand-700 p-2.5 shadow-[0_50px_90px_-40px_rgb(17_19_24/0.5)]">
          <div className="flex items-center gap-2.5 rounded-[18px] bg-white px-3 py-3">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-marigold"><AppIcon name="spark" className="h-[18px] w-[18px]" /></span>
            <span className="font-mono text-[13.5px] text-ink">{PROMPTS[page.slug]}</span>
            <span className="kbd ml-auto">↵</span>
          </div>
          <div className="mt-2.5 grid gap-4 rounded-[18px] bg-white p-5 sm:grid-cols-[1fr_1.4fr] sm:p-6">
            <div>
              <div className="flex items-center gap-2.5"><IconTile name={page.icon} size="md" live /><p className="text-[15px] font-semibold text-ink">{page.name}</p></div>
              <ul className="mt-4 space-y-2">
                {page.outcomes.map((o) => <li key={o} className="flex gap-2 text-[13px] leading-relaxed text-ink-muted"><Check className="mt-[3px] h-3.5 w-3.5 shrink-0 text-brand-600" />{o}</li>)}
              </ul>
            </div>
            <div className="rounded-[16px] bg-ground p-4"><ModulePreview slug={page.slug} size="lg" /></div>
          </div>
        </div>
        <p className="mt-3 text-center text-[12px] text-ink-muted">Illustrative data from a demo school.</p>
      </ScrollTilt>

      <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8">
        <Reveal>
          <h2 className={H2}>What&apos;s included</h2>
          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {page.included.map((f) => (
              <div key={f.title} className="rounded-[22px] bg-surface p-5 shadow-card transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:shadow-lift">
                <p className="flex items-center gap-2.5 text-[15.5px] font-semibold text-ink"><span className="grid h-7 w-7 place-items-center rounded-lg bg-brand-600 text-white"><Check className="h-4 w-4" /></span>{f.title}</p>
                <p className="mt-2 text-[14px] leading-relaxed text-ink-muted">{f.text}</p>
              </div>
            ))}
          </div>
        </Reveal>
      </section>

      {page.slug === "attendance" && (
        <section className="mx-auto max-w-[1200px] px-5 pb-16 sm:px-8">
          <Reveal className="grid gap-8 rounded-[28px] bg-ground p-6 sm:p-10 lg:grid-cols-2 lg:items-center [&>*]:min-w-0">
            <div>
              <h2 className={H2}>Teacher check-in</h2>
              <p className="mt-3 max-w-[440px] text-[15.5px] leading-relaxed text-ink-muted">Teachers check in from their phone. Atrium compares the location with your school&apos;s location and radius, takes a selfie if your school requires one, and flags anything unusual for the principal to review.</p>
            </div>
            <CheckInCard />
          </Reveal>
        </section>
      )}

      <section className="bg-ground py-16 sm:py-20">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
          <Reveal>
            <h2 className={H2}>What changes for your school</h2>
            <div className="mt-8 grid gap-3 md:grid-cols-3">
              {page.outcomes.map((o, k) => (
                <div key={o} className="rounded-[22px] bg-surface p-6 shadow-card">
                  <span className="figures grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-[14px] font-semibold text-white">{k + 1}</span>
                  <p className="mt-4 text-[16px] font-medium leading-snug text-ink">{o}</p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 py-16 sm:px-8 sm:py-20">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <h2 className={H2}>Questions</h2>
          <p className="text-[15px] text-ink-muted">More in the <Link href="/faq" className="font-medium text-brand-700 hover:text-brand-800">FAQ</Link>.</p>
        </div>
        <div className="mt-8"><FaqList items={page.faqs} /></div>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <p className="text-[13px] font-medium uppercase tracking-[0.08em] text-ink-muted">Other modules</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {others.map((o) => (
            <SpotLink key={o.slug} href={`/features/${o.slug}`} className="inline-flex items-center gap-2 rounded-xl bg-surface py-1.5 pl-1.5 pr-3 text-[13.5px] font-medium text-ink-soft shadow-card hover:text-ink"><IconTile name={o.icon} size="sm" />{o.name}</SpotLink>
          ))}
        </div>
      </section>
      <CtaBand />
    </MarketingShell>
  );
}
