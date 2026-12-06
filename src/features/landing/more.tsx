"use client";
/**
 * Home-page sections added for prospective schools (MARKETING_SITE.md §4):
 * daily problems, everything included, teacher check-in, getting started,
 * pricing teaser and FAQ. Same tokens and components as sections.tsx.
 */
import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, MapPin, Plus, RotateCw } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { AppIcon, IconTile, type AppIconName } from "@/components/icons/app-icon";
import { cn } from "@/lib/utils/cn";
import { useTrialFacts } from "@/features/marketing/site-api";
import { FAQS, FEATURE_PAGES, PLANS, PROBLEMS, WITH_EVERY_MODULE } from "@/features/marketing/content";
import { SpotLink } from "@/features/marketing/back-nav";
import { TiltCard, usePointerTilt } from "@/features/marketing/motion3d";
import { ModulePreview } from "@/features/marketing/previews";
import { Caret, Reveal, useInView, useTyping } from "./bits";

const H2 = "text-[36px] font-semibold leading-[1.05] tracking-[-0.045em] text-ink sm:text-[46px]";

/* ------------------------------------------------------------------ The daily problems (3D flip: today → with Atrium) */
function ProblemCard({ p }: { p: (typeof PROBLEMS)[number] }) {
  const [flip, setFlip] = useState(false);
  const face = "absolute inset-0 flex flex-col rounded-[24px] p-6 [backface-visibility:hidden]";
  return (
    <div
      className="h-[236px] [perspective:1200px]"
      onPointerEnter={(e) => { if (e.pointerType === "mouse") setFlip(true); }}
      onPointerLeave={(e) => { if (e.pointerType === "mouse") setFlip(false); }}
    >
      <div className={cn("relative h-full transition-transform duration-700 [transform-style:preserve-3d] [transition-timing-function:cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none", flip && "[transform:rotateY(180deg)]")}>
        {/* Front: the register page */}
        <div aria-hidden={flip} className={cn(face, "overflow-hidden bg-surface shadow-card")}>
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_31px,rgb(var(--line))_31px,rgb(var(--line))_32px)] opacity-70" />
          <span aria-hidden className="pointer-events-none absolute inset-y-0 left-[46px] w-px bg-plum/25" />
          <span className="relative inline-flex w-fit items-center gap-1.5 rounded-full bg-blush px-2.5 py-1 text-[11.5px] font-semibold text-plum">Today</span>
          <p className="relative mt-4 flex-1 pl-1 text-[18px] font-semibold leading-snug tracking-[-0.02em] text-ink">{p.problem}</p>
          <button type="button" tabIndex={flip ? -1 : 0} onClick={() => setFlip(true)} className="relative inline-flex w-fit items-center gap-1.5 rounded-lg bg-surface px-2 py-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
            <RotateCw className="h-3.5 w-3.5" /> See the fix
          </button>
        </div>
        {/* Back: with Atrium */}
        <div aria-hidden={!flip} className={cn(face, "overflow-hidden bg-brand-700 text-white [transform:rotateY(180deg)]")}>
          <span aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-[0.08]" />
          <div className="relative flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11.5px] font-semibold text-marigold"><AppIcon name="spark" weight="fill" className="h-3 w-3" /> With Atrium</span>
            <span className="ml-auto rounded-xl bg-white p-1"><IconTile name={p.icon} size="sm" live={flip} /></span>
          </div>
          <p className="relative mt-4 flex-1 text-[18px] font-semibold leading-snug tracking-[-0.02em]">{p.answer}</p>
          <div className="relative flex items-center justify-between">
            <SpotLink href={`/features/${p.slug}`} tabIndex={flip ? 0 : -1} className="group inline-flex items-center gap-1 text-[13.5px] font-medium text-white">See how <ArrowRight className="icon-nudge h-3.5 w-3.5" /></SpotLink>
            <button type="button" tabIndex={flip ? 0 : -1} onClick={() => setFlip(false)} aria-label="Show the problem again" className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white/80 hover:bg-white/20"><RotateCw className="h-3.5 w-3.5 -scale-x-100" /></button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Problems() {
  return (
    <section id="problems" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-24 sm:px-8 sm:py-32">
      <Reveal className="text-center">
        <h2 className={cn(H2, "mx-auto max-w-[640px]")}>The school day, without the paperwork.</h2>
        <p className="mx-auto mt-4 max-w-[520px] text-[16px] leading-relaxed text-ink-muted">Six jobs every school office knows. Turn a card to see what changes.</p>
      </Reveal>
      <Reveal className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PROBLEMS.map((p) => <ProblemCard key={p.problem} p={p} />)}
      </Reveal>
    </section>
  );
}

