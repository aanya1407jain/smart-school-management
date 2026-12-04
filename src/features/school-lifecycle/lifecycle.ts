"use client";
/**
 * School trial / read-only / suspended state for the UI (contract:
 * docs/contracts/TEACHER_CHECKIN_AND_PLATFORM.md, Part D).
 *
 *   const lifecycle = useSchoolLifecycle();   // Lifecycle | null (signed out / demo data)
 *   const canWrite  = useCanWrite();          // false → disable save buttons
 *   const notice    = lifecycleNotice(lifecycle); // what to show: pill / banner / full page
 *   isReadOnlyError(e)                        // a save was refused because the school is read-only
 *
 * Source: the session (`viewer.school.lifecycle`, convex/users.ts). UI only —
 * the server refuses every change itself (SCHOOL_READ_ONLY).
 *
 * Mock: NEXT_PUBLIC_MOCK_LIFECYCLE = trial | trial_ending | read_only | suspended
 * overrides the state for whoever is signed in, so every screen can be tried.
 */
import { DAY_MS, lifecycleOf, TRIAL_WARNING_DAYS, type Lifecycle } from "@convex/model/schoolLifecycle";
import { useSession } from "@/features/auth/session-provider";

export type { Lifecycle, LifecycleStatus, LifecycleReason } from "@convex/model/schoolLifecycle";

export type LifecycleMock = "trial" | "trial_ending" | "read_only" | "suspended";
const MOCK = process.env.NEXT_PUBLIC_MOCK_LIFECYCLE as LifecycleMock | undefined;

export function mockLifecycle(kind: LifecycleMock, now = Date.now()): Lifecycle {
  switch (kind) {
    case "trial": return lifecycleOf({ status: "active", plan: "trial", trialEndsAt: now + 87 * DAY_MS }, now);
    case "trial_ending": return lifecycleOf({ status: "active", plan: "trial", trialEndsAt: now + 9 * DAY_MS }, now);
    case "read_only": return lifecycleOf({ status: "active", plan: "trial", trialEndsAt: now - 4 * DAY_MS }, now);
    case "suspended": return lifecycleOf({ status: "suspended" }, now);
  }
}

export function useSchoolLifecycle(): Lifecycle | null {
  const { viewer } = useSession();
  if (MOCK) return mockLifecycle(MOCK);
  return viewer?.school.lifecycle ?? null;
}

/** Can the signed-in person's school be changed right now? (true when unknown, e.g. demo data.) */
export function useCanWrite(): boolean {
  const l = useSchoolLifecycle();
  return !l || l.status === "active" || l.status === "trial";
}

const DATE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
const fmt = (ms: number) => DATE.format(new Date(ms));

export type LifecycleNotice =
  | { kind: "pill"; tone: "neutral"; text: string }
  | { kind: "banner"; tone: "warning" | "danger"; text: string }
  | { kind: "page"; tone: "danger"; title: string; text: string };

/** What the app should show for a lifecycle (null = nothing). Copy is final; styling is the UI's. */
export function lifecycleNotice(l: Lifecycle | null): LifecycleNotice | null {
  if (!l) return null;
  if (l.status === "trial" && l.daysLeft !== null && l.trialEndsAt !== null) {
    return l.daysLeft > TRIAL_WARNING_DAYS
      ? { kind: "pill", tone: "neutral", text: `Trial · ${l.daysLeft} days left` }
      : { kind: "banner", tone: "warning", text: `Your trial ends on ${fmt(l.trialEndsAt)}. Contact us to continue.` };
  }
  if (l.status === "active" && l.plan === "self_hosted" && l.daysLeft !== null && l.licenceExpiresAt !== null && l.daysLeft <= TRIAL_WARNING_DAYS) {
    return { kind: "banner", tone: "warning", text: `Your licence ends on ${fmt(l.licenceExpiresAt)}. Install a renewed licence to continue.` };
  }
  if (l.status === "read_only") {
    const until = l.suspendsAt ? ` Access ends on ${fmt(l.suspendsAt)}.` : "";
    const why = l.reason === "trial_ended" ? "Trial ended — read-only."
      : l.reason === "licence_expired" ? "Licence expired — read-only."
        : l.reason === "no_licence" ? "No licence installed — read-only."
          : "Read-only.";
    return { kind: "banner", tone: "danger", text: `${why} You can view and export, not change.${until}` };
  }
  if (l.status === "suspended") {
    return { kind: "page", tone: "danger", title: "This school's access is paused.", text: "Contact your school office or the Atrium team to restore access." };
  }
  return null;
}

/** True when a save failed because the school is read-only (show the banner text, not a generic error). */
export function isReadOnlyError(e: unknown): boolean {
  return (e as { data?: { code?: string } } | null)?.data?.code === "SCHOOL_READ_ONLY";
}
