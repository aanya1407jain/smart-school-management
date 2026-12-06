"use client";
/**
 * Academics → year setup panel: the year, a progress ring over the setup steps
 * (each step is a chip that opens its tab) and one "Continue setup" action,
 * then four KPI cards (classes, sections, class-teacher coverage, students
 * placed). Once every step is done the panel says so and the chips stay as
 * shortcuts.
 */
import { ArrowRight, Check, Layers, School, UserCheck, Users } from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type CockpitStep = { tab: string; key: string; title: string; metric: string | null; detail: string; done: boolean };

function ProgressRing({ pct, label }: { pct: number; label: string }) {
  const r = 30, c = 2 * Math.PI * r;
  return (
    <div className="relative grid h-[84px] w-[84px] shrink-0 place-items-center">
      <svg viewBox="0 0 76 76" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="38" cy="38" r={r} fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth="7" />
        <circle cx="38" cy="38" r={r} fill="none" stroke="rgb(var(--c-marigold))" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} className="transition-[stroke-dashoffset] duration-700 ease-out" />
      </svg>
      <span className="figures text-[18px] font-semibold text-white">{label}</span>
    </div>
  );
}

export function SetupCockpit({
  steps, onStep, classes, sections, yearName, coverage, enrollment,
}: {
  steps: CockpitStep[];
  onStep: (tab: string) => void;
  classes: number;
  sections: number;
  yearName: string | null;
  /** Sections with a class teacher, out of all sections. */
  coverage: { assigned: number; total: number };
  /** Enrolled vs active students; null when Student Management is off. */
  enrollment: { enrolled: number; active: number } | null;
}) {
  const doneCount = steps.filter((s) => s.done).length;
  const pct = steps.length ? Math.round((doneCount / steps.length) * 100) : 0;
  const next = steps.find((s) => !s.done);
  const perClass = classes ? (sections / classes).toFixed(1).replace(/\.0$/, "") : null;
  return (
    <div className="space-y-4">
      <section aria-label="Year setup" className="relative overflow-hidden rounded-[24px] bg-brand-700 p-5 text-white shadow-[0_24px_48px_-28px_rgb(11_52_44/0.7)] sm:p-6">
        <span aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-[0.08]" />
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-20 h-60 w-60 rounded-full bg-marigold/20 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-brand-400/25 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <ProgressRing pct={pct} label={`${doneCount}/${steps.length}`} />
          <div className="min-w-0 flex-1">
            <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-marigold">Year setup</p>
            <h2 className="mt-1 text-[22px] font-semibold tracking-[-0.03em] sm:text-[26px]">{yearName ?? "No current academic year"}</h2>
            <p className="mt-1 text-[13.5px] text-white/70">
              {next ? <>Next: <b className="font-semibold text-white">{next.title}</b> · {next.detail}</> : "Every step is done for this year. Use the steps below as shortcuts."}
            </p>
          </div>
          {next && (
            <button type="button" onClick={() => onStep(next.tab)} className="group inline-flex h-10 shrink-0 items-center gap-2 self-start rounded-xl bg-white px-4 text-[14px] font-medium text-ink transition-colors hover:bg-surface-2 sm:self-center">
              Continue setup <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </button>
          )}
        </div>
        <ol className="relative mt-5 flex flex-wrap gap-2">
          {steps.map((s, k) => (
            <li key={s.key}>
              <button
                type="button"
                onClick={() => onStep(s.tab)}
                title={s.detail}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-3 text-[12.5px] font-medium ring-1 ring-inset transition-colors",
                  s.done ? "bg-white/15 text-white ring-white/10 hover:bg-white/25" : s === next ? "bg-marigold text-ink ring-marigold" : "bg-transparent text-white/70 ring-white/20 hover:bg-white/10",
                )}
              >
                <span className={cn("grid h-5 w-5 place-items-center rounded-full text-[11px] font-semibold", s.done ? "bg-white text-brand-700" : s === next ? "bg-ink text-marigold" : "bg-white/15")}>
                  {s.done ? <Check className="h-3 w-3" aria-hidden /> : k + 1}
                </span>
                {s.title}
                {s.metric && <span className={cn("figures", s === next ? "text-ink/70" : "text-white/60")}>{s.metric}</span>}
              </button>
            </li>
          ))}
        </ol>
      </section>

      <section aria-label={yearName ? `${yearName} at a glance` : "Year at a glance"} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi icon={School} tint="bg-brand-50 text-brand-700" label="Classes" value={classes} caption={yearName ? `In ${yearName}` : "No current year"} onClick={() => onStep("classes")} />
        <Kpi icon={Layers} tint="bg-[#E9F3FF] text-[#1F5FBF]" label="Sections" value={sections} caption={perClass ? `≈ ${perClass} per class` : "Add a class first"} onClick={() => onStep("classes")} />
        <Kpi
          icon={UserCheck}
          tint="bg-marigold-soft text-[#9A5B00]"
          label="Class teachers"
          value={<>{coverage.assigned}<span className="text-base font-medium text-ink-muted"> / {coverage.total}</span></>}
          caption={coverage.total === 0 ? "No sections yet" : coverage.assigned === coverage.total ? "Every section has one" : `${coverage.total - coverage.assigned} sections without one`}
          progress={coverage.total ? (coverage.assigned / coverage.total) * 100 : null}
          onClick={() => onStep(steps.some((s) => s.tab === "assignments") ? "assignments" : "classes")}
        />
        <Kpi
          icon={Users}
          tint="bg-[#F1ECFF] text-[#5B3FD6]"
          label="Students placed"
          value={enrollment ? <>{enrollment.enrolled}<span className="text-base font-medium text-ink-muted"> / {enrollment.active}</span></> : "—"}
          caption={!enrollment ? "Student Management is off" : enrollment.enrolled === enrollment.active ? "Every active student has a section" : `${enrollment.active - enrollment.enrolled} without a section`}
          progress={enrollment && enrollment.active ? (enrollment.enrolled / enrollment.active) * 100 : null}
          onClick={enrollment && steps.some((s) => s.tab === "enrollments") ? () => onStep("enrollments") : undefined}
        />
      </section>
    </div>
  );
}

/** One KPI card: icon, figure, an optional progress bar and a caption. */
function Kpi({ icon: Icon, tint, label, value, caption, progress = null, onClick }: { icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>; tint: string; label: string; value: ReactNode; caption: string; progress?: number | null; onClick?: () => void }) {
  const body = (
    <>
      <span className="flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-ink-muted">{label}</span>
        <span className={cn("grid h-8 w-8 place-items-center rounded-lg transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-110", tint)}><Icon className="h-4 w-4" aria-hidden /></span>
      </span>
      <span className="figures mt-2 block text-[28px] font-semibold leading-none tracking-tight text-ink">{value}</span>
      {progress !== null && (
        <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
          <span className={cn("block h-full rounded-full transition-[width] duration-700", progress >= 100 ? "bg-brand-600" : "bg-marigold")} style={{ width: `${Math.min(100, progress)}%` }} />
        </span>
      )}
      <span className="mt-2 block truncate text-[12px] text-ink-muted">{caption}</span>
    </>
  );
  const cls = "group block min-w-0 rounded-[20px] bg-surface p-4 text-left ring-1 ring-inset ring-line/70 shadow-[0_1px_2px_rgb(17_19_24/0.04),0_12px_28px_-18px_rgb(11_52_44/0.28)] transition-[transform,box-shadow] duration-200 sm:p-5";
  return onClick ? (
    <button type="button" onClick={onClick} className={cn(cls, "hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40")}>{body}</button>
  ) : <div className={cls}>{body}</div>;
}
