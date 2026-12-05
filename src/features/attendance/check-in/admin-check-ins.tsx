"use client";
/**
 * Admin/Principal → Teacher check-ins. BASELINE screen (working, plain styling):
 *   1. Settings: school location ("use my current location"), radius slider, selfie rules, on/off.
 *   2. Day review: counts, every teacher's check-in (flagged first), approve / reject with a note.
 * Manual marking stays on the existing Staff attendance page (staff.markStaffAttendance).
 * Data: useCheckInSettings(), useCheckInReview(date) (./hooks.ts).
 */
import { useEffect, useState } from "react";
import { Camera, Check, Clock, Eye, MapPin, UserCheck, UserX, X } from "lucide-react";
import type { Id } from "@convex/_generated/dataModel";
import { Badge, Button, Card, CardHeader, EmptyState, FormField, Input, LoadingState, Modal, PageHeader, StatCard, Textarea, useToast } from "@/components/ui";
import { errorMessage } from "@/lib/convex/errors";
import { todayISO } from "@/lib/utils/dates";
import { CHECK_IN_UI, FLAG_LABEL, STATUS_LABEL, type CheckInRow, type CheckInSettings, type OpenedSelfie } from "./contract";
import { readLocation } from "./device";
import { CHECK_IN_MOCK, useCheckInReview, useCheckInSettings } from "./hooks";

const time = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const TONE = { ok: "ok", approved: "ok", flagged: "lavender", rejected: "plum" } as const;

export function AdminCheckIns() {
  const [date, setDate] = useState(todayISO());
  return (
    <div className="space-y-4" data-testid="admin-check-ins">
      <PageHeader title="Teacher check-ins" description="Teachers check in with their location and a photo. Unusual check-ins are flagged for you to review — never blocked." />
      {CHECK_IN_MOCK && <Badge tone="lavender">Mock data — not connected to the server</Badge>}
      <SettingsCard />
      <DayReview date={date} setDate={setDate} />
    </div>
  );
}

function SettingsCard() {
  const { settings, save } = useCheckInSettings();
  const { toast } = useToast();
  const [draft, setDraft] = useState<CheckInSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  useEffect(() => { if (settings && !draft) setDraft(settings); }, [settings, draft]);
  if (!draft) return <Card><LoadingState variant="inline" /></Card>;
  const put = (p: Partial<CheckInSettings>) => setDraft({ ...draft, ...p });
  const here = async () => {
    setLocating(true);
    try {
      const r = await readLocation();
      put({ latitude: Number(r.latitude.toFixed(6)), longitude: Number(r.longitude.toFixed(6)) });
      toast({ title: "Location captured", description: `Accurate to about ${Math.round(r.accuracyM)} m. Save to keep it.` });
    } catch (e) { toast({ tone: "error", title: "Could not get location", description: String(e) }); }
    finally { setLocating(false); }
  };
  const submit = async () => {
    setBusy(true);
    try {
      const s = await save({ enabled: draft.enabled, radiusM: draft.radiusM, selfieRequired: draft.selfieRequired, selfieRetentionDays: draft.selfieRetentionDays, ...(draft.latitude !== null && draft.longitude !== null ? { latitude: draft.latitude, longitude: draft.longitude } : {}) });
      setDraft(s);
      toast({ title: "Check-in settings saved" });
    } catch (e) { toast({ tone: "error", title: "Could not save", description: errorMessage(e) }); }
    finally { setBusy(false); }
  };
  return (
    <Card data-testid="check-in-settings">
      <CardHeader title="School location & rules" description="Stand at the school (e.g. the main gate) and capture the location once." action={<Badge tone={draft.enabled ? "ok" : "neutral"}>{draft.enabled ? "On" : "Off"}</Badge>} />
      <div className="grid gap-4 p-5 pt-2 sm:grid-cols-2">
        <div className="space-y-2">
          <p className="text-[13px] font-medium text-ink-soft">School location</p>
          <p className="font-mono text-sm">{draft.latitude !== null ? `${draft.latitude}, ${draft.longitude}` : "Not set"}</p>
          <Button size="sm" variant="outline" loading={locating} onClick={here}><MapPin className="h-4 w-4" /> Use my current location</Button>
        </div>
        <label className="block space-y-1.5">
          <span className="block text-[13px] font-medium text-ink-soft">Allowed distance: {draft.radiusM} m</span>
          <input type="range" min={CHECK_IN_UI.radiusM.min} max={CHECK_IN_UI.radiusM.max} step={CHECK_IN_UI.radiusM.step} value={draft.radiusM} onChange={(e) => put({ radiusM: Number(e.target.value) })} className="w-full" />
          <span className="block text-xs text-ink-muted">Bigger for large campuses or weak GPS.</span>
        </label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.selfieRequired} onChange={(e) => put({ selfieRequired: e.target.checked })} /> Photo required</label>
        <FormField label="Delete photos after (days)">
          <Input type="number" min={CHECK_IN_UI.selfieRetentionDays.min} max={CHECK_IN_UI.selfieRetentionDays.max} value={draft.selfieRetentionDays} onChange={(e) => put({ selfieRetentionDays: Number(e.target.value) })} className="w-28" />
        </FormField>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.enabled} onChange={(e) => put({ enabled: e.target.checked })} /> Teacher check-in is on</label>
        <div className="sm:text-right"><Button loading={busy} onClick={submit}>Save settings</Button></div>
      </div>
    </Card>
  );
}

