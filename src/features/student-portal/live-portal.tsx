"use client";
/**
 * The LIVE student portal — for student accounts created by the school (session `dataSource === "live"`). Every value on these screens comes
 * from Convex for the student the SERVER links to the signed-in membership
 * (convex/studentPortal.ts, notifications.*; module cards are contributed by their modules).
 * Nothing here reads the in-browser demo data, and nothing is invented: when a
 * record or module is missing the page says so.
 */
import { type ReactNode } from "react";
import Link from "next/link";
import { FileText, IdCard, Lock, Megaphone, School, ShieldCheck, UsersRound } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useSchoolQuery } from "@/lib/convex/membership";
import { useActiveStudentId, useSession } from "@/features/auth/session-provider";
import { Avatar, Badge, Card, CardBody, CardHeader, EmptyState, FormField, Input, LoadingState, PageHeader, StatusBadge } from "@/components/ui";
import { AskHero } from "@/components/command/ask-hero";
import { NoticeListItem } from "@/features/notices/notice-list-item";
import { InfoTile, ProfilePanel } from "@/features/profile/profile-hero";
import { ROLE_LABELS } from "@/lib/permissions";
import { formatDate, formatLongDate, greeting, todayISO } from "@/lib/utils/dates";
import { LiveEventsPanel } from "@/features/notices/events-live";
import { LiveCertificatesList, LiveNoticesList } from "./live-records";

export { PortalPage, LiveAware, LiveBoundary } from "@/features/live/portal";
import { LiveBoundary } from "@/features/live/portal";
import { contributionsTo } from "@/lib/contributions";

// ------------------------------------------------------------------ data
export function useMyProfile() {
  const studentId = useActiveStudentId();
  return useSchoolQuery(api.studentPortal.myProfile, studentId ? { studentId: studentId as Id<"students"> } : {});
}
type Profile = NonNullable<ReturnType<typeof useMyProfile>>;
type OkProfile = Extract<Profile, { state: "ok" }>;

export function MissingRecord() {
  const { viewer } = useSession();
  return (
    <Card className="mx-auto mt-6 max-w-xl" data-testid="student-record-missing">
      <EmptyState
        icon={<IdCard className="h-6 w-6" />}
        title="Your student record isn't linked to this account"
        description={<>Your sign-in works, but {viewer?.school.name ?? "the school"} has not linked this account (Login ID <span className="font-mono font-semibold">{viewer?.loginId ?? "—"}</span>) to a student record. Please contact the school office and quote your Login ID.</>}
        action={<Link href="/account" className="inline-flex h-10 items-center rounded-xl border border-line bg-white px-4 text-sm font-medium text-ink hover:bg-alabaster">My account</Link>}
      />
    </Card>
  );
}

export function EnrollmentNotice({ p }: { p: OkProfile }) {
  if (p.enrollmentState === "active") return null;
  const text = p.enrollmentState === "no_current_year"
    ? "The school has not set its current academic year yet, so your class and section can't be shown."
    : p.enrollmentState === "missing"
      ? `You are not enrolled in a class for ${p.academicYear?.name ?? "the current academic year"}. Please contact the school office.`
      : `Your enrollment for ${p.academicYear?.name ?? "this year"} is ${p.enrollment?.status ?? "not active"}${p.enrollment?.endDate ? ` (since ${formatDate(p.enrollment.endDate)})` : ""}. Please contact the school office if this is unexpected.`;
  return <div role="status" data-testid="enrollment-notice" className="mb-5 rounded-xl border border-blush bg-blush/30 px-4 py-3 text-[13px] text-plum">{text}</div>;
}

const classLabel = (p: OkProfile) => p.enrollment?.sectionDisplayName ?? (p.enrollment?.className ? `${p.enrollment.className}${p.enrollment.sectionName ? `-${p.enrollment.sectionName}` : ""}` : "—");


// ------------------------------------------------------------------ dashboard
/**
 * The student's dashboard, in the same layout as the demo: greeting, a row of
 * figures, today's timetable and notices on the left, homework and exams on the
 * right. Each module contributes its own parts (studentDashboard), so a school
 * without a module simply does not see that part.
 */
