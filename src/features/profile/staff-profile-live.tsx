"use client";
/**
 * LIVE profile for administrators and teachers (profile.mine / updateMine):
 * account details (admins change their own password at /set-password; teachers keep the issued one), and — for teachers — their own record,
 * current-year duties, and module sections contributed by the build (Attendance:
 * leave applications). Editable fields follow the server rules: an administrator
 * can rename themself, a teacher can update their own phone number.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, Calculator, IdCard, KeyRound, Lock, Save, ShieldCheck, UserRound } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@convex/_generated/api";
import { useSchoolMutation, useSchoolQuery } from "@/lib/convex/membership";
import { errorMessage } from "@/lib/convex/errors";
import { Badge, Button, FormField, Input, LoadingState, useToast } from "@/components/ui";
import { InfoTile, ProfileHero, ProfilePanel, type ProfileFact } from "./profile-hero";
import { ProfileWorkspace } from "./profile-workspace";
import { formatDate } from "@/lib/utils/dates";
import { SET_PASSWORD_ROUTE, useSession } from "@/features/auth/session-provider";
import { contributionsTo } from "@/lib/contributions";

export function LiveStaffProfile() {
  const p = useSchoolQuery(api.profile.mine, {});
  // Module sections (Attendance: leave applications) are contributed when shipped and enabled.
  const { hasModule, user } = useSession();
  const parts = contributionsTo("staffProfile", hasModule);
  if (p === undefined) return <LoadingState />;
  const isAdmin = user?.role === "admin";
  const t = p.teacher;
  const facts: ProfileFact[] = t
    ? [
        { label: "Employee ID", value: <span className="font-mono">{t.employeeId || "—"}</span> },
        { label: "Designation", value: <span className="capitalize">{t.designation || "—"}</span> },
        { label: "Joined", value: t.joiningDate ? formatDate(t.joiningDate) : "—" },
        { label: "Class teacher of", value: p.duties?.classTeacherOf.length ? p.duties.classTeacherOf.join(", ") : "—" },
      ]
    : [
        { label: "Role", value: p.role === "admin" ? "School Admin" : "Teacher" },
        { label: "School", value: p.school },
        { label: "Password", value: isAdmin ? "Set by you" : "Set by your school" },
      ];
  return (
    <div className="mx-auto max-w-5xl space-y-5" data-testid="live-staff-profile">
      <ProfileHero
        name={p.displayName}
        loginId={p.loginId}
        chips={<>
          <Badge tone="teal"><ShieldCheck className="h-3 w-3" /> {p.role === "admin" ? "Administrator" : "Teacher"}</Badge>
          {p.accountantOnly && <Badge tone="lavender"><Calculator className="h-3 w-3" /> Accountant only</Badge>}
          <Badge tone="neutral">{p.school}</Badge>
        </>}
        facts={facts}
        actions={isAdmin ? <Link href={SET_PASSWORD_ROUTE} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white/15 px-3 text-[13px] font-medium text-white ring-1 ring-inset ring-white/20 backdrop-blur transition-colors hover:bg-white/25"><KeyRound className="h-4 w-4" aria-hidden /> Change password</Link> : undefined}
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.15fr_1fr]">
        <AccountCard p={p} />
        {!t && (
          <ProfilePanel title="Sign-in & security" description="How your account is protected." icon={<Lock className="h-4 w-4" />}>
            <ul className="space-y-2.5">
              <SecurityRow ok title="Login ID issued by the school" text={<>Yours is <span className="font-mono font-medium text-ink">{p.loginId ?? "—"}</span></>} />
              <SecurityRow ok title={isAdmin ? "You set your own password" : "Password set by your school"} text={isAdmin ? "Change it any time. Another School Admin can issue a one-time reset if you forget it." : "If you forget it, ask your School Admin to reset it."} />
              <SecurityRow ok title="Every change is recorded" text="Edits to school records are kept in the audit log." />
            </ul>
            {isAdmin && <Link href={SET_PASSWORD_ROUTE} className="mt-4 inline-flex h-10 items-center gap-2 rounded-xl bg-brand-600 px-4 text-[14px] font-medium text-white shadow-button transition-colors hover:bg-brand-700"><KeyRound className="h-4 w-4" aria-hidden /> Change password</Link>}
          </ProfilePanel>
        )}
        {t && (
          <ProfilePanel title="This year's duties" description="From the timetable and class setup." icon={<BookOpen className="h-4 w-4" />}>
            <p className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-ink-muted">Class teacher of</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {p.duties?.classTeacherOf.length ? p.duties.classTeacherOf.map((c) => <span key={c} className="rounded-lg bg-brand-600 px-2.5 py-1 text-[13px] font-semibold text-white shadow-button">{c}</span>) : <span className="text-[13.5px] text-ink-muted">Not a class teacher this year</span>}
            </div>
            <p className="mt-5 text-[11.5px] font-medium uppercase tracking-[0.06em] text-ink-muted">Subjects</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {p.duties?.subjects.length ? p.duties.subjects.map((x) => <span key={x} className="rounded-lg bg-brand-50 px-2.5 py-1 text-[13px] font-medium text-brand-700 ring-1 ring-inset ring-brand-500/15">{x}</span>) : <span className="text-[13.5px] text-ink-muted">No subjects assigned</span>}
            </div>
          </ProfilePanel>
        )}
      </div>
      {t && (
        <ProfilePanel title="Staff record" description="Kept by the school office." icon={<IdCard className="h-4 w-4" />}>
          <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <InfoTile label="Employee ID" value={t.employeeId || "—"} mono />
            <InfoTile label="Designation" value={<span className="capitalize">{t.designation || "—"}</span>} />
            <InfoTile label="Qualification" value={t.qualification || "—"} />
            <InfoTile label="Joined" value={t.joiningDate ? formatDate(t.joiningDate) : "—"} />
            <InfoTile label="Contact email" value={t.email || "—"} />
            <InfoTile label="Status" value={<span className="capitalize">{t.status.replace("_", " ")}</span>} />
          </dl>
        </ProfilePanel>
      )}
      <ProfileWorkspace />
      {t && <p className="flex items-center gap-2 px-1 text-[12.5px] text-ink-muted"><Lock className="h-3.5 w-3.5" aria-hidden />{isAdmin
        ? "You can change your password any time. If you forget it, another School Admin can issue a one-time reset."
        : "Your password is set by your school. If you forget it, ask your School Admin to reset it."}</p>}
      {t && parts.map((c, i) => <c.Section key={i} />)}
    </div>
  );
}

function SecurityRow({ ok, title, text }: { ok: boolean; title: string; text: React.ReactNode }) {
  return (
    <li className="flex gap-3 rounded-xl bg-bg px-3.5 py-3">
      <span className={ok ? "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-brand-600 text-white" : "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-marigold text-ink"}><ShieldCheck className="h-3 w-3" aria-hidden /></span>
      <span><span className="block text-[13.5px] font-semibold text-ink">{title}</span><span className="block text-[12.5px] leading-relaxed text-ink-muted">{text}</span></span>
    </li>
  );
}

function AccountCard({ p }: { p: FunctionReturnType<typeof api.profile.mine> }) {
  const { toast } = useToast();
  const update = useSchoolMutation(api.profile.updateMine);
  const [name, setName] = useState(p.displayName);
  const [phone, setPhone] = useState(p.teacher?.phone ?? "");
  useEffect(() => { setName(p.displayName); setPhone(p.teacher?.phone ?? ""); }, [p.displayName, p.teacher?.phone]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = (p.canRename && name !== p.displayName) || (p.canEditPhone && phone !== (p.teacher?.phone ?? ""));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await update({ ...(p.canRename && name !== p.displayName ? { displayName: name } : {}), ...(p.canEditPhone && phone !== (p.teacher?.phone ?? "") ? { phone } : {}) });
      toast({ title: "Profile updated" });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <ProfilePanel title="Account details" description={p.canRename || p.canEditPhone ? "Update what you're allowed to change." : "Managed by the school office."} icon={<UserRound className="h-4 w-4" />}>
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Display name" hint={p.canRename ? undefined : "Managed by the school office."}><Input value={name} disabled={!p.canRename} onChange={(e) => setName(e.target.value)} maxLength={120} /></FormField>
          {p.canEditPhone && <FormField label="Phone"><Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} /></FormField>}
          <FormField label="Login ID" hint="Issued by your school. Contact the office to change it." className="sm:col-span-2"><Input value={p.loginId ?? ""} disabled className="font-mono" /></FormField>
        </div>
        {error && <p role="alert" className="text-[13px] text-plum">{error}</p>}
        {(p.canRename || p.canEditPhone) && <div className="flex justify-end"><Button loading={busy} disabled={!dirty} onClick={save}><Save className="h-4 w-4" /> Save</Button></div>}
      </div>
    </ProfilePanel>
  );
}