function DayReview({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const { day, review, openSelfie } = useCheckInReview(date);
  const [viewing, setViewing] = useState<{ row: CheckInRow; photo: OpenedSelfie | null } | null>(null);
  const view = async (row: CheckInRow) => {
    if (!row.checkIn?.hasSelfie) return;
    setViewing({ row, photo: null });
    try { setViewing({ row, photo: await openSelfie(row.checkIn.checkInId) }); }
    catch (e) { setViewing(null); toast({ tone: "error", title: "Could not open the photo", description: errorMessage(e) }); }
  };
  const { toast } = useToast();
  const [rejecting, setRejecting] = useState<CheckInRow | null>(null);
  const [note, setNote] = useState("");
  const decide = async (checkInId: Id<"staffCheckIns">, decision: "approve" | "reject", n?: string) => {
    try {
      await review({ checkInId, decision, ...(n ? { note: n } : {}) });
      toast({ title: decision === "approve" ? "Approved — marked present" : "Rejected — marked absent" });
      return true;
    } catch (e) { toast({ tone: "error", title: "Could not save", description: errorMessage(e) }); return false; }
  };
  return (
    <>
      {day && (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard label="Teachers" value={day.counts.teachers} icon={<UserCheck className="h-5 w-5" />} />
          <StatCard label="Checked in" value={day.counts.checkedIn} icon={<Check className="h-5 w-5" />} />
          <StatCard label="Flagged" value={day.counts.flagged} icon={<Clock className="h-5 w-5" />} tone="lavender" />
          <StatCard label="Not checked in" value={day.counts.notCheckedIn} icon={<UserX className="h-5 w-5" />} tone="purple" />
        </div>
      )}
      <Card>
        <CardHeader title="Check-ins" description="Flagged check-ins are listed first. Approving marks the teacher present; rejecting marks them absent."
          action={<Input type="date" aria-label="Date" value={date} max={todayISO()} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-40" />} />
        <div className="divide-y divide-line p-5 pt-2">
          {day === undefined ? <LoadingState variant="table" /> : !day.rows.length ? <EmptyState title="No active teachers" /> : day.rows.map((r) => (
            <div key={r.teacherId} className="flex flex-wrap items-center gap-4 py-3" data-testid="check-in-row">
              {r.checkIn?.hasSelfie
                ? <button type="button" onClick={() => view(r)} aria-label={`View ${r.name}'s check-in photo`} title="View photo (recorded in the audit log)"
                    className="flex h-14 w-14 flex-col items-center justify-center gap-0.5 rounded-xl border border-line-strong bg-surface text-[11px] font-medium text-ink-soft hover:bg-ink/5 hover:text-ink">
                    <Camera className="h-5 w-5" aria-hidden /> View
                  </button>
                : <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-bg text-center text-[11px] text-ink-muted">{!r.checkIn ? "—" : r.checkIn.selfieDeleted ? "Deleted" : "No photo"}</div>}
              <div className="min-w-0 flex-1">
                <p className="font-medium">{r.name} <span className="font-mono text-[12px] text-ink-muted">{r.employeeId}</span></p>
                {r.checkIn ? (
                  <p className="text-sm text-ink-muted">{time(r.checkIn.checkedInAt)}{r.checkIn.distanceM !== null ? ` · ${r.checkIn.distanceM} m away` : ""}{r.checkIn.accuracyM !== null ? ` (±${Math.round(r.checkIn.accuracyM)} m)` : ""}{r.checkIn.flags.includes("region_mismatch") && r.checkIn.deviceTimeZone ? ` · phone region: ${r.checkIn.deviceTimeZone}` : ""}</p>
                ) : <p className="text-sm text-ink-muted">Not checked in — mark manually on Staff attendance</p>}
                {r.checkIn?.flags.length ? <div className="mt-1 flex flex-wrap gap-1">{r.checkIn.flags.map((f) => <Badge key={f} tone="lavender">{FLAG_LABEL[f]}</Badge>)}</div> : null}
                {r.checkIn?.reviewNote && <p className="mt-1 text-xs text-ink-soft">Note: {r.checkIn.reviewNote}</p>}
              </div>
              {r.checkIn && <Badge tone={TONE[r.checkIn.status]}>{STATUS_LABEL[r.checkIn.status]}</Badge>}
              {r.checkIn && (r.checkIn.status === "flagged" || r.checkIn.status === "rejected" || r.checkIn.status === "approved") && (
                <div className="flex gap-2">
                  {r.checkIn.status !== "approved" && <Button size="sm" variant="outline" onClick={() => decide(r.checkIn!.checkInId, "approve")}><Check className="h-4 w-4" /> Approve</Button>}
                  {r.checkIn.status !== "rejected" && <Button size="sm" variant="ghost" onClick={() => { setNote(""); setRejecting(r); }}><X className="h-4 w-4" /> Reject</Button>}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>
      <Modal open={!!viewing} onOpenChange={(o) => !o && setViewing(null)} size="lg"
        title={viewing ? `${viewing.row.name} · check-in photo` : "Check-in photo"}
        description="Compare with the teacher you know. Opening a photo is recorded in the audit log."
        footer={viewing?.row.checkIn && (viewing.row.checkIn.status === "flagged" || viewing.row.checkIn.status === "ok") ? (
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => { const r = viewing.row; setViewing(null); setNote(""); setRejecting(r); }}><X className="h-4 w-4" /> Reject</Button>
            {viewing.row.checkIn.status === "flagged" && <Button onClick={async () => { if (await decide(viewing.row.checkIn!.checkInId, "approve")) setViewing(null); }}><Check className="h-4 w-4" /> Approve</Button>}
          </div>
        ) : undefined}>
        {viewing && (
          <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-bg">
              {viewing.photo
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={viewing.photo.url} alt={`${viewing.row.name}'s check-in photo`} className="h-full w-full object-contain" />
                : <LoadingState variant="inline" label="Opening photo" />}
            </div>
            <div className="space-y-3 text-sm">
              <p><span className="font-medium">{viewing.row.name}</span> <span className="font-mono text-[12px] text-ink-muted">{viewing.row.employeeId}</span></p>
              {viewing.row.checkIn && (
                <>
                  <p className="text-ink-soft">Checked in at {time(viewing.row.checkIn.checkedInAt)}{viewing.row.checkIn.distanceM !== null ? `, ${viewing.row.checkIn.distanceM} m from school` : ""}</p>
                  <Badge tone={TONE[viewing.row.checkIn.status]}>{STATUS_LABEL[viewing.row.checkIn.status]}</Badge>
                  {viewing.row.checkIn.flags.length > 0 && <div className="flex flex-wrap gap-1">{viewing.row.checkIn.flags.map((f) => <Badge key={f} tone="lavender">{FLAG_LABEL[f]}</Badge>)}</div>}
                </>
              )}
              <p className="flex items-start gap-1.5 text-xs text-ink-muted"><Eye className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> Your view of this photo has been recorded. Photos are deleted automatically after the school&apos;s retention period.</p>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={!!rejecting} onOpenChange={(o) => !o && setRejecting(null)} title={`Reject ${rejecting?.name ?? ""}'s check-in?`} description="The teacher will be marked absent for this day and will see your note."
        footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={() => setRejecting(null)}>Cancel</Button><Button variant="danger" disabled={!note.trim()} onClick={async () => { if (rejecting?.checkIn && await decide(rejecting.checkIn.checkInId, "reject", note.trim())) setRejecting(null); }}>Reject</Button></div>}>
        <FormField label="Reason" required><Textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="e.g. Not at school at this time" /></FormField>
      </Modal>
    </>
  );
}