export function LiveStudentDashboard() {
  const p = useMyProfile();
  const { hasModule } = useSession();
  const parts = contributionsTo("studentDashboard", hasModule);
  if (p === undefined) return <LoadingState variant="page" label="Loading your dashboard" />;
  if (p.state === "no_student_record") return <MissingRecord />;
  const slot = { studentId: p.student.studentId, active: !!(p.academicYear && p.enrollment && p.enrollment.status === "active") };
  const tiles = parts.filter((c) => c.Tile);
  const mains = parts.filter((c) => c.Main);
  const sides = parts.filter((c) => c.Side);
  const notices = hasModule("administration");
  const subtitle = [
    formatLongDate(todayISO()),
    p.enrollment ? `Class ${classLabel(p)}` : null,
    p.enrollment?.rollNo ? `Roll ${p.enrollment.rollNo}` : null,
    p.enrollment?.classTeacher ? `Class teacher ${p.enrollment.classTeacher}` : null,
  ].filter(Boolean).join(" · ");
  return (
    <div className="rise space-y-5" data-testid="live-student-dashboard">
      <AskHero title={`${greeting()}, ${p.student.firstName}`} subtitle={subtitle} />
      <EnrollmentNotice p={p} />
      {tiles.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {tiles.map((c, i) => { const Tile = c.Tile!; return <Tile key={i} {...slot} />; })}
        </div>
      )}
      {(mains.length > 0 || sides.length > 0 || notices) && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            {mains.map((c, i) => { const Main = c.Main!; return <Main key={i} {...slot} />; })}
            {notices && <DashboardNotices />}
          </div>
          <div className="space-y-4">
            {sides.map((c, i) => { const Side = c.Side!; return <Side key={i} {...slot} />; })}
            <RecordCard p={p} />
          </div>
        </div>
      )}
    </div>
  );
}

function DashboardNotices() {
  const n = useSchoolQuery(api.studentPortal.myNotices, { ...usePortalArgs(), today: todayISO() });
  const rows = n?.state === "ok" ? n.notices.slice(0, 4) : [];
  return (
    <Card>
      <CardHeader title="Latest notices" icon={<Megaphone className="h-4 w-4" />} action={<Link href="/student/notices" className="text-[13px] font-medium text-lagoon hover:underline">All notices</Link>} />
      <ul className="divide-y divide-line/60 px-5 pb-3 pt-1">
        {n !== undefined && rows.length === 0 && <EmptyState title="No notices yet" className="py-6" />}
        {rows.map((x) => (
          <NoticeListItem
            key={x.noticeId}
            compact
            notice={{ id: x.noticeId, title: x.title, body: x.body, type: x.type, priority: x.priority, publishDate: x.publishDate, eventDate: x.eventDate, status: "published", audience: { scope: "school" }, createdBy: "", audienceLabel: "School" }}
          />
        ))}
      </ul>
    </Card>
  );
}

/** Scholar number, enrollment and a link to the full profile. */
function RecordCard({ p }: { p: OkProfile }) {
  return (
    <Card>
      <CardHeader title="My school record" icon={<IdCard className="h-4 w-4" />} action={<Link href="/student/profile" className="text-[13px] font-medium text-lagoon hover:underline">Profile</Link>} />
      <CardBody>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <Field label="Class" value={<span data-testid="dash-class">{classLabel(p)}</span>} />
          <Field label="Roll number" value={<span data-testid="dash-roll">{p.enrollment?.rollNo ?? "—"}</span>} />
          <Field label="Scholar number" value={p.student.scholarNo ?? "—"} testId="dash-scholar" />
          <Field label="Academic year" value={p.academicYear?.name ?? "Not set"} testId="dash-year" />
        </dl>
      </CardBody>
    </Card>
  );
}

function Field({ label, value, testId }: { label: string; value: ReactNode; testId?: string }) {
  return (
    <div>
      <dt className="text-[12px] font-medium uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-0.5 font-medium text-ink" data-testid={testId}>{value ?? "—"}</dd>
    </div>
  );
}

