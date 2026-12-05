"use client";
/**
 * Reports (Core shell). Each tab is contributed by the module its data comes
 * from (src/lib/contributions) — only modules shipped in the build appear —
 * and follows the school's module entitlements and the member's permissions
 * (the server checks both again).
 *
 * Includes the school-isolated 6-module Data Exports tab with audit logging.
 */
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@convex/_generated/api";
import {
  BookOpenCheck,
  CalendarCheck2,
  Download,
  FileSpreadsheet,
  GraduationCap,
  IndianRupee,
  KeyRound,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { Badge, Button, Card, CardHeader, EmptyState, PageHeader, Tabs, TabsContent, TabsList, useToast } from "@/components/ui";
import { contributionsTo } from "@/lib/contributions";
import { useSchoolMutation, useSchoolQuery } from "@/lib/convex/membership";
import { errorMessage } from "@/lib/convex/errors";
import { downloadCsv } from "@/features/imports/spreadsheet";

type ExportType = "students" | "teachers" | "login_ids" | "attendance" | "fees" | "marks";

const EXPORT_MODULES: {
  type: ExportType;
  title: string;
  description: string;
  icon: typeof Users;
  visible: (can: (perm: string) => boolean) => boolean;
}[] = [
  {
    type: "students",
    title: "Students Roster",
    description: "Scholar numbers, admission numbers, classes, roll numbers, and contact details.",
    icon: GraduationCap,
    visible: (can) => can("reports:read"),
  },
  {
    type: "teachers",
    title: "Teachers Directory",
    description: "Employee IDs, designations, qualifications, contact numbers, and active status.",
    icon: Users,
    visible: (can) => can("reports:read"),
  },
  {
    type: "login_ids",
    title: "Login IDs & Account Status",
    description: "All school Login IDs, roles, and account states (active, pending, suspended). Passwords are never included.",
    icon: KeyRound,
    visible: (can) => can("users:manage"),
  },
  {
    type: "attendance",
    title: "Attendance Summary",
    description: "Student-wise present, absent, late, and excused day counts for the current academic year.",
    icon: CalendarCheck2,
    visible: (can) => can("reports:read"),
  },
  {
    type: "fees",
    title: "Fee Ledger",
    description: "Student-wise billed amounts, completed payments, and pending fee balances in INR.",
    icon: IndianRupee,
    visible: (can) => can("reports:finance") || can("fees:manage"),
  },
  {
    type: "marks",
    title: "Examination Marks",
    description: "Subject-wise marks obtained, maximum marks, and attendance status across exams.",
    icon: BookOpenCheck,
    visible: (can) => can("reports:read"),
  },
];

export function ReportsPage() {
  const params = useSearchParams();
  const router = useRouter();
  const { can, hasModule, dataSource } = useSession();

  const moduleTabs = contributionsTo("reportTabs", hasModule)
    .flatMap((c) => c.tabs)
    .filter((t) => t.visible(can));

  const visibleExports = EXPORT_MODULES.filter((m) => m.visible(can as (perm: string) => boolean));
  const hasExportsTab = dataSource === "live" && visibleExports.length > 0;

  const tabs = [
    ...moduleTabs,
    ...(hasExportsTab ? [{ value: "exports", label: "Data exports", Content: () => <SchoolDataExportsPanel exportsList={visibleExports} /> }] : []),
  ];

  const allowed = new Set(tabs.map((t) => t.value));
  const fallback = tabs[0]?.value ?? "";
  const [tab, setTabState] = useState(params.get("tab") ?? fallback);
  const setTab = (t: string) => setTabState(allowed.has(t) ? t : fallback);

  useEffect(() => {
    const t = params.get("tab");
    if (t) setTabState(allowed.has(t) ? t : fallback);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = allowed.has(tab) ? tab : fallback;

  return (
    <div>
      <PageHeader
        title="Reports"
        description="Every figure and chart is computed live from school records — change the data and the reports follow."
      />
      {tabs.length === 0 ? (
        <EmptyState
          title="No reports available"
          description="Reports appear here for the modules your school uses and your account may see."
        />
      ) : (
        <Tabs
          value={current}
          onValueChange={(t) => {
            setTab(t);
            router.replace(`/admin/reports?tab=${t}`, { scroll: false });
          }}
        >
          <TabsList items={tabs.map(({ value, label }) => ({ value, label }))} />
          {tabs.map(({ value, Content }) => (
            <TabsContent key={value} value={value}>
              <Content />
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}

function SchoolDataExportsPanel({ exportsList }: { exportsList: typeof EXPORT_MODULES }) {
  const { toast } = useToast();
  const exportMutation = useSchoolMutation(api.reports.exportSchoolData);
  const recentExports = useSchoolQuery(api.reports.listRecentExports, {});
  const [busyType, setBusyType] = useState<ExportType | null>(null);

  const handleDownload = async (type: ExportType, title: string) => {
    setBusyType(type);
    try {
      const res = await exportMutation({ exportType: type });
      downloadCsv(res.filename, [res.headers, ...res.rows]);
      toast({
        title: `${title} downloaded`,
        description: `${res.rows.length} row(s) exported and recorded in the audit log.`,
      });
    } catch (e) {
      toast({
        title: "Export failed",
        description: errorMessage(e, "Could not generate the Excel sheet. Please try again."),
      });
    } finally {
      setBusyType(null);
    }
  };

  return (
    <div className="space-y-6">
      <div role="note" className="flex items-start gap-2.5 rounded-xl border border-lagoon/25 bg-teal-soft/50 px-4 py-3 text-[13px] text-sapphire">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-lagoon" aria-hidden />
        <span>
          Exports are strictly scoped to your school&apos;s records and verified against your role permissions. Every download is logged in the school audit trail.
        </span>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {exportsList.map((item) => {
          const Icon = item.icon;
          const isBusy = busyType === item.type;
          return (
            <Card key={item.type} className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-soft text-lagoon">
                    <Icon className="h-5 w-5" aria-hidden />
                  </span>
                  <h3 className="font-semibold text-sapphire">{item.title}</h3>
                </div>
                <p className="mt-3 text-[13px] leading-relaxed text-ink-muted">{item.description}</p>
              </div>
              <div className="mt-5 border-t border-line/60 pt-3">
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  loading={isBusy}
                  disabled={busyType !== null && !isBusy}
                  onClick={() => void handleDownload(item.type, item.title)}
                >
                  <Download className="h-4 w-4" /> Download Excel
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader
          title="Recent export history"
          description="Audit trail of the last 15 spreadsheet downloads in your school."
        />
        {recentExports === undefined ? (
          <p className="px-5 py-6 text-sm text-ink-muted">Loading export history…</p>
        ) : recentExports.length === 0 ? (
          <p className="px-5 py-6 text-sm text-ink-muted">No spreadsheets have been exported yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-y border-line/70 bg-alabaster/70 text-[12px] uppercase tracking-wider text-ink-muted">
                <tr>
                  <th className="px-5 py-3 font-medium">Report</th>
                  <th className="px-5 py-3 font-medium">Rows</th>
                  <th className="px-5 py-3 font-medium">Downloaded by</th>
                  <th className="px-5 py-3 font-medium">Date &amp; time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {recentExports.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-5 py-3 font-medium text-ink">
                      <span className="inline-flex items-center gap-2">
                        <FileSpreadsheet className="h-4 w-4 text-lagoon" aria-hidden />
                        {entry.label}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <Badge tone="teal">{entry.rowCount} rows</Badge>
                    </td>
                    <td className="px-5 py-3 text-ink-soft">{entry.exportedBy}</td>
                    <td className="px-5 py-3 text-ink-muted">
                      {new Date(entry.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}