/**
 * UI contribution slots (Core). A Core or Students screen that shows parts of
 * other modules declares a slot here; each module fills it from
 * src/modules/<module>/contributions.tsx, and the composition root
 * (src/modules/ui.generated.ts) lists only the modules shipped in the build.
 * Slot data uses the provider contract types (convex/contracts/providers.ts),
 * so a slot never depends on a module.
 */
import type { ComponentType, ReactNode } from "react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import type { ModuleKey } from "@convex/core/modules";
import type { FeeLedgerView, HomeworkView, PublishedResultView } from "@convex/contracts/providers";
import type { Notice } from "@/types/core";
import type { Permission } from "@convex/core/permissions";

/** What the staff/student profile knows about a student (module sections come from providers). */
export type StudentProfileSlotData = {
  studentId: string;
  isAdmin: boolean;
  results: PublishedResultView[];
  homework: HomeworkView[];
  fees: FeeLedgerView | null;
};

export type ProfileMetric = { key: string; label: string; value: string; tone?: "warn" };
export type ProfileTab = { value: string; label: string; count?: number; content: ReactNode };

export interface StudentProfileContribution {
  /** Stored entitlement key that gates this contribution for a school. */
  module: ModuleKey;
  order: number;
  metrics?(p: StudentProfileSlotData): ProfileMetric[];
  tabs?(p: StudentProfileSlotData): ProfileTab[];
  actions?(p: StudentProfileSlotData): ReactNode;
}

/** The teacher landing page's data (Core query; module parts filled by providers). */
export type TeacherDayData = FunctionReturnType<typeof api.dashboards.teacherOverview>;
export interface TeacherDashboardContribution {
  module: ModuleKey;
  order: number;
  /** Header buttons, stat cards and panels; each receives the day's data. */
  Actions?: ComponentType<{ d: TeacherDayData }>;
  Stats?: ComponentType<{ d: TeacherDayData }>;
  Panels?: ComponentType<{ d: TeacherDayData }>;
}

/** A card on the student's own dashboard (the module loads its own data for the student). */
/** What every student-dashboard part receives: the student, and whether they are enrolled this year. */
export type StudentDashboardSlot = { studentId: Id<"students">; active: boolean };
/**
 * A module's parts of the student dashboard: `Tile` in the top row of figures,
 * `Main` in the wide left column (e.g. today's timetable), `Side` in the right
 * column (e.g. homework due, upcoming exam). Each part loads its own data.
 */
export interface StudentDashboardContribution {
  module: ModuleKey;
  order: number;
  Tile?: ComponentType<StudentDashboardSlot>;
  Main?: ComponentType<StudentDashboardSlot>;
  Side?: ComponentType<StudentDashboardSlot>;
}

/** The admin dashboard's view model (live: reports.adminDashboard; demo: the demo dataset). */
export type AdminDashboardVM = {
  school: { name: string };
  /** The current academic year's name, when known. */
  term?: string | null;
  stats: {
    students: number | null; sections: number; teachers: number; teachersOnLeave: number | null;
    attendance: { date: string; isToday: boolean; percentage: number | null; absent: number; marked: number; totalSections: number; delta: number | null };
    fees: { outstanding: number; overdue: number; overdueStudents: number; collected: number; collectionRate: number };
  };
  attendanceTrend: { date: string; percentage: number; present?: number; counted?: number }[];
  feeByClass: { name: string; collected: number; outstanding: number }[];
  performance: { examName: string | null; rows: { name: string; average: number }[] };
  upcomingExams: { id: string; name: string; status: string; startDate: string; endDate: string; classCount: number; paperCount: number; marksProgress: number | null }[];
  notices: (Notice & { audienceLabel: string })[];
  /** Student achievements for demo personas (live schools: the Students part reads studentAchievements.recent). */
  achievements: readonly unknown[];
  tasks: { unmarkedToday: number | null; pendingLeave: number | null };
};
export type AdminDashboardPartProps = { d: AdminDashboardVM; live: boolean };
export type AdminFeesOnly = NonNullable<FunctionReturnType<typeof api.reports.adminDashboard>["fees"]>;
/** A header button; Core shows at most two, in `order`, that the member is allowed to use. */
export type AdminDashboardAction = { label: string; href: string; order: number; permission: Permission; Icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }> };
/** One actionable row of "Needs attention" (an existing workflow does the work; the dashboard only links to it). */
export type AdminAttentionItem = { key: string; tone: "danger" | "warning"; title: ReactNode; detail?: ReactNode; href: string; action: string };
/** One row of the upcoming schedule (exams, events, deadlines). `date` orders the list. */
export type AdminAgendaItem = { key: string; date: string; when: string; title: string; meta?: string; status: string; tone?: "neutral" | "accent" | "warning"; href: string };
export interface AdminDashboardContribution {
  module: ModuleKey;
  order: number;
  headerActions?: AdminDashboardAction[];
  /** One of the four key metrics (Core adds teaching staff after the negative orders). */
  Metric?: ComponentType<AdminDashboardPartProps>;
  attention?(d: AdminDashboardVM): AdminAttentionItem[];
  /** A compact card in the school-overview row (attendance trend, fee summary). */
  Overview?: ComponentType<AdminDashboardPartProps>;
  agenda?(d: AdminDashboardVM): AdminAgendaItem[];
  /** Lower-priority content, collapsed by default. */
  Secondary?: ComponentType<AdminDashboardPartProps>;
  /** What a finance-only member (no school-wide reports) sees. */
  FinanceOnly?: ComponentType<{ fees: AdminFeesOnly }>;
}

