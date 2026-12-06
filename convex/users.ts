/**
 * Identity queries for the frontend session.
 *
 *  - users.session        → THE single source of the browser session: signed
 *                           out / no school access / school selection needed /
 *                           signed in (with the resolved viewer). Never throws
 *                           for those states, so the UI can render them.
 *  - users.me             → who am I + which schools/roles can I act as (no school needed)
 *  - users.viewer         → the resolved actor for the chosen membership: school,
 *                           role, effective permissions and linked people.
 *
 * Account roles are admin, teacher and student only (no parent/guardian
 * sign-ins); a student account sees its own record.
 *
 * Role, school and links are always derived here from the Convex Auth session
 * and `schoolMemberships`. The client can only pick one of its OWN memberships
 * (`membershipId`); it can never claim a role.
 */
import { v } from "convex/values";
import { query, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { schoolQuery } from "./core/functions";
import { activeMembershipsOf, getCurrentUser, requireActor, schoolPasswordChangePending, type Actor } from "./core/actor";
import { linkedStudentIds } from "./core/authorization";
import { AppError } from "./core/errors";
import { fullName, teacherDisplayName } from "./model/academics";
import { enabledList, moduleStateOf } from "./model/modules";
import { lifecycleOf } from "./model/schoolLifecycle";

async function membershipsOf(ctx: QueryCtx, userId: Id<"users">) {
  const memberships = await activeMembershipsOf(ctx, userId);
  return memberships.map(({ membership: m, school }) => ({
    membershipId: m._id,
    schoolId: school._id,
    schoolName: school.name,
    schoolSlug: school.slug,
    role: m.role,
    displayName: m.displayName,
  }));
}

/** The viewer object for a resolved actor (shared by `viewer` and `session`). */
async function buildViewer(ctx: QueryCtx, actor: Actor) {
  const school = (await ctx.db.get(actor.schoolId))!;
  const teacher = actor.teacherId ? await ctx.db.get(actor.teacherId) : null;
  const studentIds = await linkedStudentIds(ctx, actor);
  const students = [];
  for (const id of studentIds) {
    const s = await ctx.db.get(id);
    if (s && s.schoolId === actor.schoolId) students.push({ studentId: s._id, name: fullName(s), admissionNo: s.admissionNo });
  }
  return {
    userId: actor.userId,
    membershipId: actor.membershipId,
    role: actor.role,
    displayName: actor.displayName,
    loginId: actor.loginId,
    email: actor.email,
    permissions: [...actor.permissions].sort(),
    permissionSets: [...actor.permissionSets],
    /**
     * Restricted office login (admin membership with Principal-set grants, or
     * the legacy accountant set) and its display label. UI only — the server
     * already applied it to `permissions`.
     */
    restricted: actor.restricted,
    accessProfile: (await ctx.db.get(actor.membershipId))?.accessProfile ?? null,
    /**
     * Modules the SCHOOL is entitled to (convex/model/modules.ts), in catalogue
     * order. Reactive: an operator change reaches open sessions immediately.
     * Only drives what the UI shows; every module function re-checks on the server.
     */
    modules: enabledList(await moduleStateOf(ctx, actor.schoolId)),
    school: {
      _id: school._id, name: school.name, shortName: school.shortName, slug: school.slug, timezone: school.timezone, locale: school.locale, currency: school.currency,
      /** The school's uploaded logo (Settings → School logo); null shows the default crest. */
      logoUrl: school.logoStorageId ? await ctx.storage.getUrl(school.logoStorageId) : null,
      /**
       * Trial / licence / read-only state (model/schoolLifecycle.ts) for banners and
       * disabled save buttons. UI only — every mutation re-checks on the server.
       */
      lifecycle: lifecycleOf(school, Date.now()),
    },
    teacher: teacher && teacher.schoolId === actor.schoolId ? { teacherId: teacher._id, name: teacherDisplayName(teacher) } : null,
    /** Set when this membership IS a student. */
    student: actor.studentId ? (students.find((s) => s.studentId === actor.studentId) ?? null) : null,
    /** Students this member can view in the student portal (the student's own record only). */
    students,
  };
}

export type Viewer = Awaited<ReturnType<typeof buildViewer>>;

/** Returns null when signed out (does not throw) so the UI can render a login screen. */
export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    return { userId: user._id, loginId: user.loginId ?? null, email: user.email ?? null, name: user.name ?? null, memberships: await membershipsOf(ctx, user._id) };
  },
});

export const viewer = schoolQuery({
  args: {},
  handler: async (ctx) => buildViewer(ctx, ctx.actor),
});

/**
 * The browser session in one call. `membershipId` only CHOOSES among the
 * caller's own memberships (verified by `requireActor`).
 *
 * `passwordChangeRequired`: signed in with an issued/temporary password
 * (SEC-01). Only who-and-where is returned — no viewer, permissions or school
 * data — and the UI must send the person to /set-password.
 */
export const session = query({
  args: { membershipId: v.optional(v.id("schoolMemberships")) },
  handler: async (ctx, { membershipId }) => {
    const user = await getCurrentUser(ctx);
    if (!user) return { status: "signedOut" as const };
    const memberships = await membershipsOf(ctx, user._id);
    try {
      const actor = await requireActor(ctx, membershipId, { allowPendingPasswordChange: true });
      if (schoolPasswordChangePending(user, memberships.map((m) => m.role))) {
        const school = await ctx.db.get(actor.schoolId);
        return {
          status: "passwordChangeRequired" as const,
          loginId: actor.loginId, displayName: actor.displayName, schoolName: school?.name ?? null, memberships,
        };
      }
      return { status: "signedIn" as const, viewer: await buildViewer(ctx, actor), memberships };
    } catch (e) {
      if (e instanceof AppError && (e.data.code === "NO_SCHOOL_ACCESS" || e.data.code === "SCHOOL_SELECTION_REQUIRED")) {
        return { status: "noSchool" as const, code: e.data.code, message: e.data.message, memberships };
      }
      throw e;
    }
  },
});
