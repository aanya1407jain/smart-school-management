"use client";
/** /platform/requests — Start free trial / Book a demo requests from the website form. */
import Link from "next/link";
import { useState } from "react";
import { Mail, Phone } from "lucide-react";
import { MODULES, type ModuleKey } from "@convex/core/modules";
import { Button, buttonClass } from "@/components/ui/button";
import { FormField, Select, Textarea } from "@/components/ui/form";
import { FilterPills } from "@/components/ui/filter-pills";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils/cn";
import { STUDENT_BANDS } from "@/features/marketing/site-api";
import { usePlatformActions, usePlatformLeads, type LeadStatus, type PlatformLead } from "../platform-api";
import { PlatformShell, errorText, fmtDateTime } from "./shell";

type Tab = "all" | LeadStatus;
const STATUS: Record<LeadStatus, [string, string]> = {
  new: ["New", "bg-marigold-soft text-[#9A5B00]"],
  contacted: ["Contacted", "bg-cobalt-soft text-cobalt-deep"],
  converted: ["Converted", "bg-pd-ok-soft text-pd-ok"],
  closed: ["Closed", "bg-bg text-ink-muted"],
};
const band = (b: string) => STUDENT_BANDS.find((x) => x.value === b)?.label ?? b;

function LeadCard({ l, onUpdate }: { l: PlatformLead; onUpdate: (l: PlatformLead) => void }) {
  return (
    <li className="rounded-[22px] bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={cn("rounded-md px-2 py-0.5 text-[11.5px] font-semibold", l.kind === "trial" ? "bg-brand-600 text-white" : "bg-ink text-white")}>{l.kind === "trial" ? "Free trial" : "Demo"}</span>
            <span className={cn("rounded-md px-2 py-0.5 text-[11.5px] font-semibold", STATUS[l.status][1])}>{STATUS[l.status][0]}</span>
            <span className="text-[12px] text-ink-muted">{fmtDateTime(l.createdAt)}</span>
          </div>
          <h3 className="mt-2 text-[17px] font-semibold tracking-[-0.02em] text-ink">{l.schoolName}</h3>
          <p className="text-[13.5px] text-ink-muted">{l.city}, {l.state} · {band(l.studentBand)} students</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => onUpdate(l)}>Update</Button>
          {l.schoolId
            ? <Link href={`/platform/schools/${l.schoolId}`} className={buttonClass("soft", "sm")}>Open school</Link>
            : l.status !== "closed" && <Link href={`/platform/schools/new?lead=${l.leadId}`} className={buttonClass("primary", "sm")}>Create school</Link>}
        </div>
      </div>
      <div className="mt-4 grid gap-3 rounded-xl bg-bg p-3.5 text-[13.5px] sm:grid-cols-3">
        <div><p className="text-[12px] text-ink-muted">Contact</p><p className="font-medium text-ink">{l.name}</p><p className="text-ink-soft">{l.role}</p></div>
        <div className="space-y-1">
          <a href={`tel:${l.phone}`} className="flex items-center gap-1.5 text-ink-soft hover:text-ink"><Phone className="h-3.5 w-3.5" />{l.phone}</a>
          <a href={`mailto:${l.email}`} className="flex items-center gap-1.5 break-all text-ink-soft hover:text-ink"><Mail className="h-3.5 w-3.5 shrink-0" />{l.email}</a>
        </div>
        <div>
          <p className="text-[12px] text-ink-muted">Interested in</p>
          <p className="text-ink-soft">{l.modules.length ? l.modules.map((m) => MODULES[m as ModuleKey]?.label ?? m).join(", ") : "Not specified"}</p>
        </div>
      </div>
      {(l.message || l.note) && (
        <div className="mt-3 space-y-2 text-[13.5px]">
          {l.message && <p className="text-ink-soft"><span className="text-ink-muted">Message: </span>{l.message}</p>}
          {l.note && <p className="text-ink-soft"><span className="text-ink-muted">Our note: </span>{l.note}</p>}
        </div>
      )}
    </li>
  );
}

export function PlatformRequests() {
  const [tab, setTab] = useState<Tab>("new");
  const all = usePlatformLeads();
  const act = usePlatformActions();
  const { toast } = useToast();
  const [editing, setEditing] = useState<PlatformLead | null>(null);
  const [status, setStatus] = useState<LeadStatus>("contacted");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const rows = all?.filter((l) => tab === "all" || l.status === tab);
  const count = (t: Tab) => (all ? (t === "all" ? all.length : all.filter((l) => l.status === t).length) : null);
  const startEdit = (l: PlatformLead) => { setEditing(l); setStatus(l.status === "new" ? "contacted" : l.status); setNote(l.note ?? ""); setErr(null); };
  async function save() {
    if (!editing) return;
    setBusy(true); setErr(null);
    try { await act.updateLead(editing.leadId, status, note.trim()); toast({ title: "Request updated" }); setEditing(null); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  }

  return (
    <PlatformShell>
      <PageHeader icon={null} title="Website requests" description="Free trial and demo requests from the website form. Create the school straight from a trial request." />
      <FilterPills<Tab>
        className="mt-6"
        label="Request status"
        value={tab}
        onChange={setTab}
        items={[
          { value: "new", label: "New", count: count("new") },
          { value: "contacted", label: "Contacted", count: count("contacted") },
          { value: "converted", label: "Converted", count: count("converted") },
          { value: "closed", label: "Closed", count: count("closed") },
          { value: "all", label: "All", count: count("all") },
        ]}
      />
      <div className="mt-4">
        {rows === undefined ? <LoadingState variant="cards" />
          : rows.length === 0 ? <div className="rounded-[22px] bg-surface p-6 shadow-card"><EmptyState title="No requests here" description={tab === "new" ? "New requests from the website appear here." : "Nothing with this status."} /></div>
            : <ul className="space-y-3">{rows.map((l) => <LeadCard key={l.leadId} l={l} onUpdate={startEdit} />)}</ul>}
      </div>

      {editing && (
        <Modal
          open
          onOpenChange={(o) => { if (!o) setEditing(null); }}
          title={`Update request · ${editing.schoolName}`}
          size="sm"
          footer={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button loading={busy} onClick={save}>Save</Button></>}
        >
          <div className="space-y-4">
            <FormField label="Status">
              <Select value={status} onChange={(e) => setStatus(e.target.value as LeadStatus)}>
                {(Object.keys(STATUS) as LeadStatus[]).map((s) => <option key={s} value={s}>{STATUS[s][0]}</option>)}
              </Select>
            </FormField>
            <FormField label="Note" hint="Only the platform team sees this."><Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></FormField>
            {err && <p role="alert" className="rounded-xl bg-blush px-3.5 py-2.5 text-[13px] text-plum">{err}</p>}
          </div>
        </Modal>
      )}
    </PlatformShell>
  );
}
