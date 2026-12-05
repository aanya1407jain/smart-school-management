"use client";
/**
 * /platform/schools/new — create a school (optionally from a website request,
 * ?lead=<leadId>), then show the admin's one-time sign-in exactly once.
 */
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, AlertTriangle, ArrowLeft, Check, Copy } from "lucide-react";
import type { Id } from "@convex/_generated/dataModel";
import { MODULE_KEYS, MODULES, type ModuleKey } from "@convex/core/modules";
import { TRIAL_DEFAULT_DAYS } from "@convex/model/schoolLifecycle";
import { Button, buttonClass } from "@/components/ui/button";
import { Checkbox, FormField, Input } from "@/components/ui/form";
import { PageHeader } from "@/components/ui/page-header";
import { Segmented } from "@/components/ui/segmented";
import { usePlatformActions, usePlatformLeads, type CreateSchoolResult } from "../platform-api";
import { PlatformShell, errorText } from "./shell";

type Fields = { name: string; code: string; city: string; state: string; board: string; adminName: string; adminEmail: string; adminPhone: string; trialDays: string };
const EMPTY: Fields = { name: "", code: "", city: "", state: "", board: "", adminName: "", adminEmail: "", adminPhone: "", trialDays: String(TRIAL_DEFAULT_DAYS) };
const CODE_RE = /^[A-Z][A-Z0-9]{2,9}$/;

/** A starting school code from the name: initials or first word, letters/digits only. */
function suggestCode(name: string) {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const first = words[0].replace(/^[0-9]+/, "");
  return (first.length >= 3 ? first : words.map((w) => w[0]).join("")).slice(0, 10);
}

function CopyRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <div className="flex items-center gap-3 rounded-xl bg-bg px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[12px] text-ink-muted">{label}</p>
        <p className={mono ? "break-all font-mono text-[16px] font-semibold text-ink" : "text-[15px] font-semibold text-ink"}>{value}</p>
      </div>
      <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); } catch { /* clipboard blocked */ } }}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-surface px-3 text-[13px] font-medium text-ink-soft shadow-card hover:text-ink" aria-label={`Copy ${label}`}>
        {done ? <><Check className="h-4 w-4 text-pd-ok" />Copied</> : <><Copy className="h-4 w-4" />Copy</>}
      </button>
    </div>
  );
}

