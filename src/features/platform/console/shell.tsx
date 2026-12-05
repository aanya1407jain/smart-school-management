"use client";
/**
 * Platform console frame (our own operators, never school staff): top bar with
 * Schools · Website requests · Activity, the operator's name and Sign out.
 * Sends anyone who isn't a signed-in operator back to /platform.
 * Contract: docs/contracts/TEACHER_CHECKIN_AND_PLATFORM.md, Part C.
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { LogOut, Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Avatar } from "@/components/ui/avatar";
import { LoadingState } from "@/components/ui/states";
import { cn } from "@/lib/utils/cn";
import { PLATFORM_MOCK, usePlatformLeads, usePlatformSession } from "../platform-api";

const NAV = [
  { href: "/platform/schools", label: "Schools" },
  { href: "/platform/requests", label: "Website requests" },
  { href: "/platform/activity", label: "Activity" },
];

export function PlatformShell({ children }: { children: ReactNode }) {
  const session = usePlatformSession();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const newLeads = usePlatformLeads("new")?.length ?? 0;

  useEffect(() => {
    if (session.status !== "loading" && session.status !== "signedIn") router.replace("/platform");
  }, [session.status, router]);

  if (session.status !== "signedIn") return <div className="min-h-screen bg-bg"><LoadingState /></div>;

  const signOut = async () => { await session.signOut(); router.replace("/platform"); };
  const link = (n: (typeof NAV)[number], mobile = false) => {
    const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
    return (
      <Link key={n.href} href={n.href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
        className={cn("inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[14px] font-medium transition-colors", mobile && "flex w-full", active ? "bg-brand-600/10 text-brand-700" : "text-ink-muted hover:bg-surface-2 hover:text-ink")}>
        {n.label}
        {n.href === "/platform/requests" && newLeads > 0 && <span className="figures rounded-full bg-marigold px-1.5 text-[11px] font-semibold text-ink">{newLeads}</span>}
      </Link>
    );
  };

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="sticky top-0 z-40 border-b border-line bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-4 px-4 sm:px-6">
          <Link href="/platform/schools" className="flex items-center gap-2.5 rounded-lg"><Logo /><span className="hidden rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-white sm:inline">Platform</span></Link>
          <nav aria-label="Platform" className="ml-4 hidden items-center gap-1 md:flex">{NAV.map((n) => link(n))}</nav>
          <div className="ml-auto flex items-center gap-2">
            {PLATFORM_MOCK && <span className="hidden rounded-md bg-marigold-soft px-2 py-1 text-[11.5px] font-medium text-[#9A5B00] sm:inline">Mock data</span>}
            <div className="hidden items-center gap-2 sm:flex">
              <Avatar name={session.operator?.displayName ?? "Operator"} size="sm" />
              <div className="leading-tight"><p className="text-[13px] font-medium text-ink">{session.operator?.displayName}</p><p className="text-[11.5px] text-ink-muted">{session.operator?.loginId}</p></div>
            </div>
            <button type="button" onClick={signOut} className="hidden h-9 items-center gap-1.5 rounded-[10px] px-3 text-[13.5px] font-medium text-ink-soft hover:bg-surface-2 hover:text-ink md:inline-flex"><LogOut className="h-4 w-4" />Sign out</button>
            <button type="button" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="grid h-9 w-9 place-items-center rounded-[10px] text-ink-soft hover:bg-surface-2 md:hidden">{open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
          </div>
        </div>
        {open && (
          <nav aria-label="Platform menu" className="space-y-1 border-t border-line px-4 pb-4 pt-2 md:hidden">
            {NAV.map((n) => link(n, true))}
            <button type="button" onClick={signOut} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-[14px] font-medium text-ink-muted hover:text-ink"><LogOut className="h-4 w-4" />Sign out ({session.operator?.loginId})</button>
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}

/** Ready-to-show message from a platform action error. */
export function errorText(e: unknown) {
  const d = (e as { data?: { message?: string } } | null)?.data;
  return d?.message ?? (e instanceof Error ? e.message : "Something went wrong. Please try again.");
}

export const fmtDate = (t: number | null | undefined) => (t ? new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const fmtDateTime = (t: number) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const fmtBytes = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

const STATUS_STYLE: Record<string, [string, string]> = {
  active: ["Active", "bg-pd-ok-soft text-pd-ok"],
  trial: ["Trial", "bg-cobalt-soft text-cobalt-deep"],
  read_only: ["Read-only", "bg-pd-warning-soft text-pd-warning"],
  suspended: ["Suspended", "bg-blush text-plum"],
};
export function LifecyclePill({ status, className }: { status: string; className?: string }) {
  const [label, cls] = STATUS_STYLE[status] ?? [status, "bg-bg text-ink-soft"];
  return <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-semibold", cls, className)}>{label}</span>;
}
export const PLAN_LABEL: Record<string, string> = { trial: "Trial", paid: "Paid", self_hosted: "Self-hosted" };
