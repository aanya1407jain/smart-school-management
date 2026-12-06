"use client";
/** Examinations' parts of the student dashboard (contributed, see src/modules/examinations/contributions.tsx). */
import { Award, BookOpenCheck } from "lucide-react";
import { api } from "@convex/_generated/api";
import { useSchoolQuery } from "@/lib/convex/membership";
import { Card, CardHeader, EmptyState } from "@/components/ui";
import type { StudentDashboardSlot } from "@/lib/contributions/types";
import { CardLink, SummaryTile } from "@/features/dashboard/student-tiles";
import { formatPercent } from "@/lib/utils/format";
import { formatClock, formatLongDate, todayISO } from "@/lib/utils/dates";

function useLatestResult(studentId: StudentDashboardSlot["studentId"]) {
  const r = useSchoolQuery(api.exams.myResults, { studentId });
  if (r === undefined) return undefined;
  return r.state === "ok" ? r.results[0] ?? null : null;
}

export function LatestResultTile({ studentId }: StudentDashboardSlot) {
  const latest = useLatestResult(studentId);
  return (
    <SummaryTile
      href="/student/results" label="Latest result" tone="sapphire" testId="dash-result"
      value={latest?.percentage != null ? formatPercent(latest.percentage, 1) : "—"}
      hint={latest === undefined ? "Loading…" : latest ? `${latest.examName}${latest.grade ? ` · Grade ${latest.grade}` : ""}` : "No published results yet"}
    />
  );
}

export function ExamSideCards({ studentId }: StudentDashboardSlot) {
  const next = useSchoolQuery(api.exams.myNextPaper, { studentId, today: todayISO() });
  const latest = useLatestResult(studentId);
  const paper = next?.state === "ok" ? next.next : null;
  return (
    <>
      <Card>
        <CardHeader title="Upcoming examination" icon={<BookOpenCheck className="h-4 w-4" />} />
        <div className="p-5">
          {paper ? (
            <div data-testid="dash-next-exam">
              <p className="text-[12.5px] font-medium text-brand-700">{paper.examName}</p>
              <p className="mt-1 text-lg font-semibold text-sapphire">{paper.subject}</p>
              <p className="text-sm text-ink-muted">{formatLongDate(paper.date)} · {formatClock(paper.startTime)} · {paper.maxMarks} marks</p>
            </div>
          ) : <EmptyState title={next === undefined ? "Loading…" : "No upcoming examinations"} className="py-2" />}
        </div>
      </Card>
      <Card>
        <CardHeader title="Latest result" icon={<Award className="h-4 w-4" />} action={<CardLink href="/student/results">Details</CardLink>} />
        <div className="p-5">
          {latest ? (
            <ul className="space-y-2">
              {latest.subjects.map((r) => (
                <li key={r.subjectId} className="flex items-center justify-between text-sm">
                  <span className="text-ink-soft">{r.subject}</span>
                  <span className="font-semibold text-ink">
                    {r.isAbsent ? "Absent" : r.marks === null ? "—" : `${r.marks}/${r.maxMarks}`}
                    {r.grade && <span className="ml-1 rounded-md bg-[#F4E8FF] px-1.5 py-0.5 text-[11px] font-semibold text-[#9333EA]">{r.grade}</span>}
                  </span>
                </li>
              ))}
            </ul>
          ) : <EmptyState title={latest === undefined ? "Loading…" : "No published results"} className="py-2" />}
        </div>
      </Card>
    </>
  );
}
