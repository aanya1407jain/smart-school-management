"use client";
/** /platform/schools/[schoolId] — one school: status, plan, modules, people, exports, history, and every operator action. */
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { AlertTriangle, ArrowLeft, Download } from "lucide-react";
import type { Id } from "@convex/_generated/dataModel";
import { MODULE_KEYS, MODULES, type ModuleKey } from "@convex/core/modules";
import { Button } from "@/components/ui/button";
import { Checkbox, FormField, Input, Textarea } from "@/components/ui/form";
import { Modal } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { LoadingState, NotFoundState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { usePlatformActions, usePlatformSchool, type PlatformSchoolDetail } from "../platform-api";
import { LifecyclePill, PLAN_LABEL, PlatformShell, errorText, fmtBytes, fmtDate, fmtDateTime } from "./shell";

type School = NonNullable<PlatformSchoolDetail>;
type Dialog = null | "extend" | "plan" | "readOnly" | "suspend" | "reactivate" | "delete";

function Panel({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-[22px] bg-surface p-5 shadow-card sm:p-6 ${className ?? ""}`}>
      <div className="flex items-center justify-between gap-3"><h2 className="text-[15px] font-semibold text-ink">{title}</h2>{action}</div>
      <div className="mt-4">{children}</div>
    </section>
  );
}
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return <div><dt className="text-[12px] text-ink-muted">{label}</dt><dd className="mt-0.5 text-[14px] font-medium text-ink">{children}</dd></div>;
}

function statusLine(s: School) {
  const l = s.lifecycle;
  if (s.deleted) return s.deleted === "purging" ? "Deletion in progress." : "This school has been deleted.";
  if (l.status === "trial") return `Trial ends ${fmtDate(l.trialEndsAt)}${l.daysLeft !== null ? ` · ${l.daysLeft} days left` : ""}.`;
  if (l.status === "read_only") return `Read-only: staff can view and export, not change.${l.suspendsAt ? ` Access ends ${fmtDate(l.suspendsAt)}.` : ""}`;
  if (l.status === "suspended") return "Suspended: nobody at this school can sign in.";
  return l.licenceExpiresAt ? `Active. Licence valid until ${fmtDate(l.licenceExpiresAt)}.` : "Active.";
}

export function PlatformSchoolDetailScreen({ schoolId }: { schoolId: string }) {
  const school = usePlatformSchool(schoolId as Id<"schools">);
  return (
    <PlatformShell>
      <Link href="/platform/schools" className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" />Schools</Link>
      {school === undefined ? <LoadingState /> : school === null ? <NotFoundState message="No school with this ID." homeHref="/platform/schools" /> : <Detail s={school} />}
    </PlatformShell>
  );
}

function Detail({ s }: { s: School }) {
  const act = usePlatformActions();
  const { toast } = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [days, setDays] = useState("30");
  const [plan, setPlan] = useState<"trial" | "paid" | "self_hosted">(s.plan);
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const [modules, setModules] = useState<ModuleKey[] | null>(null);
  const [exported, setExported] = useState<{ url: string | null; rows: number; bytes: number } | null>(null);
  const editing = modules ?? (s.modules as ModuleKey[]);
  const deleted = !!s.deleted;

  const open = (d: Dialog) => { setErr(null); setReason(""); setTyped(""); setPlan(s.plan); setDays("30"); setDialog(d); };
  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true); setErr(null);
    try { await fn(); toast({ title: done }); setDialog(null); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }
  async function saveModules() {
    if (!editing.length) { toast({ tone: "error", title: "Keep at least one module." }); return; }
    setBusy(true);
    try { await act.setModules(s.schoolId, editing); setModules(null); toast({ title: "Modules saved" }); } catch (e) { toast({ tone: "error", title: errorText(e) }); } finally { setBusy(false); }
  }
  async function doExport() {
    setBusy(true);
    try { const r = await act.exportSchool(s.schoolId); setExported(r); toast({ title: "Export ready", description: `${r.rows.toLocaleString("en-IN")} rows` }); } catch (e) { toast({ tone: "error", title: errorText(e) }); } finally { setBusy(false); }
  }

  const l = s.lifecycle;
  const canReactivate = !deleted && (s.status === "suspended" || !!l.readOnlySince);
  const modulesDirty = modules !== null && (modules.length !== s.modules.length || modules.some((m) => !s.modules.includes(m)));

  const dialogs: Record<Exclude<Dialog, null>, { title: string; body: ReactNode; confirm: string; tone?: "danger"; run: () => Promise<unknown>; done: string; disabled?: boolean }> = {
    extend: {
      title: "Extend trial", confirm: "Extend", done: "Trial extended",
      body: <FormField label="Add days" hint={`Current end: ${fmtDate(l.trialEndsAt)}`}><Input type="number" min={1} max={365} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></FormField>,
      run: () => act.extendTrial(s.schoolId, Number(days)), disabled: !(Number(days) >= 1),
    },
    plan: {
      title: "Change plan", confirm: "Save plan", done: "Plan changed",
      body: (
        <div className="space-y-4">
          <Segmented<"trial" | "paid" | "self_hosted"> label="Plan" value={plan} onChange={setPlan} options={[{ value: "trial", label: "Trial" }, { value: "paid", label: "Paid" }, { value: "self_hosted", label: "Self-hosted" }]} className="w-full" />
          {plan === "trial" && <FormField label="Trial length from today (days)"><Input type="number" min={1} max={365} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} /></FormField>}
          {plan === "self_hosted" && <p className="text-[13px] text-ink-muted">The school stays read-only until a valid licence is installed.</p>}
        </div>
      ),
      run: () => act.setPlan(s.schoolId, plan, plan === "trial" ? Number(days) : undefined),
    },
    readOnly: {
      title: "Make read-only", confirm: "Make read-only", done: "School is read-only",
      body: <div className="space-y-3"><p className="text-[14px] text-ink-soft">Staff and students can still sign in, view and export, but nothing can be changed until you reactivate.</p><FormField label="Reason (optional)"><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></FormField></div>,
      run: () => act.makeReadOnly(s.schoolId, reason.trim() || undefined),
    },
    suspend: {
      title: "Suspend school", confirm: "Suspend", tone: "danger", done: "School suspended",
      body: <div className="space-y-3"><p className="text-[14px] text-ink-soft">Nobody at {s.name} will be able to sign in until you reactivate it. No data is deleted.</p><FormField label="Reason (optional)"><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></FormField></div>,
      run: () => act.suspend(s.schoolId, reason.trim() || undefined),
    },
    reactivate: {
      title: "Reactivate school", confirm: "Reactivate", done: "School reactivated",
      body: <p className="text-[14px] text-ink-soft">Undoes read-only and suspension. If the trial has ended, also extend it or change the plan.</p>,
      run: () => act.reactivate(s.schoolId),
    },
    delete: {
      title: "Delete school permanently", confirm: "Delete for good", tone: "danger", done: "Deletion started",
      body: (
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 rounded-xl bg-blush px-3.5 py-3 text-[13.5px] text-plum"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />Every record, file and account of {s.name} is deleted. This can&apos;t be undone. The last export is from {fmtDate(s.lastExportAt)}.</div>
          <FormField label={<>Type the school code <span className="font-mono font-semibold">{s.code}</span> to confirm</>}><Input value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} className="font-mono uppercase" autoCapitalize="characters" spellCheck={false} /></FormField>
        </div>
      ),
      run: () => act.deleteSchool(s.schoolId, typed), disabled: typed !== s.code,
    },
  };
  const d = dialog ? dialogs[dialog] : null;

  return (
    <>
      <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[26px] font-semibold tracking-[-0.035em] text-ink sm:text-[30px]">{s.name}</h1>
            <LifecyclePill status={l.status} />
          </div>
          <p className="mt-1 text-[14px] text-ink-muted"><span className="font-mono font-semibold text-ink-soft">{s.code}</span> · {s.city}, {s.state}{s.board ? ` · ${s.board}` : ""}</p>
          <p className="mt-2 text-[14px] text-ink-soft">{statusLine(s)}</p>
        </div>
        {!deleted && (
          <div className="flex flex-wrap gap-2">
            {s.plan === "trial" && <Button variant="outline" onClick={() => open("extend")}>Extend trial</Button>}
            <Button variant="outline" onClick={() => open("plan")}>Change plan</Button>
            {canReactivate && <Button onClick={() => open("reactivate")}>Reactivate</Button>}
          </div>
        )}
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">
        <div className="space-y-4">
          <Panel title="Overview">
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
              <Fact label="Plan">{PLAN_LABEL[s.plan] ?? s.plan}</Fact>
              <Fact label="Students"><span className="figures">{s.students.toLocaleString("en-IN")}</span></Fact>
              <Fact label="Teachers"><span className="figures">{s.teachers.toLocaleString("en-IN")}</span></Fact>
              <Fact label="Created">{fmtDate(s.createdAt)}</Fact>
              <Fact label="Login IDs">{s.scopedLoginIds ? "Per school" : "Plain"}</Fact>
              <Fact label="Last export">{fmtDate(s.lastExportAt)}</Fact>
            </dl>
          </Panel>

          <Panel title="Modules" action={modulesDirty ? <div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => setModules(null)}>Cancel</Button><Button size="sm" loading={busy} onClick={saveModules}>Save</Button></div> : undefined}>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {MODULE_KEYS.map((k) => (
                <Checkbox key={k} label={MODULES[k].label} disabled={deleted} checked={editing.includes(k)} onChange={(e) => setModules((e.target.checked ? [...editing, k] : editing.filter((x) => x !== k)))} />
              ))}
            </div>
          </Panel>

          <Panel title="History">
            {s.log.length === 0 ? <p className="text-[13.5px] text-ink-muted">Nothing yet.</p> : (
              <ol className="space-y-3">
                {s.log.map((e, k) => (
                  <li key={`${e.at}-${k}`} className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                    <div className="min-w-0"><p className="text-[13.5px] text-ink">{e.summary}</p><p className="text-[12px] text-ink-muted">{fmtDateTime(e.at)}{e.by ? ` · ${e.by}` : ""}</p></div>
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Contact">
            <dl className="space-y-3">
              <Fact label="Phone">{s.phone ?? "—"}</Fact>
              <Fact label="Email">{s.email ?? "—"}</Fact>
              <Fact label="Address">{s.address ?? "—"}</Fact>
            </dl>
          </Panel>

          <Panel title="Administrators">
            {s.admins.length === 0 ? <p className="text-[13.5px] text-ink-muted">No administrator accounts.</p> : (
              <ul className="space-y-2">
                {s.admins.map((a) => <li key={a.loginId} className="flex items-center justify-between gap-3 rounded-xl bg-bg px-3 py-2.5"><span className="text-[13.5px] font-medium text-ink">{a.displayName}</span><span className="font-mono text-[12.5px] text-ink-muted">{a.loginId}</span></li>)}
              </ul>
            )}
          </Panel>

          {(s.plan === "self_hosted" || s.licence) && (
            <Panel title="Licence">
              {s.licence ? (
                <dl className="grid grid-cols-2 gap-3">
                  <Fact label="Licence">{s.licence.licenceId}</Fact>
                  <Fact label="Holder">{s.licence.holder}</Fact>
                  <Fact label="Valid until">{s.licence.expiresAt ? fmtDate(s.licence.expiresAt) : "No end date"}</Fact>
                  <Fact label="Student limit">{s.licence.maxStudents ?? "None"}</Fact>
                </dl>
              ) : <p className="text-[13.5px] text-ink-muted">No licence installed. The school is read-only until one is.</p>}
            </Panel>
          )}

          <Panel title="Data export" action={!deleted ? <Button size="sm" variant="outline" loading={busy && !dialog} onClick={doExport}><Download className="h-4 w-4" />Export</Button> : undefined}>
            {exported && (
              <div className="mb-3 rounded-xl bg-pd-ok-soft px-3.5 py-3 text-[13px] text-pd-ok">
                Export ready: {exported.rows.toLocaleString("en-IN")} rows, {fmtBytes(exported.bytes)}.{" "}
                {exported.url && <a href={exported.url} download className="font-semibold underline underline-offset-2">Download</a>}
              </div>
            )}
            {s.exports.length === 0 ? <p className="text-[13.5px] text-ink-muted">No exports yet.</p> : (
              <ul className="space-y-1.5">{s.exports.map((e) => <li key={e.exportId} className="flex justify-between text-[13px]"><span className="text-ink-soft">{fmtDateTime(e.createdAt)}</span><span className="figures text-ink-muted">{e.rows.toLocaleString("en-IN")} rows · {fmtBytes(e.bytes)}</span></li>)}</ul>
            )}
          </Panel>

          {!deleted && (
            <Panel title="Access" className="ring-1 ring-inset ring-plum/10">
              <div className="space-y-2">
                {!l.readOnlySince && s.status !== "suspended" && <Button variant="outline" className="w-full justify-start" onClick={() => open("readOnly")}>Make read-only</Button>}
                {s.status !== "suspended" && <Button variant="outline" className="w-full justify-start text-plum" onClick={() => open("suspend")}>Suspend school</Button>}
                <Button variant="danger" className="w-full justify-start" disabled={!s.canDelete} onClick={() => open("delete")}>Delete school</Button>
                {s.deletionDueAt != null && (
                  <p className={s.deletionDueAt <= Date.now() ? "rounded-xl bg-blush px-3 py-2 text-[12.5px] font-medium text-plum" : "text-[12.5px] text-ink-muted"}>
                    {s.deletionDueAt <= Date.now()
                      ? `Due for deletion since ${fmtDate(s.deletionDueAt)}. ${s.status !== "suspended" ? "Suspend it, then export" : "Export"} and delete.`
                      : `Due for deletion on ${fmtDate(s.deletionDueAt)} unless it is reactivated.`}
                  </p>
                )}
                {!s.canDelete && <p className="text-[12.5px] text-ink-muted">Delete becomes available once the school is suspended and exported in the last 7 days.</p>}
              </div>
            </Panel>
          )}
        </div>
      </div>

      {d && (
        <Modal
          open
          onOpenChange={(o) => { if (!o) setDialog(null); }}
          title={d.title}
          size="sm"
          footer={<><Button variant="outline" onClick={() => setDialog(null)}>Cancel</Button><Button variant={d.tone === "danger" ? "danger" : "primary"} loading={busy} disabled={d.disabled} onClick={() => run(d.run, d.done)}>{d.confirm}</Button></>}
        >
          {d.body}
          {err && <p role="alert" className="mt-3 rounded-xl bg-blush px-3.5 py-2.5 text-[13px] text-plum">{err}</p>}
        </Modal>
      )}
    </>
  );
}