// ------------------------------------------------------------------ profile
export function LiveStudentProfile() {
  const p = useMyProfile();
  const { viewer } = useSession();
  if (p === undefined) return <LoadingState variant="page" label="Loading your profile" />;
  const name = p.state === "ok" ? p.student.name : viewer?.displayName ?? "Student";
  const loginId = viewer?.loginId ?? "—";
  return (
    <div className="space-y-6" data-testid="live-student-profile">
      <PageHeader title="Profile" description="Your account details and password." />
      <Card>
        <CardHeader title="Account" description="Your details are kept by the school office. Ask them to correct anything." />
        <div className="space-y-5 p-5">
          <div className="flex items-center gap-4">
            <Avatar name={name} size="xl" />
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold text-sapphire">{name}</p>
              <p className="font-mono text-sm text-ink-muted" data-testid="profile-login-id">{loginId}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge tone="teal"><ShieldCheck className="h-3 w-3" /> {ROLE_LABELS.student}</Badge>
                {viewer?.school.name && <Badge tone="neutral">{viewer.school.name}</Badge>}
                {p.state === "ok" && <StatusBadge status={p.student.status} />}
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField label="Display name" hint="Managed by the school office."><Input value={name} disabled /></FormField>
            <FormField label="Phone" hint="Contact the office to change it."><Input value={p.state === "ok" ? p.student.phone ?? "" : ""} placeholder="Not recorded" disabled /></FormField>
            <FormField label="Login ID" hint="Issued by your school. Contact the office to change it." className="sm:col-span-2"><Input value={loginId} disabled className="font-mono" /></FormField>
            <FormField label="Contact email" hint="Contact the office to change it." className="sm:col-span-2"><Input value={p.state === "ok" ? p.student.email ?? "" : ""} placeholder="Not recorded" disabled /></FormField>
          </div>
        </div>
      </Card>
      <Card className="p-5">
        <div className="flex items-start gap-3">
          <div className="rounded-lg bg-paper-soft p-2 text-sapphire"><Lock className="h-4 w-4" /></div>
          <div>
            <h3 className="text-sm font-semibold text-sapphire">Password & Security</h3>
            <p className="mt-1 text-[13px] text-ink-muted">Your password is set by your school. If you forget it, ask your School Admin to reset it.</p>
          </div>
        </div>
      </Card>
      {p.state === "no_student_record" ? <MissingRecord /> : (
        <div>
          <h2 className="mb-3 text-lg font-semibold text-sapphire">My school record</h2>
          <div className="space-y-5"><StudentRecord p={p} /></div>
        </div>
      )}
    </div>
  );
}

