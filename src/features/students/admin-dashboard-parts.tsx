"use client";
/** Students' parts of the admin dashboard (contributed, see src/modules/students/contributions.tsx). */
import { GraduationCap } from "lucide-react";
import { api } from "@convex/_generated/api";
import { useSchoolQuery } from "@/lib/convex/membership";
import { useSession } from "@/features/auth/session-provider";
import type { AdminDashboardPartProps } from "@/lib/contributions/types";
import type { AchievementCategory, StudentAchievement } from "@/types/students";
import { Collapsible, MetricCard, MiniBars } from "@/features/dashboard/principal-ui";
import { formatNumber, pluralize } from "@/lib/utils/format";
import { formatShortDate } from "@/lib/utils/dates";

const CATEGORY: Record<AchievementCategory, string> = { sports: "Sports", academic: "Academic", special: "Special recognition" };

export function StudentsMetric({ d, live }: AdminDashboardPartProps) {
  // The student total always follows the Students page's rule and records (students.studentCounts):
  // admissions are written to Convex for every admin, demo personas included.
  const counts = useSchoolQuery(api.students.studentCounts, live ? "skip" : {});
  const value = live ? formatNumber(d.stats.students ?? 0) : counts === undefined ? "—" : formatNumber(counts?.enrolled ?? d.stats.students ?? 0);
  return (
    <MetricCard
      label="Students enrolled"
      value={<span data-testid="dash-students">{value}</span>}
      support={`Across ${pluralize(d.stats.sections, "section")}`}
      icon={GraduationCap}
      accent="students"
      viz={d.performance.rows.length > 0 ? <MiniBars rows={d.performance.rows.slice(0, 10).map((r) => ({ name: r.name, value: r.average }))} caption={`Average by class${d.performance.examName ? ` · ${d.performance.examName}` : ""}`} /> : undefined}
      href="/admin/students"
    />
  );
}

/**
 * This year's achievements, collapsed. Live schools read the records administrators
 * add on student profiles (studentAchievements.recent); demo personas use the demo set.
 */
export function AchievementsSecondary({ d, live }: AdminDashboardPartProps) {
  const { can } = useSession();
  const liveRows = useSchoolQuery(api.studentAchievements.recent, live && can("students:read:all") ? {} : "skip");
  const source: StudentAchievement[] = live
    ? (liveRows ?? []).map((a) => ({ id: a.achievementId, studentName: a.studentName, classLabel: a.classLabel, category: a.category, title: a.title, highlight: a.highlight, date: a.date }))
    : (d.achievements as StudentAchievement[]);
  const items = [...source].sort((a, b) => b.date.localeCompare(a.date));
  if (items.length === 0) return null;
  return (
    <Collapsible summary="Student achievements" hint={`${items.length} recorded this year`}>
      <ul className="space-y-2.5" data-testid="dash-achievements">
        {items.map((a) => (
          <li key={a.id} className="text-[13px] leading-5">
            <p className="break-words font-medium text-pd-ink">{a.studentName}{a.classLabel && <span className="font-normal text-pd-muted"> · {a.classLabel}</span>}</p>
            <p className="break-words text-pd-muted">{a.title} · {CATEGORY[a.category]} · {formatShortDate(a.date)}</p>
          </li>
        ))}
      </ul>
    </Collapsible>
  );
}
