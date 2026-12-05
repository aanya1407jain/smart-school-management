"use client";
/**
 * Settings → Licence (self-hosted schools; contract: TEACHER_CHECKIN_AND_PLATFORM.md,
 * Part E). Shows the installed licence and installs a new one from pasted text.
 * Installing works while the school is read-only — that is how it recovers.
 */
import { useState } from "react";
import { AlertTriangle, BadgeCheck, KeyRound, ShieldAlert } from "lucide-react";
import { MODULES, type ModuleKey } from "@convex/core/modules";
import { Badge, Button, Card, CardHeader, FormField, Textarea, useToast } from "@/components/ui";
import { formatDate } from "@/lib/utils/dates";
import { useCanWrite, lifecycleNotice } from "@/features/school-lifecycle/lifecycle";
import { useLicence } from "./use-licence";

// Licence dates are Indian-time days (issuedAt = 00:00 IST, expiresAt = 23:59 IST): read them in IST,
// not UTC, or "issued 5 Dec" shows as 4 Dec.
const date = (ms: number) => formatDate(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(ms));

export function LicencePanel() {
  const { status, install } = useLicence();
  const canWrite = useCanWrite();
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onInstall = async () => {
    setError(null);
    if (!text.trim()) { setError("Paste the licence text you received from Atrium."); return; }
    setBusy(true);
    try {
      const r = await install(text.trim());
      setText("");
      toast({ title: "Licence installed", description: r.expiresAt ? `Valid until ${date(r.expiresAt)}.` : "No end date.", tone: "success" });
    } catch (e) {
      setError((e as { data?: { message?: string } })?.data?.message ?? (e as Error).message ?? "Couldn't install this licence.");
    } finally {
      setBusy(false);
    }
  };

  if (status === undefined) return <Card className="p-6"><p className="text-sm text-ink-muted">Loading licence…</p></Card>;
  const l = status.licence;
  const notice = lifecycleNotice(status.lifecycle);

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title="Current licence" description="Self-hosted schools run on a licence issued by Atrium." />
        <div className="px-5 pb-6 sm:px-7">
          {l ? (
            <div className="grid gap-5 lg:grid-cols-[auto_1fr]">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-pd-ok-soft text-pd-ok"><BadgeCheck className="h-7 w-7" /></span>
              <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
                <Item label="Licensed to" value={l.holder} />
                <Item label="Licence ID" value={<span className="font-mono">{l.licenceId}</span>} />
                <Item label="Valid until" value={l.expiresAt ? date(l.expiresAt) : "No end date"} />
                <Item label="Issued" value={date(l.issuedAt)} />
                <Item label="Installed" value={date(l.installedAt)} />
                <Item
                  label="Students"
                  value={<>{status.activeStudents ?? "—"}{l.maxStudents ? <span className="text-ink-muted"> of {l.maxStudents} allowed</span> : <span className="text-ink-muted"> · no limit</span>}</>}
                />
                <div className="sm:col-span-2 lg:col-span-3">
                  <dt className="text-[12.5px] text-ink-muted">Modules</dt>
                  <dd className="mt-1.5 flex flex-wrap gap-1.5">{(l.modules as ModuleKey[]).map((m) => <Badge key={m} tone="neutral">{MODULES[m]?.label ?? m}</Badge>)}</dd>
                </div>
              </dl>
            </div>
          ) : (
            <div className="flex items-center gap-3 rounded-2xl bg-blush px-4 py-3.5 text-plum">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              <p className="text-[13.5px] font-medium">No licence installed. The school is read-only until one is installed.</p>
            </div>
          )}
          {status.overStudentLimit && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl bg-marigold-soft px-4 py-3.5 text-[#8A5200]">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <p className="text-[13.5px] font-medium">You have more active students than this licence allows. Ask Atrium for a licence with a higher limit.</p>
            </div>
          )}
          {notice?.kind === "banner" && l && <p className="mt-4 text-[13px] text-ink-muted">{notice.text}</p>}
        </div>
      </Card>

      <Card>
        <CardHeader title={l ? "Install a renewed licence" : "Install a licence"} description="Paste the licence text exactly as you received it. It starts with ATRIUM-LICENCE-1." />
        <div className="space-y-4 px-5 pb-6 sm:px-7">
          <FormField label="Licence text" error={error ?? undefined}>
            <Textarea value={text} onChange={(e) => { setText(e.target.value); setError(null); }} rows={4} spellCheck={false} placeholder="ATRIUM-LICENCE-1.…" className="font-mono text-[12.5px]" />
          </FormField>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={onInstall} loading={busy}><KeyRound className="h-4 w-4" /> Install licence</Button>
            {!canWrite && <p className="text-[12.5px] text-ink-muted">Installing works even while the school is read-only.</p>}
          </div>
        </div>
      </Card>
    </div>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[12.5px] text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-[14.5px] font-medium text-ink">{value}</dd>
    </div>
  );
}
