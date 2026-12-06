"use client";
/**
 * Profile → "Your workspace": the pages this person can open (from the same
 * navigation the sidebar builds from their server permissions and the
 * school's modules), and the school's switched-on modules. Real session data
 * only; nothing here grants access — every page re-checks on the server.
 */
import Link from "next/link";
import { LayoutGrid, Puzzle } from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { getNavigationForUser } from "@/lib/permissions";
import { IconTile, type AppIconName } from "@/components/icons/app-icon";
import { MODULES, type ModuleKey } from "@convex/core/modules";
import { ProfilePanel } from "./profile-hero";

const MODULE_ICON: Record<ModuleKey, AppIconName> = { students: "students", academics: "exams", attendance: "attendance", finance: "fees", administration: "reports" };
const SKIP = /\/(dashboard|profile|notifications)$/;

export function ProfileWorkspace() {
  const { user, modules } = useSession();
  if (!user) return null;
  const pages = getNavigationForUser(user, { liveOnly: true }).flatMap((g) => g.items).filter((i) => !SKIP.test(i.href));
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
      <ProfilePanel title="Your workspace" description={`${pages.length} pages you can open, from your access.`} icon={<LayoutGrid className="h-4 w-4" />}>
        {pages.length === 0 ? <p className="text-[13.5px] text-ink-muted">No pages beyond your profile yet.</p> : (
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {pages.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="group flex items-center gap-2.5 rounded-xl bg-bg px-3 py-2.5 ring-1 ring-inset ring-line/50 transition-[transform,box-shadow,background-color] duration-200 hover:-translate-y-0.5 hover:bg-surface hover:shadow-lift">
                  <IconTile name={p.icon} size="sm" className="transition-transform duration-200 group-hover:scale-110" />
                  <span className="truncate text-[13px] font-medium text-ink">{p.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </ProfilePanel>
      <ProfilePanel title="School modules" description="Switched on for your school." icon={<Puzzle className="h-4 w-4" />}>
        {modules.length === 0 ? <p className="text-[13.5px] text-ink-muted">Core features only.</p> : (
          <ul className="space-y-2">
            {modules.map((m) => (
              <li key={m} className="flex items-center gap-3 rounded-xl bg-bg px-3 py-2.5">
                <IconTile name={MODULE_ICON[m]} size="sm" />
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-ink">{MODULES[m].label}</span>
                <span className="h-2 w-2 shrink-0 rounded-full bg-brand-500 shadow-[0_0_0_3px_rgb(var(--c-brand-50))]" aria-label="On" />
              </li>
            ))}
          </ul>
        )}
      </ProfilePanel>
    </div>
  );
}