/** Tabs of the Reports page; `visible` checks the member's permissions. */
export interface ReportTabsContribution {
  module: ModuleKey;
  order: number;
  tabs: { value: string; label: string; visible(can: (p: Permission) => boolean): boolean; Content: ComponentType }[];
}

/** A sheet the server returns for Reports → Data exports; the browser saves it as .xlsx. */
export type DataExportSheet = { filename: string; sheet: string; headers: string[]; rows: string[][] };

/** One card on Reports → Data exports. `useRun` is a hook returning the download call. */
export type DataExportItem = {
  type: string;
  title: string;
  description: string;
  Icon: ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  visible(can: (p: Permission) => boolean): boolean;
  useRun(): () => Promise<DataExportSheet>;
};

/** Data-export cards a module adds (only shown when the school has the module). */
export interface DataExportsContribution {
  module: ModuleKey;
  order: number;
  items: DataExportItem[];
}

/** What a contributed Academics-setup tab receives (Core records of the selected year). */
export type AcademicsSetupCtx = {
  year: FunctionReturnType<typeof api.academics.listAcademicYears>[number] | null;
  classes: FunctionReturnType<typeof api.academics.listClasses>;
  sections: FunctionReturnType<typeof api.academics.listSections>;
  teachers: FunctionReturnType<typeof api.academics.listTeachers>;
  action: string | null;
};
export interface AcademicsSetupContribution {
  /** Omitted: shown whenever the module is shipped (subjects were never gated by an entitlement). */
  module?: ModuleKey;
  order: number;
  tabs: { value: string; label: string; order: number; Content: ComponentType<{ ctx: AcademicsSetupCtx }> }[];
  /** An action on each class card (e.g. its curriculum). */
  ClassAction?: ComponentType<{ year: NonNullable<AcademicsSetupCtx["year"]>; klass: FunctionReturnType<typeof api.academics.listClasses>[number] }>;
  /** A strip on each class card under its header (e.g. the subjects the class studies). */
  ClassSummary?: ComponentType<{ year: NonNullable<AcademicsSetupCtx["year"]>; klass: FunctionReturnType<typeof api.academics.listClasses>[number] }>;
}

/** Extra tabs of the Core Teachers & Staff workspace. */
export interface TeachersWorkspaceContribution {
  module: ModuleKey;
  order: number;
  tabs: { value: string; label: string; Content: ComponentType }[];
}
/** Sections of a teacher's own profile page. */
export interface StaffProfileContribution {
  module: ModuleKey;
  order: number;
  Section: ComponentType;
}

/** Everything a module may contribute to shared screens. */
export interface ModuleUiContributions {
  teachersWorkspace?: TeachersWorkspaceContribution;
  staffProfile?: StaffProfileContribution;
  academicsSetup?: AcademicsSetupContribution;
  reportTabs?: ReportTabsContribution;
  dataExports?: DataExportsContribution;
  adminDashboard?: AdminDashboardContribution;
  studentDashboard?: StudentDashboardContribution;
  studentProfile?: StudentProfileContribution;
  teacherDashboard?: TeacherDashboardContribution;
}
