"use client";
/** /platform/schools — every school, with search and a lifecycle filter. */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import type { LifecycleStatus } from "@convex/model/schoolLifecycle";
import { DataTable, type Column } from "@/components/ui/data-table";
import { FilterPills } from "@/components/ui/filter-pills";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { buttonClass } from "@/components/ui/button";
import { usePlatformSchools, type PlatformSchoolRow } from "../platform-api";
import { LifecyclePill, PLAN_LABEL, PlatformShell, fmtDate } from "./shell";

type Filter = "all" | LifecycleStatus | "due";

const isDue = (r: PlatformSchoolRow, now = Date.now()) => r.deletionDueAt != null && r.deletionDueAt <= now;

const COLUMNS: Column<PlatformSchoolRow>[] = [
  {
    key: "name", header: "School", primary: true,
    cell: (r) => (
      <div className="min-w-0">
        <p className="font-medium text-ink">{r.name}</p>
        <p className="text-[12.5px] text-ink-muted"><span className="font-mono font-semibold text-ink-soft">{r.code}</span> · {r.city}, {r.state}</p>
      </div>
    ),
  },
  { key: "status", header: "Status", cell: (r) => <div className="flex flex-wrap items-center gap-1.5"><LifecyclePill status={r.status} />{r.deleted && <span className="text-[12px] text-ink-muted">{r.deleted === "purging" ? "deleting…" : "deleted"}</span>}</div> },
  { key: "plan", header: "Plan", cell: (r) => <span className="text-ink-soft">{PLAN_LABEL[r.plan] ?? r.plan}</span> },
  {
    key: "days", header: "Time left",
    cell: (r) => r.deletionDueAt != null
      ? (isDue(r) ? <span className="font-medium text-plum">Due for deletion</span> : <span className="text-ink-soft">Delete due {fmtDate(r.deletionDueAt)}</span>)
      : r.daysLeft === null ? <span className="text-ink-muted">—</span>
      : r.status === "trial" ? <span className="figures text-ink-soft">{r.daysLeft} days left</span>
        : r.status === "read_only" ? <span className="figures text-pd-warning">Access ends in {r.daysLeft} days</span>
          : <span className="figures text-ink-soft">Licence: {r.daysLeft} days</span>,
  },
  { key: "people", header: "Students / teachers", align: "right", cell: (r) => <span className="figures text-ink-soft">{r.students.toLocaleString("en-IN")} / {r.teachers.toLocaleString("en-IN")}</span> },
  { key: "created", header: "Created", align: "right", cell: (r) => <span className="text-ink-muted">{fmtDate(r.createdAt)}</span> },
];

export function PlatformSchools() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const all = usePlatformSchools({ search });
  const rows = all?.filter((r) => filter === "all" || (filter === "due" ? isDue(r) : r.status === filter));
  const count = (s: Filter) => (all ? (s === "all" ? all.length : all.filter((r) => (s === "due" ? isDue(r) : r.status === s)).length) : null);

  return (
    <PlatformShell>
      <PageHeader
        title="Schools"
        description="Every school on Atrium. Open one to change its plan, modules or access."
        icon={null}
        actions={<Link href="/platform/schools/new" className={buttonClass("primary", "md")}><Plus className="h-4 w-4" />Create school</Link>}
      />
      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <FilterPills<Filter>
          label="Status"
          value={filter}
          onChange={setFilter}
          items={[
            { value: "all", label: "All", count: count("all") },
            { value: "active", label: "Active", count: count("active") },
            { value: "trial", label: "Trial", count: count("trial") },
            { value: "read_only", label: "Read-only", count: count("read_only") },
            { value: "suspended", label: "Suspended", count: count("suspended") },
            { value: "due", label: "Due for deletion", count: count("due") },
          ]}
        />
        <SearchInput value={search} onChange={setSearch} placeholder="Search name, code or city" className="lg:w-[320px]" label="Search schools" />
      </div>
      <div className="mt-4 rounded-[22px] bg-surface p-2 shadow-card sm:p-3">
        {rows === undefined ? <LoadingState variant="table" /> : (
          <DataTable
            columns={COLUMNS}
            rows={rows}
            getRowId={(r) => r.schoolId}
            onRowClick={(r) => router.push(`/platform/schools/${r.schoolId}`)}
            caption="Schools"
            empty={<EmptyState title={search || filter !== "all" ? "No schools match" : "No schools yet"} description={search || filter !== "all" ? "Try another search or filter." : "Create the first school, or start from a website request."} />}
          />
        )}
      </div>
    </PlatformShell>
  );
}
