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
import { Bell, FileText, GraduationCap, Hash, IdCard, Lock, School, UsersRound } from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useSchoolQuery } from "@/lib/convex/membership";
import { useActiveStudentId, useSession } from "@/features/auth/session-provider";
import { Avatar, Badge, Card, CardBody, CardHeader, EmptyState, LoadingState, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { InfoTile, ProfileHero, ProfilePanel } from "@/features/profile/profile-hero";
import { ProfileWorkspace } from "@/features/profile/profile-workspace";
import { ROLE_LABELS, getNavigationForUser } from "@/lib/permissions";
import { formatDate, todayISO } from "@/lib/utils/dates";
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

/** Student-portal pages backed by the school's real records (live mode). */
/** The student's module pages, from the navigation built from the shipped modules' manifests (Core and this page excluded). */
const MY_SCHOOL_SKIP = new Set(["/student/dashboard", "/student/profile", "/student/notifications"]);

// ------------------------------------------------------------------ dashboard
export function LiveStudentDashboard() {
  const p = useMyProfile();
  const { user, hasModule } = useSession();
  const cards = contributionsTo("studentDashboard", hasModule);
  const unread = useSchoolQuery(api.notifications.unreadCount, {});
  if (p === undefined) return <LoadingState variant="page" label="Loading your dashboard" />;
  if (p.state === "no_student_record") return <MissingRecord />;
  return (
    <div data-testid="live-student-dashboard">
      <PageHeader
        eyebrow={p.academicYear ? `Academic year ${p.academicYear.name}` : undefined}
        title={`Welcome, ${p.student.firstName}`}
        description="Your school record, straight from the school office."
      />
      <EnrollmentNotice p={p} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Class & section" value={<span data-testid="dash-class">{classLabel(p)}</span>} icon={<GraduationCap className="h-5 w-5" />} hint={p.enrollment?.classTeacher ? `Class teacher: ${p.enrollment.classTeacher}` : undefined} />
        <StatCard label="Roll number" value={<span data-testid="dash-roll">{p.enrollment?.rollNo ?? "—"}</span>} icon={<Hash className="h-5 w-5" />} tone="sapphire" hint="Assigned alphabetically by the school" />
        {p.state === "ok" && cards.map((c, i) => <c.Card key={i} studentId={p.student.studentId} active={!!(p.academicYear && p.enrollment)} />)}
        <StatCard label="Unread notifications" value={unread ?? "—"} icon={<Bell className="h-5 w-5" />} tone="lavender" href="/student/notifications" />
      </div>
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={self ? "My school record" : "Student record"} icon={<IdCard className="h-4 w-4" />} action={<Link href="/student/profile" className="text-[13px] font-medium text-lagoon hover:underline">View profile</Link>} />
          <CardBody>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              <Field label="Name" value={p.student.name} testId="dash-name" />
              <Field label="Scholar number" value={p.student.scholarNo ?? "—"} testId="dash-scholar" />
              <Field label="Academic year" value={p.academicYear?.name ?? "Not set"} testId="dash-year" />
              <Field label="Enrollment" value={p.enrollment ? <StatusBadge status={p.enrollment.status} label={p.enrollment.status.charAt(0).toUpperCase() + p.enrollment.status.slice(1)} /> : "Not enrolled"} />
            </dl>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="My school" description="Records kept by your school office" />
          <CardBody>
            <ul className="space-y-2 text-sm">
              {getNavigationForUser(user).flatMap((g) => g.items).filter((i) => !MY_SCHOOL_SKIP.has(i.href)).map((m) => <li key={m.href}><Link href={m.href} className="font-medium text-lagoon hover:underline">{m.label}</Link></li>)}
            </ul>
          </CardBody>
        </Card>
      </div>
    </div>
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
  const { viewer, user } = useSession();
  if (p === undefined) return <LoadingState variant="page" label="Loading your profile" />;
  return (
    <div className="mx-auto max-w-5xl space-y-5" data-testid="live-student-profile">
      <ProfileHero
        name={p.state === "ok" ? p.student.name : viewer?.displayName ?? "Student"}
        loginId={viewer?.loginId}
        loginTestId="profile-login-id"
        chips={<>
          <Badge tone="teal"><GraduationCap className="h-3 w-3" /> {ROLE_LABELS.student}</Badge>
          {viewer?.school.name && <Badge tone="neutral">{viewer.school.name}</Badge>}
          {p.state === "ok" && <StatusBadge status={p.student.status} />}
        </>}
        facts={p.state === "ok" ? [
          { label: "Class", value: classLabel(p) },
          { label: "Roll number", value: p.enrollment?.rollNo ?? "—" },
          { label: "Scholar number", value: p.student.scholarNo ?? "—" },
          { label: "Academic year", value: p.academicYear?.name ?? "Not set" },
        ] : undefined}
      />
      {p.state === "no_student_record" ? <MissingRecord /> : <StudentRecord p={p} />}
      <ProfileWorkspace />
      <p className="flex items-center gap-2 px-1 text-[12.5px] text-ink-muted"><Lock className="h-3.5 w-3.5" aria-hidden />Your password is set by your school. If you forget it, ask your School Admin to reset it.</p>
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