/* ------------------------------------------------------------------ The five modules (one section; hands-on demos live on each feature page) */
export function Included() {
  return (
    <section id="modules" aria-labelledby="modules-title" className="relative scroll-mt-20 overflow-hidden bg-ground py-24 sm:py-32">
      <div aria-hidden className="aurora pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2" />
      <div className="relative mx-auto max-w-[1200px] px-5 sm:px-8">
        <Reveal className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 id="modules-title" className={cn(H2, "max-w-[620px]")}>Five modules. One connected school.</h2>
            <p className="mt-4 max-w-[560px] text-[16px] leading-relaxed text-ink-muted">Mark a student absent and their own account, the reports and the principal&apos;s dashboard all update. Choose the modules your school needs; they share the same records.</p>
          </div>
          <SpotLink href="/features" className="group inline-flex shrink-0 items-center gap-1 text-[14px] font-medium text-brand-700 hover:text-brand-800">See all features <ArrowRight className="icon-nudge h-4 w-4" /></SpotLink>
        </Reveal>
        <Reveal className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
          {FEATURE_PAGES.map((m) => (
            <TiltCard key={m.slug} className="h-full rounded-[24px]">
              <SpotLink href={`/features/${m.slug}`} className="group flex h-full flex-col rounded-[24px] bg-surface p-4 shadow-card transition-shadow duration-300 [transform-style:preserve-3d] hover:shadow-lift sm:p-5">
                <div className="rounded-[18px] bg-ground p-3.5 [transform:translateZ(28px)]"><ModulePreview slug={m.slug} /></div>
                <div className="mt-4 flex items-center gap-3 px-1 [transform:translateZ(18px)]">
                  <IconTile name={m.icon} size="md" />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-ink">{m.name}</h3>
                    <p className="text-[12.5px] text-ink-muted">{m.included.length} features</p>
                  </div>
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-bg text-ink-muted transition-colors group-hover:bg-brand-600 group-hover:text-white"><ArrowRight className="h-4 w-4" /></span>
                </div>
                <ul className="mt-3 flex flex-1 flex-wrap content-start gap-1.5 px-1">
                  {m.included.map((f) => (
                    <li key={f.title} className="inline-flex items-center gap-1.5 rounded-lg bg-bg px-2.5 py-1.5 text-[12px] font-medium text-ink-soft"><Check className="h-3.5 w-3.5 text-brand-600" />{f.title}</li>
                  ))}
                </ul>
              </SpotLink>
            </TiltCard>
          ))}
          <div className="relative flex flex-col overflow-hidden rounded-[24px] bg-brand-700 p-5 text-white sm:p-6">
            <span aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-[0.08]" />
            <div className="relative flex items-center gap-3">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/10 text-marigold"><AppIcon name="spark" weight="fill" className="h-5 w-5" /></span>
              <h3 className="text-[16px] font-semibold tracking-[-0.02em]">With every module</h3>
            </div>
            <ul className="relative mt-5 flex-1 space-y-2.5">
              {WITH_EVERY_MODULE.map((t) => <li key={t} className="flex gap-2 text-[13.5px] leading-relaxed text-white/80"><Check className="mt-[3px] h-3.5 w-3.5 shrink-0 text-marigold" />{t}</li>)}
            </ul>
            <Link href="/get-started?kind=trial" className="group relative mt-6 inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-white px-4 text-[14px] font-medium text-ink transition-colors hover:bg-surface-2">Request a free trial <ArrowRight className="icon-nudge h-4 w-4" /></Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Teacher check-in highlight (3D phone) */
export function CheckInCard({ className }: { className?: string }) {
  return (
    <div className={cn("rounded-[26px] bg-brand-700 p-2.5", className)}>
      <div className="rounded-[18px] bg-white p-5">
        <div className="flex items-center gap-2.5">
          <IconTile name="attendance" size="sm" live />
          <p className="text-[14px] font-semibold text-ink">Teacher check-ins · today</p>
          <span className="ml-auto text-[11.5px] text-ink-muted">Illustrative</span>
        </div>
        <ul className="mt-4 space-y-2">
          {[
            ["Rahul Verma", "08:41", "Inside campus · 38 m", "ok"],
            ["Neha Iyer", "08:47", "Inside campus · 72 m", "ok"],
            ["Arjun Menon", "09:06", "Outside radius · 640 m", "flag"],
          ].map(([n, t, where, s]) => (
            <li key={n} className="flex items-center gap-3 rounded-xl bg-bg px-3 py-2.5">
              <Avatar name={n} size="sm" />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-[13px] font-medium text-ink">{n}</p>
                <p className="flex items-center gap-1 text-[11.5px] text-ink-muted"><MapPin className="h-3 w-3" />{where}</p>
              </div>
              <span className="figures text-[12px] text-ink-muted">{t}</span>
              <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-semibold", s === "ok" ? "bg-pd-ok-soft text-pd-ok" : "bg-pd-warning-soft text-pd-warning")}>{s === "ok" ? "Present" : "Review"}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-dashed border-line-strong px-3 py-2.5 text-[12.5px] text-ink-soft">
          <span className="h-2 w-2 rounded-full bg-marigold" /> 1 check-in flagged for the principal to review
        </div>
      </div>
    </div>
  );
}

/** The teacher's phone running one check-in: location → selfie → checked in. */
function CheckInPhone() {
  const reduce = useReducedMotion();
  const { ref, seen } = useInView<HTMLDivElement>();
  const [stage, setStage] = useState(3);
  useEffect(() => {
    if (reduce || !seen) return;
    setStage(0);
    const id = setInterval(() => setStage((s) => (s + 1) % 5), 1500);
    return () => clearInterval(id);
  }, [reduce, seen]);
  const s = Math.min(stage, 3);
  return (
    <div ref={ref} className="w-[272px] shrink-0 rounded-[40px] bg-[#1B2522] p-2 shadow-[0_50px_90px_-30px_rgb(17_19_24/0.5)]">
      <div className="relative h-[540px] overflow-hidden rounded-[32px] bg-surface-2">
        <div className="mx-auto mt-2 h-5 w-20 rounded-full bg-[#1B2522]" />
        <div className="px-4 pt-4">
          <div className="flex items-center gap-2.5"><Avatar name="Rahul Verma" size="sm" /><div className="leading-tight"><p className="text-[13px] font-semibold text-ink">Good morning, Rahul</p><p className="text-[11px] text-ink-muted">Check in for today</p></div></div>

          <div className="relative mt-4 h-[168px] overflow-hidden rounded-2xl bg-[#E9F3FF]">
            <span aria-hidden className="absolute inset-0 bg-[linear-gradient(rgb(31_95_191/0.08)_1px,transparent_1px),linear-gradient(90deg,rgb(31_95_191/0.08)_1px,transparent_1px)] bg-[size:22px_22px]" />
            <span aria-hidden className="absolute left-[12%] top-[58%] h-2 w-[80%] -rotate-6 rounded-full bg-white/80" />
            <div className="absolute left-1/2 top-1/2 h-[116px] w-[116px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-brand-500/60 bg-brand-500/10" />
            <span aria-hidden className="absolute left-1/2 top-1/2 h-[116px] w-[116px] -translate-x-1/2 -translate-y-1/2 animate-[ping-soft_2.4s_ease-out_infinite] rounded-full bg-brand-500/15 motion-reduce:hidden" />
            <span className="absolute left-1/2 top-1/2 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg bg-brand-600 text-white shadow-card"><AppIcon name="academics" className="h-4 w-4" /></span>
            <motion.span
              className="absolute left-[58%] top-[30%] text-plum"
              initial={false}
              animate={s >= 1 ? { y: 0, opacity: 1 } : { y: -70, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 16 }}
            >
              <MapPin className="h-7 w-7 fill-plum text-white drop-shadow" />
            </motion.span>
            <span className={cn("absolute bottom-2 left-2 rounded-lg bg-white px-2 py-1 text-[11px] font-medium shadow-card transition-opacity duration-300", s >= 1 ? "opacity-100" : "opacity-0")}>
              <span className="text-pd-ok">Inside campus</span> <span className="text-ink-muted">· 38 m</span>
            </span>
          </div>

          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-surface p-3 shadow-card">
            <div className="relative h-14 w-14 overflow-hidden rounded-xl bg-bg">
              <div className={cn("absolute inset-0 grid place-items-center transition-opacity duration-300", s >= 2 ? "opacity-100" : "opacity-30")}><Avatar name="Rahul Verma" size="md" /></div>
              {s === 2 && !reduce && <motion.span aria-hidden className="absolute inset-x-0 h-0.5 bg-brand-500" initial={{ top: 0 }} animate={{ top: "100%" }} transition={{ duration: 1.1, repeat: Infinity, ease: "linear" }} />}
              {["left-1 top-1 border-l-2 border-t-2", "right-1 top-1 border-r-2 border-t-2", "bottom-1 left-1 border-b-2 border-l-2", "bottom-1 right-1 border-b-2 border-r-2"].map((c) => <span key={c} aria-hidden className={cn("absolute h-2.5 w-2.5 border-brand-600", c)} />)}
            </div>
            <div className="leading-tight">
              <p className="text-[12.5px] font-semibold text-ink">{s >= 2 ? "Selfie added" : "Selfie"}</p>
              <p className="text-[11px] text-ink-muted">{s >= 2 ? "Kept 30 days, then deleted" : "Required by your school"}</p>
            </div>
          </div>

          <div className={cn("mt-3 flex h-11 items-center justify-center gap-2 rounded-xl text-[13.5px] font-semibold transition-colors duration-500", s >= 3 ? "bg-pd-ok-soft text-pd-ok" : "bg-brand-600 text-white")}>
            {s >= 3 ? <><Check className="h-4 w-4 animate-[pop_.4s_ease-out]" />Checked in · 08:41</> : "Check in"}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CheckInHighlight() {
  const tilt = usePointerTilt(9);
  return (
    <section id="check-in" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-24 sm:px-8 sm:py-32">
      <Reveal className="grid gap-12 lg:grid-cols-[1fr_1fr] lg:items-center lg:gap-16 [&>*]:min-w-0">
        <div>
          <h2 className={H2}>Know who&apos;s on campus.<br /><span className="text-ink-muted">Teacher check-in.</span></h2>
          <p className="mt-4 max-w-[460px] text-[16px] leading-relaxed text-ink-muted">Teachers check in from their own phone. Atrium compares their location with your school&apos;s, and asks for a selfie if you want one. Anything unusual is flagged for the principal.</p>
          <ul className="mt-8 grid gap-3 sm:grid-cols-2">
            {[
              ["Location and radius", "You set the school's location and how far counts as on campus."],
              ["Selfie, if you want it", "Turn it on or off, and choose how long selfies are kept."],
              ["Reviewed by the principal", "Outside the radius or a weak location? It's flagged, not hidden."],
              ["No extra hardware", "No biometric machine. It uses the teacher's phone."],
            ].map(([t, d]) => (
              <li key={t} className="rounded-2xl bg-surface p-4 shadow-card"><p className="flex items-center gap-2 text-[14px] font-medium text-ink"><span className="grid h-5 w-5 place-items-center rounded-md bg-brand-600 text-white"><Check className="h-3 w-3" /></span>{t}</p><p className="mt-1.5 text-[13px] leading-relaxed text-ink-muted">{d}</p></li>
            ))}
          </ul>
          <SpotLink href="/features/attendance" className="group mt-8 inline-flex items-center gap-1 text-[14px] font-medium text-brand-700 hover:text-brand-800">Attendance & Operations <ArrowRight className="icon-nudge h-4 w-4" /></SpotLink>
        </div>
        <div className="relative flex justify-center py-6 [perspective:1400px]" {...tilt.handlers}>
          <div aria-hidden className="absolute inset-x-6 bottom-0 top-10 rounded-[40px] bg-ground" />
          <motion.div className="relative [transform-style:preserve-3d]" style={tilt.style}>
            <CheckInPhone />
            <div className="absolute -left-4 top-24 hidden rounded-2xl bg-surface px-3 py-2.5 shadow-lift [transform:translateZ(70px)] sm:-left-24 sm:block">
              <p className="flex items-center gap-1.5 text-[12px] font-semibold text-ink"><MapPin className="h-3.5 w-3.5 text-brand-600" />Radius 150 m</p>
              <p className="text-[11px] text-ink-muted">set by the school</p>
            </div>
            <div className="absolute -right-4 bottom-20 hidden w-[200px] rounded-2xl bg-surface p-3 shadow-lift [transform:translateZ(90px)] sm:-right-28 sm:block">
              <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-ink-muted">Principal · review</p>
              <div className="mt-2 flex items-center gap-2"><Avatar name="Arjun Menon" size="xs" /><span className="flex-1 text-[12px] font-medium text-ink">Arjun Menon</span><span className="rounded-md bg-pd-warning-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-pd-warning">640 m</span></div>
              <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11.5px] font-medium"><span className="rounded-lg bg-pd-ok-soft py-1 text-center text-pd-ok">Approve</span><span className="rounded-lg bg-bg py-1 text-center text-ink-soft">Reject</span></div>
            </div>
          </motion.div>
        </div>
      </Reveal>
    </section>
  );
}

/* ------------------------------------------------------------------ How you get started */
export const START_STEPS = [
  ["We set up your school", "Your school gets its own space and a short school code, with the modules you need."],
  ["Import students and staff", "Bring them in from an Excel or CSV spreadsheet. No typing it all again."],
  ["Everyone signs in", "Teachers and students sign in with the school code and their Login ID. It installs on any phone like an app."],
] as const;

const SCHOOL_CODE = ["ASTER"];

function StepVisual({ k, on }: { k: number; on: boolean }) {
  const { text } = useTyping(SCHOOL_CODE, { holdMs: 60_000, typeMs: 140 });
  if (k === 0) {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-bg px-3 py-2.5">
        <span className="text-[11.5px] text-ink-muted">School code</span>
        <span className="ml-auto font-mono text-[14px] font-semibold tracking-[0.12em] text-ink">{on ? text : ""}<Caret /></span>
      </div>
    );
  }
  if (k === 1) {
    return (
      <div className="space-y-1 font-mono text-[11.5px]">
        <div className="flex items-center gap-2 text-ink-muted"><span className="rounded bg-[#E8F7EE] px-1.5 text-[10.5px] font-semibold text-[#157F3C]">XLSX</span>students.xlsx</div>
        {[["Aarav Sharma", "10-A"], ["Diya Patel", "9-B"], ["Kabir Mehta", "8-C"]].map(([n, c], i) => (
          <div key={n} className={cn("flex justify-between rounded-lg bg-bg px-2.5 py-1.5 text-ink-soft", on ? "animate-[rise-in_.5s_ease-out_both]" : "opacity-0")} style={{ animationDelay: `${300 + i * 220}ms` }}><span>{n}</span><span>{c}</span></div>
        ))}
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 rounded-xl bg-bg px-3 py-2.5">
      <span className={cn("grid h-10 w-10 place-items-center rounded-[12px] bg-brand-600 text-marigold shadow-button", on && "animate-[pop_.5s_ease-out_.6s_both]")}><AppIcon name="spark" weight="fill" className="h-5 w-5" /></span>
      <div className="leading-tight"><p className="text-[12.5px] font-semibold text-ink">Atrium</p><p className="text-[11px] text-ink-muted">Added to home screen</p></div>
    </div>
  );
}

export function GetStartedSteps() {
  const { ref, seen } = useInView<HTMLDivElement>();
  return (
    <section id="get-started" className="scroll-mt-20 bg-ground py-24 sm:py-32">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <Reveal className="text-center">
          <h2 className={cn(H2, "mx-auto max-w-[640px]")}>How you get started.</h2>
          <p className="mx-auto mt-4 max-w-[480px] text-[16px] leading-relaxed text-ink-muted">Three steps from first call to the first register.</p>
        </Reveal>
        <div ref={ref} className="relative mt-14">
          <div aria-hidden className="absolute left-[16.6%] right-[16.6%] top-[18px] hidden h-[3px] overflow-hidden rounded-full bg-line md:block">
            <span className={cn("block h-full origin-left rounded-full bg-brand-600", seen ? "animate-[grow-x_1.6s_cubic-bezier(.2,.8,.2,1)_both]" : "scale-x-0")} />
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {START_STEPS.map(([t, d], k) => (
              <div key={t} className={cn("flex flex-col items-center text-center transition-[opacity,transform] duration-700 motion-reduce:transition-none", seen ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0")} style={{ transitionDelay: `${k * 250}ms` }}>
                <span className="figures relative z-[1] grid h-10 w-10 place-items-center rounded-full bg-brand-600 text-[15px] font-semibold text-white ring-[6px] ring-ground">{k + 1}</span>
                <div className="mt-5 flex w-full flex-1 flex-col rounded-[24px] bg-surface p-5 text-left shadow-card sm:p-6">
                  <p className="text-[17px] font-semibold tracking-[-0.02em] text-ink">{t}</p>
                  <p className="mt-2 flex-1 text-[14px] leading-relaxed text-ink-muted">{d}</p>
                  <div className="mt-4"><StepVisual k={k} on={seen} /></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ Pricing (plans; quoted per school, no prices shown) */
const QUOTE = "/get-started?kind=demo";

function PlanCard({ plan, prev, compact }: { plan: (typeof PLANS)[number]; prev?: string; compact: boolean }) {
  const mods = FEATURE_PAGES.filter((m) => plan.modules.includes(m.slug));
  const dark = plan.popular;
  return (
    <TiltCard className="h-full rounded-[26px]" max={5}>
      <div className={cn("relative flex h-full flex-col overflow-hidden rounded-[26px] p-6 [transform-style:preserve-3d] sm:p-7", dark ? "bg-brand-700 text-white shadow-lift" : "depth bg-surface")}>
        {dark && <span aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-[0.08]" />}
        <div className="relative flex items-center justify-between [transform:translateZ(24px)]">
          <p className={cn("text-[17px] font-semibold tracking-[-0.02em]", dark ? "text-white" : "text-ink")}>{plan.name}</p>
          {plan.popular && <span className="rounded-full bg-marigold px-2.5 py-1 text-[11.5px] font-semibold text-ink">Recommended</span>}
        </div>
        <p className={cn("relative mt-2 min-h-[44px] text-[14px] leading-relaxed", dark ? "text-white/70" : "text-ink-muted")}>{plan.tagline}</p>
        <div className="relative mt-5 flex items-baseline gap-2 [transform:translateZ(30px)]">
          <span className={cn("text-[30px] font-semibold tracking-[-0.04em]", dark ? "text-white" : "text-ink")}>Custom quote</span>
        </div>
        <p className={cn("relative text-[12.5px]", dark ? "text-white/60" : "text-ink-muted")}>Yearly licence · {mods.length} modules</p>
        <div className="relative mt-5 flex flex-wrap gap-1.5">
          {mods.map((m) => (
            <span key={m.slug} className={cn("inline-flex items-center gap-1.5 rounded-lg py-1 pl-1 pr-2 text-[12px] font-medium", dark ? "bg-white/10 text-white" : "bg-bg text-ink-soft")}>
              <span className="rounded-md bg-white p-0.5"><IconTile name={m.icon} size="sm" /></span>{m.name.split(" &")[0]}
            </span>
          ))}
        </div>
        {!compact && (
          <>
            <p className={cn("relative mt-6 text-[12px] font-semibold uppercase tracking-[0.08em]", dark ? "text-marigold" : "text-brand-700")}>{prev ? `Everything in ${prev}, plus` : "Includes"}</p>
            <ul className="relative mt-3 flex-1 space-y-2.5">
              {plan.adds.map((t) => <li key={t} className={cn("flex gap-2.5 text-[14px] leading-relaxed", dark ? "text-white/85" : "text-ink-soft")}><Check className={cn("mt-[3px] h-4 w-4 shrink-0", dark ? "text-marigold" : "text-brand-600")} />{t}</li>)}
            </ul>
          </>
        )}
        <Link href={QUOTE} className={cn("group relative mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-[14.5px] font-medium transition-colors [transform:translateZ(20px)]", dark ? "bg-white text-ink hover:bg-surface-2" : "bg-brand-600 text-white shadow-button hover:bg-brand-700")}>
          Get a quote <ArrowRight className="icon-nudge h-4 w-4" />
        </Link>
      </div>
    </TiltCard>
  );
}

export function PricingTiers({ compact = false }: { compact?: boolean }) {
  return (
    <div className="grid gap-4 md:grid-cols-3 [&>*]:min-w-0">
      {PLANS.map((p, k) => <PlanCard key={p.name} plan={p} prev={k > 0 ? PLANS[k - 1].name : undefined} compact={compact} />)}
    </div>
  );
}

/** Free-trial strip shown above the plans. */
export function TrialStrip() {
  const trial = useTrialFacts();
  const days = trial?.trialDays ?? 120;
  return (
    <div className="depth flex flex-col items-start gap-4 rounded-[22px] bg-surface p-5 sm:flex-row sm:items-center sm:p-6">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-marigold-soft text-[#9A5B00]"><AppIcon name="spark" weight="fill" className="h-6 w-6" /></span>
      <div className="flex-1">
        <p className="text-[16px] font-semibold text-ink">Every plan starts with a {days}-day free trial</p>
        <p className="mt-0.5 text-[14px] text-ink-muted">Your own school, the modules you ask for, and no payment details. Everything carries over when you choose a plan.</p>
      </div>
      <Link href="/get-started?kind=trial" className="group inline-flex h-11 shrink-0 items-center gap-2 rounded-xl bg-brand-600 px-5 text-[14.5px] font-medium text-white shadow-button transition-colors hover:bg-brand-700">Request a free trial <ArrowRight className="icon-nudge h-4 w-4" /></Link>
    </div>
  );
}

/** Which modules each plan includes, plus what comes with every plan. */
export function PlanComparison() {
  return (
    <div className="depth overflow-hidden rounded-[24px] bg-surface">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-[14px]">
          <thead>
            <tr className="border-b border-line">
              <th className="px-5 py-4 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-muted">Module</th>
              {PLANS.map((p) => <th key={p.name} className={cn("px-4 py-4 text-center text-[14px] font-semibold", p.popular ? "bg-brand-50 text-brand-800" : "text-ink")}>{p.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {FEATURE_PAGES.map((m) => (
              <tr key={m.slug} className="border-b border-line/70">
                <td className="px-5 py-3.5">
                  <SpotLink href={`/features/${m.slug}`} className="group inline-flex items-center gap-2.5 font-medium text-ink hover:text-brand-700"><IconTile name={m.icon} size="sm" />{m.name}</SpotLink>
                </td>
                {PLANS.map((p) => (
                  <td key={p.name} className={cn("px-4 py-3.5 text-center", p.popular && "bg-brand-50/60")}>
                    {p.modules.includes(m.slug)
                      ? <span className="inline-grid h-6 w-6 place-items-center rounded-full bg-brand-600 text-white"><Check className="h-3.5 w-3.5" /><span className="sr-only">Included</span></span>
                      : <span className="text-ink-muted/60" aria-label="Not included">—</span>}
                  </td>
                ))}
              </tr>
            ))}
            <tr><td colSpan={PLANS.length + 1} className="bg-ground px-5 py-3 text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-muted">In every plan</td></tr>
            {WITH_EVERY_MODULE.map((t) => (
              <tr key={t} className="border-b border-line/70 last:border-0">
                <td className="px-5 py-3 text-ink-soft">{t}</td>
                {PLANS.map((p) => <td key={p.name} className={cn("px-4 py-3 text-center", p.popular && "bg-brand-50/60")}><Check className="mx-auto h-4 w-4 text-brand-600" /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Groups of schools: trusts and chains. */
export function GroupsBand() {
  const points: [AppIconName, string, string][] = [
    ["academics", "A separate space for each school", "Every school has its own school code, accounts and data. One school never sees another's."],
    ["settings", "Modules school by school", "A senior school can run Fees and Exams while a primary branch starts with registers and notices."],
    ["reports", "One quote for the group", "We plan the rollout and the licence for all your schools together, in one conversation."],
  ];
  return (
    <section className="mx-auto max-w-[1200px] px-5 sm:px-8">
      <div className="relative overflow-hidden rounded-[32px] bg-brand-700 px-6 py-12 text-white sm:px-12 sm:py-14">
        <span aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-[0.08]" />
        <span aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-marigold/20 blur-3xl" />
        <div className="relative grid gap-10 lg:grid-cols-[1fr_1.4fr] lg:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold text-marigold">For trusts and school chains</span>
            <h2 className="mt-4 text-[32px] font-semibold leading-[1.05] tracking-[-0.045em] sm:text-[40px]">Running more than one school?</h2>
            <p className="mt-4 max-w-[420px] text-[15.5px] leading-relaxed text-white/75">Bring every branch onto Atrium, each kept separate and set up with the modules it needs.</p>
            <Link href={QUOTE} className="group mt-7 inline-flex h-11 items-center gap-2 rounded-xl bg-white px-5 text-[14.5px] font-medium text-ink transition-colors hover:bg-surface-2">Plan it with our team <ArrowRight className="icon-nudge h-4 w-4" /></Link>
          </div>
          <ul className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {points.map(([icon, t, d]) => (
              <li key={t} className="rounded-[20px] bg-white/[0.07] p-5 ring-1 ring-inset ring-white/10 backdrop-blur-sm">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-white"><IconTile name={icon} size="sm" /></span>
                <p className="mt-4 text-[15px] font-semibold">{t}</p>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-white/70">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function PricingTeaser() {
  return (
    <section id="pricing" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-24 sm:px-8 sm:py-32">
      <Reveal className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className={cn(H2, "max-w-[620px]")}>Three plans. Start with a free trial.</h2>
          <p className="mt-4 max-w-[520px] text-[16px] leading-relaxed text-ink-muted">Pick the modules your school needs. The yearly licence is quoted for your school&apos;s size.</p>
        </div>
        <SpotLink href="/pricing" className="group inline-flex shrink-0 items-center gap-1 text-[14px] font-medium text-brand-700 hover:text-brand-800">Compare plans <ArrowRight className="icon-nudge h-4 w-4" /></SpotLink>
      </Reveal>
      <Reveal className="mt-12"><PricingTiers compact /></Reveal>
    </section>
  );
}

/* ------------------------------------------------------------------ FAQ */
export function FaqList({ items = FAQS }: { items?: { q: string; a: string }[] }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <ul className="border-t border-line">
      {items.map((f, k) => {
        const on = open === k;
        return (
          <li key={f.q} className="border-b border-line">
            <button type="button" aria-expanded={on} aria-controls={`faq-${k}`} onClick={() => setOpen(on ? null : k)} className="group flex w-full items-center gap-6 py-6 text-left">
              <span className="figures hidden w-8 text-[13px] font-medium text-ink-muted sm:block">{String(k + 1).padStart(2, "0")}</span>
              <span className="flex-1 text-[17px] font-medium tracking-[-0.015em] text-ink transition-colors group-hover:text-brand-700 sm:text-[19px]">{f.q}</span>
              <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full transition-colors duration-200", on ? "bg-brand-600 text-white" : "bg-surface text-ink-muted shadow-card group-hover:text-ink")}>
                <Plus className={cn("h-4 w-4 transition-transform duration-200", on && "rotate-45")} />
              </span>
            </button>
            <div id={`faq-${k}`} hidden={!on} className="pb-6 sm:pl-14">
              <p className="max-w-[760px] text-[15.5px] leading-relaxed text-ink-muted">{f.a}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function FaqSection() {
  return (
    <section id="faq" className="scroll-mt-20 bg-ground py-24 sm:py-32">
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8">
        <Reveal className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <h2 className={cn(H2, "max-w-[560px]")}>Questions schools ask.</h2>
          <p className="max-w-[380px] text-[16px] leading-relaxed text-ink-muted">Something else? <Link href="/get-started?kind=demo" className="font-medium text-brand-700 hover:text-brand-800">Ask us directly</Link>.</p>
        </Reveal>
        <Reveal className="mt-10"><FaqList /></Reveal>
      </div>
    </section>
  );
}
