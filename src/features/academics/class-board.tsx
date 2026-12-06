"use client";
/**
 * Academics → Overview: the school's year at a glance. Quick actions for the
 * setup jobs, then one card per class (lowest level first) with its sections,
 * each section's class teacher and room, and the class summary contributed by
 * modules (Academics: curriculum progress). Real records only.
 */
import type { ComponentType, ReactNode } from "react";
import { ArrowRight, BookMarked, DoorOpen, Plus, School, UserCheck, Users } from "lucide-react";
import { Avatar, EmptyState } from "@/components/ui";
import { cn } from "@/lib/utils/cn";
import { useSession } from "@/features/auth/session-provider";
import { contributionsTo } from "@/lib/contributions";
import type { Klass, Section, Year } from "./workspace-kit";

/** Header tints per class, cycling, so neighbouring classes read apart. */
const TINTS = [
  "from-brand-700 to-brand-500",
  "from-[#1F5FBF] to-[#4C8DF0]",
  "from-[#5B3FD6] to-[#8B74F0]",
  "from-[#B4630B] to-[#F5A524]",
  "from-[#0F766E] to-[#2DB5A8]",
  "from-[#9D2E5F] to-[#D9608F]",
];

export function ClassBoard({ year, classes, sections, has, openTab }: { year: Year | null; classes: Klass[]; sections: Section[]; has: (tab: string) => boolean; openTab: (tab: string, extra?: string) => void }) {
  const { hasModule } = useSession();
  const summaries = contributionsTo("academicsSetup", hasModule).flatMap((c) => (c.ClassSummary ? [c.ClassSummary] : []));
  const sorted = [...classes].sort((a, b) => a.level - b.level);
  const actions: { icon: ComponentType<{ className?: string }>; title: string; text: string; onClick: () => void; show: boolean }[] = [
    { icon: Plus, title: "Add a class", text: "Grade, then its sections", onClick: () => openTab("classes", "&action=add-class"), show: !!year },
    { icon: BookMarked, title: "Subjects", text: "What each class studies", onClick: () => openTab("subjects"), show: has("subjects") },
    { icon: Users, title: "Enrollments", text: "Place students in sections", onClick: () => openTab("enrollments"), show: has("enrollments") },
    { icon: UserCheck, title: "Teacher assignments", text: "Who teaches what", onClick: () => openTab(has("assignments") ? "assignments" : "classes"), show: true },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {actions.filter((a) => a.show).map((a) => (
          <button key={a.title} type="button" onClick={a.onClick} className="group flex items-center gap-3 rounded-2xl bg-bg p-3.5 text-left ring-1 ring-inset ring-line/60 transition-[transform,box-shadow,background-color] duration-200 hover:-translate-y-0.5 hover:bg-surface hover:shadow-lift">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white shadow-button transition-transform duration-200 group-hover:-rotate-6"><a.icon className="h-[18px] w-[18px]" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold text-ink">{a.title}</span>
              <span className="block truncate text-[12px] text-ink-muted">{a.text}</span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-ink-faint transition-transform group-hover:translate-x-0.5 group-hover:text-brand-700" aria-hidden />
          </button>
        ))}
      </div>

      {!year ? null : sorted.length === 0 ? (
        <EmptyState icon={<School className="h-6 w-6" />} title="No classes yet" description={`Add the classes ${year.name} runs, then give each one its sections.`} />
      ) : (
        <div>
          <div className="mb-3 flex items-baseline justify-between">
            <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-ink">Classes in {year.name}</h3>
            <button type="button" onClick={() => openTab("classes")} className="text-[13px] font-medium text-brand-700 hover:text-brand-600">Manage classes →</button>
          </div>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {sorted.map((c, k) => {
              const secs = sections.filter((s) => s.classId === c._id).sort((a, b) => a.name.localeCompare(b.name));
              const withTeacher = secs.filter((s) => s.classTeacherId).length;
              return (
                <li key={c._id} className="group flex flex-col overflow-hidden rounded-[22px] bg-surface ring-1 ring-inset ring-line/70 shadow-[0_1px_2px_rgb(17_19_24/0.04),0_14px_30px_-22px_rgb(11_52_44/0.35)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-lift">
                  <div className={cn("relative overflow-hidden bg-gradient-to-br px-5 py-4 text-white", TINTS[k % TINTS.length])}>
                    <span aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-[0.12]" />
                    <span aria-hidden className="figures pointer-events-none absolute -right-2 -top-6 text-[88px] font-bold leading-none text-white/15 transition-transform duration-500 group-hover:scale-110">{c.level}</span>
                    <p className="relative text-[18px] font-semibold tracking-[-0.02em]">{c.name}</p>
                    <p className="relative mt-0.5 text-[12.5px] text-white/80">
                      {secs.length} section{secs.length === 1 ? "" : "s"} · {secs.length === 0 ? "no class teachers yet" : withTeacher === secs.length ? "all have a class teacher" : `${secs.length - withTeacher} without a class teacher`}
                    </p>
                  </div>
                  <div className="flex-1 space-y-2 p-4">
                    {secs.length === 0 ? (
                      <button type="button" onClick={() => openTab("classes")} className="w-full rounded-xl border border-dashed border-line px-3 py-4 text-[13px] text-ink-muted hover:border-brand-500/50 hover:text-brand-700">+ Add the first section</button>
                    ) : secs.map((s) => (
                      <Row key={s._id} name={s.displayName} teacher={s.classTeacherName} room={s.room} />
                    ))}
                  </div>
                  {summaries.length > 0 && <div className="border-t border-line/70 px-4 py-3">{summaries.map((S, i) => <S key={i} year={year} klass={c} />)}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function Row({ name, teacher, room }: { name: string; teacher: string | null; room: string | null | undefined }): ReactNode {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-bg px-3 py-2.5">
      <span className="grid h-9 min-w-9 place-items-center rounded-lg bg-surface px-1.5 text-[13px] font-semibold text-ink ring-1 ring-inset ring-line">{name}</span>
      <span className="flex min-w-0 flex-1 items-center gap-2">
        {teacher ? <Avatar name={teacher} size="xs" /> : <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-marigold-soft text-[11px] font-semibold text-[#9A5B00]">?</span>}
        <span className={cn("truncate text-[13px]", teacher ? "font-medium text-ink" : "text-ink-muted")}>{teacher ?? "No class teacher"}</span>
      </span>
      {room && <span className="inline-flex shrink-0 items-center gap-1 text-[12px] text-ink-muted"><DoorOpen className="h-3.5 w-3.5" aria-hidden />{room}</span>}
    </div>
  );
}
