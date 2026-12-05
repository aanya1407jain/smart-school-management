"use client";
/**
 * /get-started — the Request a free trial / Book a demo form (MARKETING_SITE.md §7).
 * Sends through useLeadForm() (site-api.ts): the live Convex mutation, or the
 * mock with NEXT_PUBLIC_MOCK_SITE=1. No CAPTCHA: a hidden `website` input is
 * the spam trap and the server rate-limits.
 */
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowRight, CheckCircle2 } from "lucide-react";
import type { ModuleKey } from "@convex/core/modules";
import { Button } from "@/components/ui/button";
import { Checkbox, FormField, Input, Select, Textarea } from "@/components/ui/form";
import { Segmented } from "@/components/ui/segmented";
import { LEAD_ROLES, LeadFormError, STUDENT_BANDS, useLeadForm, usePublicModules, useTrialFacts, type StudentBand } from "./site-api";
import { START_STEPS } from "@/features/landing/more";
import { MarketingShell } from "./marketing-shell";

type Kind = "trial" | "demo";
type Fields = { name: string; role: string; schoolName: string; city: string; state: string; studentBand: StudentBand | ""; phone: string; email: string; message: string; website: string };
const EMPTY: Fields = { name: "", role: "", schoolName: "", city: "", state: "", studentBand: "", phone: "", email: "", message: "", website: "" };

const REQUIRED: [keyof Fields, string][] = [
  ["name", "Enter your name."], ["role", "Choose your role."], ["schoolName", "Enter your school's name."],
  ["city", "Enter the city."], ["state", "Enter the state."], ["studentBand", "Choose the number of students."],
  ["phone", "Enter a mobile number."], ["email", "Enter an email address."],
];

