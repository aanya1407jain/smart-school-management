"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Lock, Save, ShieldCheck } from "lucide-react";
import { services } from "@/lib/services";
import { useQuery } from "@/lib/hooks/use-query";
import { useMutation } from "@/lib/hooks/use-mutation";
import { SET_PASSWORD_ROUTE, useActiveStudentId, useSession } from "@/features/auth/session-provider";
import { Avatar, Badge, Button, Card, CardHeader, FormField, Input, PageHeader, QueryView, useToast } from "@/components/ui";
import { ROLE_LABELS } from "@/lib/permissions";
import { TeacherProfileView } from "@/features/teachers/teacher-profile";
import { StudentProfileView } from "@/features/students/student-profile";

export function ProfilePage() {
  const { user, viewer } = useSession();
  const studentId = useActiveStudentId();
  const q = useQuery(() => services.school.getMyProfile(studentId ?? undefined), [studentId]);
  if (!user) return null;
  return (
    <div className="space-y-6">
      <PageHeader title="Profile" description="Your account details and password." />
      <QueryView query={q}>
        {(p) => (
          <AccountCard displayName={p.displayName} loginId={viewer?.loginId ?? "—"} email={p.email} phone={p.phone} roleLabel={p.title ?? ROLE_LABELS[p.role]} canRename={p.role === "admin"} />
        )}
      </QueryView>
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-paper-soft p-2 text-sapphire">
            <Lock className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-sapphire">Password & Security</h3>
            <p className="mt-1 text-[13px] text-ink-muted">
              {user.role === "admin"
                ? "You can change your password any time with your current one. Forgot it? Another School Admin can issue a one-time reset."
                : "Your password is set by your school. If you forget it, ask your School Admin to reset it."}
            </p>
            {user.role === "admin" && <Link href={SET_PASSWORD_ROUTE} className="mt-2 inline-block text-[13px] font-medium text-lagoon hover:text-sapphire">Change your password</Link>}
          </div>
        </div>
      </Card>
      {user.role === "teacher" && user.teacherId && <TeacherProfileView teacherId={user.teacherId} self />}
      {user.role === "student" && studentId && (
        <div>
          <h2 className="mb-3 text-lg font-semibold text-sapphire">My school record</h2>
          <StudentProfileView studentId={studentId} />
        </div>
      )}
    </div>
  );
}

function AccountCard({ displayName, loginId, email, phone, roleLabel, canRename }: { displayName: string; loginId: string; email: string; phone: string; roleLabel: string; canRename: boolean }) {
  const { toast } = useToast();
  const [form, setForm] = useState({ displayName, phone });
  useEffect(() => setForm({ displayName, phone }), [displayName, phone]);
  const m = useMutation(services.school.updateMyContact);
  return (
    <Card>
      <CardHeader title="Account" description="Profile photo upload will be available once file storage is connected." />
      <div className="space-y-5 p-5">
        <div className="flex items-center gap-4">
          <Avatar name={displayName} size="xl" />
          <div>
            <p className="text-lg font-semibold text-sapphire">{displayName}</p>
            <p className="font-mono text-sm text-ink-muted">{loginId}</p>
            <Badge tone="teal" className="mt-1.5"><ShieldCheck className="h-3 w-3" /> {roleLabel}</Badge>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="Display name" hint={canRename ? undefined : "Managed by the school office."} error={m.fieldErrors.displayName}><Input value={form.displayName} disabled={!canRename} onChange={(e) => setForm({ ...form, displayName: e.target.value })} /></FormField>
          <FormField label="Phone" error={m.fieldErrors.phone}><Input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></FormField>
          <FormField label="Login ID" hint="Issued by your school. Contact the office to change it." className="sm:col-span-2"><Input value={loginId} disabled className="font-mono" /></FormField>
          <FormField label="Contact email" hint="Contact the office to change it." className="sm:col-span-2"><Input value={email} disabled /></FormField>
        </div>
        <div className="flex justify-end"><Button loading={m.isPending} onClick={async () => { if (await m.mutate(form)) toast({ title: "Profile updated" }); }}><Save className="h-4 w-4" /> Save</Button></div>
      </div>
    </Card>
  );
}