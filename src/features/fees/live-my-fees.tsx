"use client";
/**
 * The LIVE student portal's My Fees page (Fees module): the paid ring and
 * "Next due" card (same layout as the demo page), then installments and
 * payments from the shared ledger panel. Amounts arrive in paise.
 */
import { CalendarClock, Info } from "lucide-react";
import { api } from "@convex/_generated/api";
import { useSchoolQuery } from "@/lib/convex/membership";
import { Card, EmptyState, GlassCard, LoadingState, PageHeader, ProgressRing, StatusBadge } from "@/components/ui";
import { formatCurrency } from "@/lib/utils/format";
import { dueLabel, formatLongDate, todayISO } from "@/lib/utils/dates";
import { LiveFeesPanel, type LiveFees as LiveFeesData } from "./live-fees-panel";
import { MissingRecord, usePortalArgs } from "@/features/student-portal/live-portal";

const rupees = (minor: number) => formatCurrency(minor / 100);

export function LiveFees() {
  const f = useSchoolQuery(api.fees.myFees, usePortalArgs());
  if (f === undefined) return <LoadingState variant="table" label="Loading fees" />;
  if (f.state === "no_student_record") return <MissingRecord />;
  if (f.state === "no_current_year") return <Card className="mx-auto mt-6 max-w-xl"><EmptyState title="No current academic year" description="Fees are shown per academic year; the school has not set its current year yet." /></Card>;
  return (
    <div>
      <PageHeader title="My Fees" description="Your fee summary, installments, payment history and receipts." />
      <div className="space-y-5">
        {f.obligations.length > 0 && <FeeSummary fees={f} />}
        <LiveFeesPanel fees={f} summary={false} />
      </div>
    </div>
  );
}

function FeeSummary({ fees }: { fees: LiveFeesData }) {
  const today = todayISO();
  const t = fees.totals;
  const net = t.grossMinor - t.concessionMinor;
  const next = [...fees.obligations].filter((o) => o.outstandingMinor > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
  const overdue = fees.obligations.some((o) => o.outstandingMinor > 0 && o.dueDate < today);
  const standing = t.outstandingMinor <= 0 ? "paid" : overdue ? "overdue" : "pending";
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <GlassCard className="spatial flex flex-col items-center gap-5 p-6 sm:flex-row lg:col-span-2">
        <ProgressRing value={net > 0 ? (t.paidMinor / net) * 100 : 0} size={120} stroke={10} sublabel="paid" />
        <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3">
          <div>
            <dt className="text-[12px] uppercase tracking-wide text-ink-muted">Total</dt>
            <dd className="figures text-xl font-bold text-sapphire">{rupees(net)}</dd>
            {t.concessionMinor > 0 && <p className="text-[12px] text-ink-muted">after {rupees(t.concessionMinor)} concession</p>}
          </div>
          <div>
            <dt className="text-[12px] uppercase tracking-wide text-ink-muted">Paid</dt>
            <dd className="figures text-xl font-bold text-lagoon">{rupees(t.paidMinor)}</dd>
          </div>
          <div>
            <dt className="text-[12px] uppercase tracking-wide text-ink-muted">Pending</dt>
            <dd className="figures text-xl font-bold text-sapphire">{rupees(t.outstandingMinor)}</dd>
          </div>
          <div>
            <dt className="text-[12px] uppercase tracking-wide text-ink-muted">Status</dt>
            <dd className="mt-1"><StatusBadge status={standing} /></dd>
          </div>
        </dl>
      </GlassCard>
      <Card className="spatial relative overflow-hidden p-6">
        <span aria-hidden className={next && next.dueDate < today ? "absolute inset-x-0 top-0 h-1 bg-pd-danger" : "absolute inset-x-0 top-0 h-1 bg-teal"} />
        <p className="flex items-center gap-2 text-[13px] font-medium text-ink-muted"><CalendarClock className="h-4 w-4" /> Next due</p>
        {next ? (
          <>
            <p className="figures mt-2 text-2xl font-bold text-sapphire">{rupees(next.outstandingMinor)}</p>
            <p className="text-sm text-ink-soft">{next.label} · {formatLongDate(next.dueDate)}</p>
            <p className={next.dueDate < today ? "mt-1 text-sm font-semibold text-plum" : "mt-1 text-sm text-ink-muted"}>{dueLabel(next.dueDate, today)}</p>
          </>
        ) : <p className="mt-2 text-lg font-semibold text-lagoon">All fees paid</p>}
        <p className="mt-4 flex items-start gap-1.5 text-[12px] text-ink-muted"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Pay at the school office. Online payment is not available yet.</p>
      </Card>
    </div>
  );
}