function check(f: Fields): Partial<Record<keyof Fields, string>> {
  const e: Partial<Record<keyof Fields, string>> = {};
  for (const [k, msg] of REQUIRED) if (!f[k].trim()) e[k] = msg;
  if (!e.phone && !/^(\+91|0)?[6-9]\d{9}$/.test(f.phone.replace(/[\s\-()]/g, ""))) e.phone = "Enter a 10-digit Indian mobile number.";
  if (!e.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = "Enter a valid email address.";
  return e;
}

export function GetStartedPage() {
  const params = useSearchParams();
  const router = useRouter();
  const kind: Kind = params.get("kind") === "demo" ? "demo" : "trial";
  const setKind = (k: Kind) => router.replace(`/get-started?kind=${k}`, { scroll: false });
  const trial = useTrialFacts();
  const modules = usePublicModules();
  const { submit } = useLeadForm();

  const [f, setF] = useState<Fields>(EMPTY);
  const [picked, setPicked] = useState<ModuleKey[]>([]);
  const [errors, setErrors] = useState<Partial<Record<keyof Fields, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<Kind | null>(null);

  const set = (k: keyof Fields) => (e: { target: { value: string } }) => {
    setF((x) => ({ ...x, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const found = check(f);
    setErrors(found);
    if (Object.keys(found).length) {
      document.getElementById(`lead-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    setSending(true);
    try {
      await submit({
        kind, name: f.name.trim(), role: f.role, schoolName: f.schoolName.trim(), city: f.city.trim(), state: f.state.trim(),
        studentBand: f.studentBand as StudentBand, phone: f.phone.trim(), email: f.email.trim(),
        modules: picked, message: f.message.trim() || undefined, website: f.website,
      });
      setSent(kind);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      if (err instanceof LeadFormError && err.code === "INVALID_INPUT" && err.field && err.field in EMPTY) {
        setErrors({ [err.field]: err.message });
        document.getElementById(`lead-${err.field}`)?.focus();
      } else {
        setFormError(err instanceof LeadFormError ? err.message : "We couldn't send your request. Please try again.");
      }
    } finally {
      setSending(false);
    }
  }

  const field = (k: keyof Fields) => ({ id: `lead-${k}`, name: k, value: f[k], onChange: set(k) });

  return (
    <MarketingShell>
      <section className="relative overflow-hidden">
        <div aria-hidden className="dot-grid pointer-events-none absolute inset-x-0 top-0 h-[420px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <div className="relative mx-auto grid max-w-[1200px] gap-10 px-5 pb-24 pt-14 sm:px-8 sm:pt-20 lg:grid-cols-[1fr_1.25fr] lg:gap-16 [&>*]:min-w-0">
          <div>
            <h1 className="text-[40px] font-semibold leading-[1.04] tracking-[-0.05em] text-ink sm:text-[52px]">
              {kind === "trial" ? <>Request a free trial<span className="text-marigold">.</span></> : <>Book a demo<span className="text-marigold">.</span></>}
            </h1>
            <p className="mt-4 max-w-[440px] text-[16.5px] leading-relaxed text-ink-muted">
              {kind === "trial"
                ? `Tell us about your school and we'll set it up for you, with ${trial?.trialDays ?? 120} days free.`
                : "Tell us about your school and we'll show you Atrium with the parts you care about."}
            </p>
            <ol className="mt-8 space-y-4">
              {(kind === "trial" ? START_STEPS : [
                ["Send this form", "Tell us what your school needs."],
                ["We call you", "We find a time that suits you."],
                ["See it working", "A walk-through of the modules you picked, with your questions answered."],
              ] as const).map(([t, d], k) => (
                <li key={t} className="flex gap-3">
                  <span className="figures grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-600 text-[13px] font-semibold text-white">{k + 1}</span>
                  <div><p className="text-[14.5px] font-medium text-ink">{t}</p><p className="text-[13.5px] leading-relaxed text-ink-muted">{d}</p></div>
                </li>
              ))}
            </ol>
            <p className="mt-8 text-[13.5px] text-ink-muted">Already using Atrium? <Link href="/login" className="font-medium text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">Sign in</Link></p>
          </div>

          <div className="rounded-[28px] bg-surface p-5 shadow-card sm:p-8">
            {sent ? (
              <div role="status" className="py-10 text-center">
                <CheckCircle2 className="mx-auto h-12 w-12 text-brand-600" />
                <h2 className="mt-4 text-[26px] font-semibold tracking-[-0.03em] text-ink">Thank you, we&apos;ve got your request.</h2>
                <p className="mx-auto mt-3 max-w-[380px] text-[15px] leading-relaxed text-ink-muted">
                  {sent === "trial"
                    ? "We'll contact you to set up your school and send the admin sign-in."
                    : "We'll contact you to find a time for your demo."}
                </p>
                <Link href="/features" className="mt-8 inline-flex items-center gap-1 text-[14px] font-medium text-brand-700 hover:text-brand-800">Meanwhile, see all features <ArrowRight className="icon-nudge h-4 w-4" /></Link>
              </div>
            ) : (
              <form noValidate onSubmit={onSubmit} className="space-y-5">
                <Segmented<Kind> label="What would you like?" value={kind} onChange={setKind} options={[{ value: "trial", label: "Request a free trial" }, { value: "demo", label: "Book a demo" }]} className="w-full" />

                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Your name" required error={errors.name}><Input {...field("name")} autoComplete="name" /></FormField>
                  <FormField label="Role" required error={errors.role}>
                    <Select {...field("role")}><option value="">Choose…</option>{LEAD_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}</Select>
                  </FormField>
                  <FormField label="School name" required error={errors.schoolName} className="sm:col-span-2"><Input {...field("schoolName")} autoComplete="organization" /></FormField>
                  <FormField label="City" required error={errors.city}><Input {...field("city")} autoComplete="address-level2" /></FormField>
                  <FormField label="State" required error={errors.state}><Input {...field("state")} autoComplete="address-level1" /></FormField>
                  <FormField label="Approx. number of students" required error={errors.studentBand} className="sm:col-span-2">
                    <Select {...field("studentBand")}><option value="">Choose…</option>{STUDENT_BANDS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}</Select>
                  </FormField>
                  <FormField label="Mobile number" required error={errors.phone} hint="10-digit Indian mobile"><Input {...field("phone")} type="tel" inputMode="tel" autoComplete="tel" /></FormField>
                  <FormField label="Email" required error={errors.email}><Input {...field("email")} type="email" autoComplete="email" /></FormField>
                </div>

                <fieldset>
                  <legend className="text-[13px] font-medium text-ink-soft">Modules you&apos;re interested in <span className="font-normal text-ink-muted">(optional)</span></legend>
                  <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                    {(modules ?? []).map((m) => (
                      <Checkbox key={m.key} label={m.label} checked={picked.includes(m.key)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, m.key] : p.filter((x) => x !== m.key)))} />
                    ))}
                  </div>
                </fieldset>

                <FormField label="Message (optional)" error={errors.message}><Textarea {...field("message")} rows={3} /></FormField>

                {/* Spam trap: hidden from people and screen readers; bots fill it in. */}
                <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
                  <label htmlFor="lead-website">Website</label>
                  <input id="lead-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} />
                </div>

                {formError && (
                  <p role="alert" className="flex items-start gap-2 rounded-xl bg-blush px-3.5 py-3 text-[14px] text-plum"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{formError}</p>
                )}

                <Button type="submit" size="lg" loading={sending} className="w-full">
                  {kind === "trial" ? "Send trial request" : "Request a demo"}
                </Button>
                <p className="text-center text-[12.5px] text-ink-muted">We use these details only to contact you about Atrium.</p>
              </form>
            )}
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
