"use client";
/** /platform/activity — everything platform operators did, newest first. */
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { SearchInput } from "@/components/ui/search-input";
import { EmptyState, LoadingState } from "@/components/ui/states";
import { usePlatformAuditLog } from "../platform-api";
import { PlatformShell, fmtDateTime } from "./shell";

const dayLabel = (t: number) => new Date(t).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

export function PlatformActivity() {
  const log = usePlatformAuditLog();
  const [q, setQ] = useState("");
  const rows = log?.filter((e) => !q.trim() || `${e.summary} ${e.by ?? ""} ${e.action}`.toLowerCase().includes(q.trim().toLowerCase()));
  const groups: { day: string; items: NonNullable<typeof rows> }[] = [];
  for (const e of rows ?? []) {
    const d = dayLabel(e.at);
    if (groups.at(-1)?.day !== d) groups.push({ day: d, items: [] });
    groups.at(-1)!.items.push(e);
  }

  return (
    <PlatformShell>
      <PageHeader icon={null} title="Activity" description="Every action taken in the platform console, with who did it." actions={<SearchInput value={q} onChange={setQ} placeholder="Search activity" className="w-full sm:w-[280px]" label="Search activity" />} />
      <div className="mt-6 rounded-[22px] bg-surface p-5 shadow-card sm:p-6">
        {rows === undefined ? <LoadingState variant="inline" />
          : rows.length === 0 ? <EmptyState title={q ? "Nothing matches" : "No activity yet"} />
            : (
              <div className="space-y-6">
                {groups.map((g) => (
                  <section key={g.day}>
                    <h2 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-ink-muted">{g.day}</h2>
                    <ol className="mt-3 space-y-3 border-l border-line pl-4">
                      {g.items.map((e, k) => (
                        <li key={`${e.at}-${k}`} className="relative">
                          <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand-500 ring-4 ring-surface" />
                          <p className="text-[14px] text-ink">{e.summary}</p>
                          <p className="text-[12px] text-ink-muted">
                            {fmtDateTime(e.at)}{e.by ? ` · ${e.by}` : ""}
                            {e.schoolId && <> · <Link href={`/platform/schools/${e.schoolId}`} className="font-medium text-brand-700 hover:text-brand-800">Open school</Link></>}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </section>
                ))}
              </div>
            )}
      </div>
    </PlatformShell>
  );
}
