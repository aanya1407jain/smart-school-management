"use client";
/** Today's timetable on the student dashboard (Academics; contributed, see src/modules/academics/contributions.tsx). */
import { CalendarClock } from "lucide-react";
import { api } from "@convex/_generated/api";
import { useSchoolQuery } from "@/lib/convex/membership";
import { CardHeader, EmptyState, GlassCard } from "@/components/ui";
import { AppIcon } from "@/components/icons/app-icon";
import type { StudentDashboardSlot } from "@/lib/contributions/types";
import { CardLink } from "@/features/dashboard/student-tiles";
import { subjectTone } from "@/lib/utils/subject-tone";
import { addDays, dayOfWeek, formatClock, formatDate, todayISO, WEEKDAY_NAMES } from "@/lib/utils/dates";
import { cn } from "@/lib/utils/cn";

export function TodayTimetableCard({ studentId, active }: StudentDashboardSlot) {
  const t = useSchoolQuery(api.timetable.myStudentTimetable, active ? { studentId } : "skip");
  const today = todayISO();
  if (!active || (t && t.state !== "ok")) return null;
  const tt = t && t.state === "ok" ? t : null;

  // Today, or the next day that has lessons (weekends and holidays show the next school day).
  let date = today;
  let lessons: NonNullable<typeof tt>["lessons"] = [];
  if (tt) {
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      const ls = tt.lessons.filter((l) => l.dayOfWeek === dayOfWeek(d));
      if (ls.length) { date = d; lessons = ls; break; }
    }
  }
  const isToday = date === today;
  const periodOf = new Map((tt?.periods ?? []).map((p) => [p.periodId as string, p]));
  const rows = lessons
    .flatMap((l) => { const period = periodOf.get(l.periodId as string); return period && !period.isBreak ? [{ ...l, period }] : []; })
    .sort((a, b) => a.period.startTime.localeCompare(b.period.startTime));
  const now = new Date().toTimeString().slice(0, 5);
  const upNext = isToday ? rows.find((r) => r.period.endTime > now) : rows[0];

  return (
    <GlassCard data-testid="dash-timetable">
      <CardHeader
        title={isToday ? "Today's timetable" : `${WEEKDAY_NAMES[dayOfWeek(date)]}'s timetable`}
        description={!tt ? "Loading…" : rows.length === 0 ? "No timetable published yet" : isToday ? `Class ${tt.section}` : `No school today — next school day is ${formatDate(date)}`}
        icon={<CalendarClock className="h-4 w-4" />}
        action={<CardLink href="/student/timetable">Full week</CardLink>}
      />
      <div className="p-5">
        {upNext && (
          <div className="mb-4 flex items-center gap-4 rounded-2xl bg-brand-700 p-4 text-white">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-white/15"><AppIcon name="timetable" live className="h-6 w-6" /></div>
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-medium text-white/60">{isToday ? "Up next" : "First class"}</p>
              <p className="truncate text-base font-semibold">{upNext.subject}</p>
              <p className="text-[12.5px] text-white/75">{formatClock(upNext.period.startTime)} – {formatClock(upNext.period.endTime)}{upNext.teacher ? ` · ${upNext.teacher}` : ""}{upNext.room ? ` · ${upNext.room}` : ""}</p>
            </div>
          </div>
        )}
        {tt && rows.length === 0 ? <EmptyState title="No classes scheduled" /> : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {rows.map((e) => (
              <li key={e.entryId} className={cn("flex items-center gap-3 rounded-2xl bg-bg/70 p-2.5", upNext?.entryId === e.entryId && "ring-2 ring-inset ring-brand-500/40")}>
                <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-xl text-[13px] font-bold", subjectTone(e.subject).chip)}>{e.subject.slice(0, 2)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-ink">{e.subject}</span>
                  <span className="block truncate text-[12px] text-ink-muted">{e.teacher ?? ""}</span>
                </span>
                <span className="figures shrink-0 text-[12px] font-medium text-ink-muted">{formatClock(e.period.startTime)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </GlassCard>
  );
}