export function PlatformCreateSchool() {
  const params = useSearchParams();
  const leadId = params.get("lead");
  const leads = usePlatformLeads();
  const lead = leadId ? leads?.find((l) => l.leadId === leadId) : undefined;
  const act = usePlatformActions();

  const [f, setF] = useState<Fields>(EMPTY);
  const [codeTouched, setCodeTouched] = useState(false);
  const [modules, setModules] = useState<ModuleKey[]>([...MODULE_KEYS]);
  const [plan, setPlan] = useState<"trial" | "paid">("trial");
  const [errors, setErrors] = useState<Partial<Record<keyof Fields | "modules", string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<(CreateSchoolResult & { name: string }) | null>(null);

  // Prefill once from the website request.
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (!lead || prefilled) return;
    setPrefilled(true);
    setF((x) => ({ ...x, name: lead.schoolName, code: suggestCode(lead.schoolName), city: lead.city, state: lead.state, adminName: lead.name, adminEmail: lead.email, adminPhone: lead.phone }));
    if (lead.modules.length) setModules(lead.modules as ModuleKey[]);
    setPlan(lead.kind === "trial" ? "trial" : "paid");
  }, [lead, prefilled]);

  const set = (k: keyof Fields) => (e: { target: { value: string } }) => {
    let v = e.target.value;
    if (k === "code") { v = v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10); setCodeTouched(true); }
    setF((x) => ({ ...x, [k]: v, ...(k === "name" && !codeTouched ? { code: suggestCode(v) } : {}) }));
    setErrors((x) => ({ ...x, [k]: undefined }));
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const er: typeof errors = {};
    if (!f.name.trim()) er.name = "Enter the school's name.";
    if (!CODE_RE.test(f.code)) er.code = "3–10 letters or digits, starting with a letter.";
    if (!f.city.trim()) er.city = "Enter the city.";
    if (!f.state.trim()) er.state = "Enter the state.";
    if (!f.adminName.trim()) er.adminName = "Enter the administrator's name.";
    if (f.adminEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.adminEmail.trim())) er.adminEmail = "Enter a valid email address.";
    if (!modules.length) er.modules = "Choose at least one module.";
    const days = Number(f.trialDays);
    if (plan === "trial" && (!Number.isInteger(days) || days < 1 || days > 365)) er.trialDays = "1–365 days.";
    setErrors(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const r = await act.createSchool({
        name: f.name.trim(), code: f.code, city: f.city.trim(), state: f.state.trim(),
        ...(f.board.trim() ? { board: f.board.trim() } : {}),
        adminName: f.adminName.trim(),
        ...(f.adminEmail.trim() ? { adminEmail: f.adminEmail.trim() } : {}),
        ...(f.adminPhone.trim() ? { adminPhone: f.adminPhone.trim() } : {}),
        modules, plan, ...(plan === "trial" ? { trialDays: days } : {}),
        ...(lead ? { leadId: lead.leadId as Id<"leads"> } : {}),
      });
      setCreated({ ...r, name: f.name.trim() });
      window.scrollTo({ top: 0 });
    } catch (err) {
      const fields = (err as { data?: { fields?: Record<string, string> } }).data?.fields;
      if (fields?.code) setErrors({ code: fields.code === "Taken" ? "Another school already uses this code." : errorText(err) });
      else setFormError(errorText(err));
    } finally { setBusy(false); }
  }

  if (created) {
    return (
      <PlatformShell>
        <div className="mx-auto max-w-[620px] rounded-[24px] bg-surface p-6 shadow-card sm:p-8">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-pd-ok-soft text-pd-ok"><Check className="h-6 w-6" /></span>
          <h1 className="mt-4 text-[26px] font-semibold tracking-[-0.03em] text-ink">{created.name} is ready</h1>
          <p className="mt-1 text-[14.5px] text-ink-muted">Send these to the school&apos;s administrator. They sign in on the school page and must set their own password.</p>
          <div className="mt-5 flex items-start gap-2.5 rounded-xl bg-pd-warning-soft px-4 py-3 text-[13.5px] text-pd-warning"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />The temporary password is shown only now. Copy it before you leave this page.</div>
          <div className="mt-5 space-y-2">
            <CopyRow label="School code" value={created.schoolCode} />
            <CopyRow label="Admin Login ID" value={created.adminLoginId} />
            <CopyRow label="Temporary password" value={created.temporaryPassword} />
          </div>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row">
            <Link href={`/platform/schools/${created.schoolId}`} className={buttonClass("primary", "md", "flex-1")}>Open the school</Link>
            <Link href="/platform/schools" className={buttonClass("outline", "md", "flex-1")}>Back to schools</Link>
          </div>
        </div>
      </PlatformShell>
    );
  }

  const field = (k: keyof Fields) => ({ value: f[k], onChange: set(k) });
  return (
    <PlatformShell>
      <Link href={lead ? "/platform/requests" : "/platform/schools"} className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-ink-muted hover:text-ink"><ArrowLeft className="h-4 w-4" />{lead ? "Website requests" : "Schools"}</Link>
      <PageHeader className="mt-3" icon={null} title="Create school" description={lead ? <>From the website request by <span className="font-medium text-ink">{lead.name}</span>, {lead.schoolName}. It will be marked converted.</> : "Sets up the school, its code and the first administrator account."} />
      <form noValidate onSubmit={onSubmit} className="mt-6 grid gap-4 lg:grid-cols-[1fr_360px] [&>*]:min-w-0">
        <div className="space-y-4">
          <section className="rounded-[22px] bg-surface p-5 shadow-card sm:p-6">
            <h2 className="text-[15px] font-semibold text-ink">School</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <FormField label="School name" required error={errors.name} className="sm:col-span-2"><Input {...field("name")} /></FormField>
              <FormField label="School code" required error={errors.code} hint="People type this when they sign in. Can't be changed later."><Input {...field("code")} className="font-mono uppercase tracking-[0.08em]" autoCapitalize="characters" spellCheck={false} /></FormField>
              <FormField label="Board" hint="Optional, e.g. CBSE"><Input {...field("board")} /></FormField>
              <FormField label="City" required error={errors.city}><Input {...field("city")} /></FormField>
              <FormField label="State" required error={errors.state}><Input {...field("state")} /></FormField>
            </div>
          </section>
          <section className="rounded-[22px] bg-surface p-5 shadow-card sm:p-6">
            <h2 className="text-[15px] font-semibold text-ink">First administrator</h2>
            <p className="mt-0.5 text-[13px] text-ink-muted">Gets Login ID ADMIN-001 and a temporary password.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <FormField label="Name" required error={errors.adminName} className="sm:col-span-2"><Input {...field("adminName")} /></FormField>
              <FormField label="Email" error={errors.adminEmail}><Input type="email" {...field("adminEmail")} /></FormField>
              <FormField label="Mobile"><Input type="tel" {...field("adminPhone")} /></FormField>
            </div>
          </section>
        </div>
        <div className="space-y-4">
          <section className="rounded-[22px] bg-surface p-5 shadow-card sm:p-6">
            <h2 className="text-[15px] font-semibold text-ink">Plan</h2>
            <Segmented<"trial" | "paid"> label="Plan" value={plan} onChange={setPlan} options={[{ value: "trial", label: "Free trial" }, { value: "paid", label: "Paid" }]} className="mt-3 w-full" />
            {plan === "trial" && <FormField label="Trial length (days)" error={errors.trialDays} className="mt-4"><Input type="number" inputMode="numeric" min={1} max={365} {...field("trialDays")} /></FormField>}
          </section>
          <section className="rounded-[22px] bg-surface p-5 shadow-card sm:p-6">
            <h2 className="text-[15px] font-semibold text-ink">Modules</h2>
            <div className="mt-3 space-y-2.5">
              {MODULE_KEYS.map((k) => (
                <Checkbox key={k} label={MODULES[k].label} checked={modules.includes(k)} onChange={(e) => { setModules((m) => (e.target.checked ? [...m, k] : m.filter((x) => x !== k))); setErrors((x) => ({ ...x, modules: undefined })); }} />
              ))}
            </div>
            {errors.modules && <p role="alert" className="mt-2 text-[12.5px] font-medium text-plum">{errors.modules}</p>}
          </section>
          {formError && <div role="alert" className="flex items-start gap-2.5 rounded-xl bg-blush px-3.5 py-3 text-[13px] text-plum ring-1 ring-inset ring-plum/15"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{formError}</div>}
          <Button type="submit" size="lg" className="w-full" loading={busy}>Create school</Button>
        </div>
      </form>
    </PlatformShell>
  );
}
