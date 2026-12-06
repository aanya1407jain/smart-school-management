"use client";
/**
 * The LIVE student portal's My Results page (Examinations module): the
 * subject-performance chart (latest exam against the one before) and a card per
 * published result — the same layout as the demo page.
 */
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "@convex/_generated/api";
import { useSchoolQuery } from "@/lib/convex/membership";
import { Card, CardHeader, LoadingState, PageHeader } from "@/components/ui";
import { ChartTooltip, axisProps, barCursor, barProps, gridProps } from "@/components/charts/chart-card";
import { LiveResultsList, type LiveResult } from "./live-results";
import { MissingRecord, usePortalArgs } from "@/features/student-portal/live-portal";

const subjectPct = (r: LiveResult, subjectId: string) => {
  const s = r.subjects.find((x) => x.subjectId === subjectId);
  return s && !s.isAbsent && s.marks !== null && s.maxMarks > 0 ? Math.round((s.marks / s.maxMarks) * 1000) / 10 : 0;
};

export function LiveResults() {
  const r = useSchoolQuery(api.exams.myResults, usePortalArgs());
  if (r === undefined) return <LoadingState variant="cards" label="Loading results" />;
  if (r.state === "no_student_record") return <MissingRecord />;
  const [latest, prev] = r.results;
  const compare = latest ? latest.subjects.map((s) => ({
    subject: s.subject.split(" ")[0],
    [latest.examName]: subjectPct(latest, s.subjectId),
    ...(prev && prev.examName !== latest.examName ? { [prev.examName]: subjectPct(prev, s.subjectId) } : {}),
  })) : [];
  const showPrev = !!prev && prev.examName !== latest?.examName;
  return (
    <div>
      <PageHeader title="My Results" description="Only results published by the school appear here." />
      <div className="space-y-5">
        {compare.length > 0 && (
          <Card>
            <CardHeader title="Subject performance" description={showPrev ? `${latest.examName} compared with ${prev.examName}` : latest.examName} />
            <div className="h-64 px-3 pb-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={compare} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barGap={2}>
                  <CartesianGrid {...gridProps} />
                  <XAxis dataKey="subject" {...axisProps} />
                  <YAxis domain={[0, 100]} {...axisProps} tickFormatter={(v) => `${v}%`} width={46} />
                  <Tooltip content={<ChartTooltip format={(v) => `${v.toFixed(1)}%`} />} cursor={barCursor} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
                  {showPrev && <Bar dataKey={prev.examName} {...barProps("secondary")} maxBarSize={26} />}
                  <Bar dataKey={latest.examName} {...barProps("primary")} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
        <LiveResultsList results={r.results} header={{ school: r.school, student: r.student }} />
      </div>
    </div>
  );
}
