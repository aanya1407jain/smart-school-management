"use client";
/** Homework's parts of the student dashboard (contributed, see src/modules/academics/contributions.tsx). */
import Link from "next/link";
import { ClipboardList } from "lucide-react";
import { api } from "@convex/_generated/api";
import { useSchoolQuery } from "@/lib/convex/membership";
import { Card, CardHeader, EmptyState } from "@/components/ui";
import type { StudentDashboardSlot } from "@/lib/contributions/types";
import { CardLink, SummaryTile } from "@/features/dashboard/student-tiles";
import { dueLabel, todayISO } from "@/lib/utils/dates";
import { cn } from "@/lib/utils/cn";

/** Active homework the student has not handed in yet, soonest deadline first. */
function usePendingHomework(studentId: StudentDashboardSlot["studentId"]) {
  const data = useSchoolQuery(api.homework.myHomework, { studentId });
  if (data === undefined) return undefined;
  if (data.state !== "ok") return [];
  return data.homework
    .filter((h) => h.homeworkStatus === "active" && !h.submission)
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));
}

export function PendingHomeworkTile({ studentId }: StudentDashboardSlot) {
  const pending = usePendingHomework(studentId);
  const next = pending?.[0];
  return (
    <SummaryTile
      href="/student/homework" label="Pending homework" tone="purple" testId="dash-homework"
      value={pending === undefined ? "—" : String(pending.length)}
      hint={pending === undefined ? "Loading…" : next?.dueDate ? `Next: ${dueLabel(next.dueDate).toLowerCase()}` : "You're all caught up"}
    />
  );
}

export function HomeworkDueCard({ studentId }: StudentDashboardSlot) {
  const pending = usePendingHomework(studentId);
  const today = todayISO();
  return (
    <Card>
      <CardHeader title="Homework due" icon={<ClipboardList className="h-4 w-4" />} action={<CardLink href="/student/homework">All</CardLink>} />
      <ul className="space-y-2 p-5">
        {pending !== undefined && pending.length === 0 && <EmptyState title="No pending homework" className="py-2" />}
        {(pending ?? []).slice(0, 3).map((h) => (
          <li key={h.homeworkId}>
            <Link href="/student/homework" className="flex items-start justify-between gap-3 rounded-xl px-1 py-1 hover:bg-alabaster">
              <span className="min-w-0"><span className="block truncate text-sm font-semibold text-ink">{h.title}</span><span className="block text-[12px] text-ink-muted">{h.subject}</span></span>
              {h.dueDate && <span className={cn("shrink-0 text-[12px] font-medium", h.dueDate < today ? "text-plum" : "text-ink-soft")}>{dueLabel(h.dueDate)}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
