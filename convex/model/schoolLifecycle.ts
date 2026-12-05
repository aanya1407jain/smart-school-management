/**
 * School lifecycle — trial, paid, self-hosted licence, read-only, suspended.
 *
 * Everything is DERIVED from the school row and the current time, so access
 * changes exactly when a date passes, with no scheduled job that could be late
 * or skipped:
 *
 *   plan "trial":        trial  ──trialEndsAt──▶ read_only (30 days) ──▶ suspended
 *   plan "self_hosted":  active ──licence.expiresAt──▶ read_only (30 days) ──▶ suspended
 *                        (no licence installed yet → read_only, reason "no_licence")
 *   plan "paid" / none:  active
 *   operator "Make read-only" (readOnlySince)        → read_only until reactivated
 *   schools.status "suspended" / "archived"           → suspended (no sign-in at all)
 *
 * read_only:  people can sign in, view and export; every school mutation
 *             refuses with SCHOOL_READ_ONLY (core/functions.ts requireWritable).
 * suspended:  no session and no school data (core/actor.ts activeMembershipsOf).
 *
 * Dependency-free (no Convex imports) so the browser can share the rules.
 */

export const DAY_MS = 24 * 60 * 60 * 1000;
export const TRIAL_DEFAULT_DAYS = 120; // 4 months
export const READ_ONLY_GRACE_DAYS = 30;
/** A suspended school's data is kept this long, then it is listed as due for deletion (an operator exports and deletes it). */
export const SUSPENDED_KEEP_DAYS = 30;
/** Banner threshold: the UI warns on every page when this many days or fewer are left. */
export const TRIAL_WARNING_DAYS = 14;

export type SchoolPlan = "trial" | "paid" | "self_hosted";
export type LifecycleStatus = "active" | "trial" | "read_only" | "suspended";
export type LifecycleReason =
  | "trial_ended" // the trial date passed
  | "licence_expired" // a self-hosted licence's end date passed
  | "no_licence" // a self-hosted school without a valid licence installed
  | "operator" // a platform operator made the school read-only or suspended it
  | "archived" // the school was deleted (data removed or being removed)
  | null;

export type SchoolLifecycleFields = {
  status: "active" | "suspended" | "archived";
  plan?: SchoolPlan;
  trialEndsAt?: number;
  readOnlySince?: number;
  suspendedAt?: number;
  licence?: { expiresAt: number | null };
};

export type Lifecycle = {
  status: LifecycleStatus;
  plan: SchoolPlan;
  reason: LifecycleReason;
  /** Trial schools only. */
  trialEndsAt: number | null;
  /** Self-hosted schools only (null = no end date or no licence). */
  licenceExpiresAt: number | null;
  /** Whole days until the trial / licence ends (≥ 0), or until read-only access ends; null when nothing is ending. */
  daysLeft: number | null;
  readOnlySince: number | null;
  /** When a date-driven read-only period turns into suspension (null for operator read-only). */
  suspendsAt: number | null;
};

const daysUntil = (at: number, now: number) => Math.max(0, Math.ceil((at - now) / DAY_MS));

export function lifecycleOf(school: SchoolLifecycleFields, now: number): Lifecycle {
  const plan: SchoolPlan = school.plan ?? "paid";
  const base = {
    plan,
    trialEndsAt: plan === "trial" ? (school.trialEndsAt ?? null) : null,
    licenceExpiresAt: plan === "self_hosted" ? (school.licence?.expiresAt ?? null) : null,
  };
  if (school.status === "archived") return { ...base, status: "suspended", reason: "archived", daysLeft: null, readOnlySince: null, suspendsAt: null };
  if (school.status === "suspended") return { ...base, status: "suspended", reason: "operator", daysLeft: null, readOnlySince: null, suspendsAt: null };

  // The date that ends normal use, if any.
  let endsAt: number | null = null;
  let endReason: LifecycleReason = null;
  if (plan === "trial") {
    endsAt = school.trialEndsAt ?? now; // a trial without a date is treated as ended
    endReason = "trial_ended";
  } else if (plan === "self_hosted") {
    if (!school.licence) {
      return { ...base, status: "read_only", reason: "no_licence", daysLeft: null, readOnlySince: null, suspendsAt: null };
    }
    endsAt = school.licence.expiresAt;
    endReason = "licence_expired";
  }

  if (endsAt !== null && now >= endsAt) {
    const suspendsAt = endsAt + READ_ONLY_GRACE_DAYS * DAY_MS;
    if (now >= suspendsAt) return { ...base, status: "suspended", reason: endReason, daysLeft: null, readOnlySince: endsAt, suspendsAt };
    return { ...base, status: "read_only", reason: endReason, daysLeft: daysUntil(suspendsAt, now), readOnlySince: endsAt, suspendsAt };
  }
  if (school.readOnlySince !== undefined) {
    return { ...base, status: "read_only", reason: "operator", daysLeft: null, readOnlySince: school.readOnlySince, suspendsAt: null };
  }
  if (plan === "trial") return { ...base, status: "trial", reason: null, daysLeft: daysUntil(endsAt!, now), readOnlySince: null, suspendsAt: null };
  return { ...base, status: "active", reason: null, daysLeft: endsAt !== null ? daysUntil(endsAt, now) : null, readOnlySince: null, suspendsAt: null };
}

/**
 * When a suspended school becomes due for deletion: SUSPENDED_KEEP_DAYS after it was suspended
 * (by the trial/licence dates, or by an operator). Null when it is not suspended, is already
 * being deleted, or was suspended by an operator before suspension dates were recorded.
 * Nothing is deleted automatically: the console lists these so an operator exports, then deletes.
 */
export function deletionDueAt(school: SchoolLifecycleFields, now: number): number | null {
  if (school.status === "archived") return null;
  const l = lifecycleOf(school, now);
  if (l.status !== "suspended") return null;
  const since = school.status === "suspended" ? (school.suspendedAt ?? null) : l.suspendsAt;
  return since === null ? null : since + SUSPENDED_KEEP_DAYS * DAY_MS;
}

/** Can people of this school sign in and read its data? */
export const schoolAllowsAccess = (school: SchoolLifecycleFields, now: number) => lifecycleOf(school, now).status !== "suspended";
/** Can this school's data be changed? */
export const schoolAllowsWrites = (school: SchoolLifecycleFields, now: number) => {
  const s = lifecycleOf(school, now).status;
  return s === "active" || s === "trial";
};

/** The message shown when a change is refused. */
export function readOnlyMessage(l: Lifecycle): string {
  switch (l.reason) {
    case "trial_ended": return "Your school's trial has ended, so it is read-only: you can view and export, not make changes. Contact us to continue.";
    case "licence_expired": return "Your school's licence has expired, so it is read-only: you can view and export, not make changes. Install a renewed licence to continue.";
    case "no_licence": return "No valid licence is installed, so this school is read-only. Install a licence to continue.";
    default: return "Your school is read-only at the moment: you can view and export, not make changes.";
  }
}
