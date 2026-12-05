"use client";
/**
 * Trial / read-only / suspended notices inside the workspace (contract:
 * docs/contracts/TEACHER_CHECKIN_AND_PLATFORM.md, Part D). Copy comes from
 * lifecycleNotice(); these components only place and style it.
 *   <LifecyclePill />   top bar: "Trial · 87 days left"            (admins only)
 *   <LifecycleBanner /> above every page: trial ending / read-only (admins only)
 *   <LifecycleGate>     full page when access is paused (normally unreachable)
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, Clock, Lock, PauseCircle } from "lucide-react";
import { useSession } from "@/features/auth/session-provider";
import { cn } from "@/lib/utils/cn";
import { lifecycleNotice, useSchoolLifecycle } from "./lifecycle";

export function LifecyclePill() {
  const notice = lifecycleNotice(useSchoolLifecycle());
  const { user } = useSession();
  // Plan and trial status are the principal's business, not teachers' or students'.
  if (notice?.kind !== "pill" || user?.role !== "admin") return null;
  return (
    <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-marigold-soft px-2.5 py-1 text-[12px] font-medium text-[#9A5B00] sm:inline-flex" title="Your school is on a free trial">
      <Clock className="h-3.5 w-3.5" aria-hidden />{notice.text}
    </span>
  );
}

export function LifecycleBanner() {
  const lifecycle = useSchoolLifecycle();
  const { user } = useSession();
  const notice = lifecycleNotice(lifecycle);
  // Principal (admin) only. Teachers and students see nothing; if the school is read-only and a
  // teacher tries to save, the server refuses with its own "school is read-only" message.
  if (notice?.kind !== "banner" || user?.role !== "admin") return null;
  const danger = notice.tone === "danger";
  const licence = lifecycle?.plan === "self_hosted";
  const admin = user?.role === "admin";
  return (
    <div role={danger ? "alert" : "status"} className={cn("mb-5 flex flex-col gap-3 rounded-2xl px-4 py-3.5 ring-1 ring-inset sm:flex-row sm:items-center", danger ? "bg-blush text-plum ring-plum/15" : "bg-marigold-soft text-[#8A5200] ring-[#9A5B00]/15")}>
      <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl", danger ? "bg-white/70" : "bg-white/70")}>
        {danger ? <Lock className="h-[18px] w-[18px]" aria-hidden /> : <AlertTriangle className="h-[18px] w-[18px]" aria-hidden />}
      </span>
      <p className="flex-1 text-[13.5px] font-medium leading-snug">{notice.text}</p>
      {admin && (
        <Link
          href={licence ? "/admin/settings#licence" : "/get-started?kind=demo"}
          className={cn("inline-flex h-9 shrink-0 items-center justify-center rounded-[10px] px-3.5 text-[13px] font-semibold transition-colors", danger ? "bg-plum text-white hover:bg-plum/90" : "bg-[#9A5B00] text-white hover:bg-[#7d4a00]")}
        >
          {licence ? "Install licence" : "Contact us"}
        </Link>
      )}
    </div>
  );
}

/** Replaces the page when the school's access is paused (the server refuses everything anyway). */
export function LifecycleGate({ children }: { children: ReactNode }) {
  const notice = lifecycleNotice(useSchoolLifecycle());
  const { logout } = useSession();
  if (notice?.kind !== "page") return <>{children}</>;
  return (
    <div className="solid-card mx-auto mt-6 flex max-w-xl flex-col items-center p-8 text-center" role="alert">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-blush text-plum"><PauseCircle className="h-7 w-7" aria-hidden /></span>
      <h1 className="mt-4 text-xl font-semibold text-ink">{notice.title}</h1>
      <p className="mt-2 text-sm text-ink-soft">{notice.text}</p>
      <button type="button" onClick={() => void logout()} className="mt-5 inline-flex h-10 items-center rounded-xl bg-brand-600 px-4 text-sm font-medium text-white hover:bg-brand-700">Sign out</button>
    </div>
  );
}