function StudentRecord({ p }: { p: OkProfile }) {
  // Student documents belong to Student Management: the section (and its query) only runs when the school has it.
  const { hasModule } = useSession();
  const s = p.student;
  const g = s.gender ? s.gender.charAt(0).toUpperCase() + s.gender.slice(1) : null;
  return (
    <>
      <EnrollmentNotice p={p} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
        <ProfilePanel title="Personal details" description="Kept by the school office. Ask them to correct anything." icon={<IdCard className="h-4 w-4" />}>
          <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <InfoTile label="First name" value={s.firstName} />
            <InfoTile label="Last name" value={s.lastName} />
            <InfoTile label="Scholar number" value={s.scholarNo ?? "—"} testId="profile-scholar" />
            <InfoTile label="Admission date" value={s.admissionDate ? formatDate(s.admissionDate) : "—"} />
            <InfoTile label="Date of birth" value={s.dateOfBirth ? formatDate(s.dateOfBirth) : "—"} />
            <InfoTile label="Gender" value={g ?? "—"} />
            <InfoTile label="Blood group" value={s.bloodGroup ?? "—"} />
            <InfoTile label="Phone" value={s.phone ?? "—"} />
            <div className="sm:col-span-2"><InfoTile label="Email" value={s.email ?? "—"} /></div>
            <div className="sm:col-span-2"><InfoTile label="Address" value={s.address ?? "—"} /></div>
          </dl>
        </ProfilePanel>
        <div className="space-y-5">
          <ProfilePanel title="Class & enrollment" icon={<School className="h-4 w-4" />}>
            <dl className="grid grid-cols-2 gap-2.5">
              <InfoTile label="Academic year" value={p.academicYear?.name ?? "Not set"} testId="profile-year" />
              <InfoTile label="Class" value={p.enrollment?.className ?? "—"} testId="profile-class" />
              <InfoTile label="Section" value={p.enrollment?.sectionName ?? "—"} testId="profile-section" />
              <InfoTile label="Roll number" value={p.enrollment?.rollNo ?? "—"} testId="profile-roll" />
              <InfoTile label="Class teacher" value={p.enrollment?.classTeacher ?? "—"} />
              <InfoTile label="Room" value={p.enrollment?.room ?? "—"} />
              <InfoTile label="Status" value={p.enrollment ? <StatusBadge status={p.enrollment.status} label={p.enrollment.status.charAt(0).toUpperCase() + p.enrollment.status.slice(1)} /> : "Not enrolled"} />
              <InfoTile label="Enrolled since" value={p.enrollment ? formatDate(p.enrollment.startDate) : "—"} />
            </dl>
          </ProfilePanel>
          <ProfilePanel title="Parent contact" icon={<UsersRound className="h-4 w-4" />}>
            {p.parentContacts.length === 0 ? <p className="text-sm text-ink-muted">No parent contact is recorded. The school office can add one.</p> : (
              <ul className="space-y-2">
                {p.parentContacts.map((x, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-xl bg-bg px-3.5 py-2.5">
                    <Avatar name={x.name} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-ink">{x.name} <span className="font-normal text-ink-muted">· {x.relationship}</span>{x.isPrimary && <Badge className="ml-2" tone="teal">Primary</Badge>}</span>
                      <span className="block truncate text-[12.5px] text-ink-muted">{x.phone}{x.email ? ` · ${x.email}` : ""}</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </ProfilePanel>
        </div>
      </div>
      {hasModule("students") && (
        <div id="certificates">
          <ProfilePanel title="Certificates & documents" description="Issued by your school." icon={<FileText className="h-4 w-4" />}>
            <StudentCertificatesSection studentId={p.student.studentId} />
          </ProfilePanel>
        </div>
      )}
    </>
  );
}

function StudentCertificatesSection({ studentId }: { studentId: Id<"students"> }) {
  const data = useSchoolQuery(api.studentPortal.myCertificates, { studentId });
  if (data === undefined) return <p className="text-sm text-ink-muted">Loading documents…</p>;
  if (data.state !== "ok") return <p className="text-sm text-ink-muted">No documents available.</p>;
  return <LiveCertificatesList certificates={data.certificates} />;
}

// ------------------------------------------------------------------ notifications
// ------------------------------------------------------------------ timetable / homework / results / fees / notices
/** The portal query args: the signed-in student's own record (the server re-checks it). */
export function usePortalArgs() {
  const studentId = useActiveStudentId();
  return studentId ? { studentId: studentId as Id<"students"> } : {};
}

export function NotEnrolled({ what }: { what: string }) {
  return <Card className="mx-auto mt-6 max-w-xl"><EmptyState title="Not enrolled in a class" description={`${what} is shown for the class you are enrolled in. You are not actively enrolled in a class this year — please contact the school office.`} /></Card>;
}

export function LiveNotices() {
  const today = todayISO();
  const n = useSchoolQuery(api.studentPortal.myNotices, { ...usePortalArgs(), today });
  if (n === undefined) return <LoadingState variant="table" label="Loading notices" />;
  if (n.state === "no_student_record") return <MissingRecord />;
  return (<div className="mx-auto max-w-4xl"><PageHeader title="Notices" description="Announcements for the whole school, students, and your class." /><LiveEventsPanel /><LiveNoticesList notices={n.notices} /></div>);
}

export function LiveCertificates() {
  // Demo personas carry an in-browser student id ("stu_…"), not a Convex id: let the server resolve
  // the student from the signed-in membership instead (its seeded account is linked to the record).
  const { dataSource } = useSession();
  const portalArgs = usePortalArgs();
  const c = useSchoolQuery(api.studentPortal.myCertificates, dataSource === "live" ? portalArgs : {});
  if (c === undefined) return <LoadingState variant="table" label="Loading certificates" />;
  if (c.state === "no_student_record") return <MissingRecord />;
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="My Certificates & Documents" description="Official verified documents issued by the school office." />
      <LiveCertificatesList certificates={c.certificates} />
    </div>
  );
}
