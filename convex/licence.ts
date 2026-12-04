/**
 * Self-hosted licences (format: convex/model/licenceFormat.ts).
 *
 *   api.licence.status                 admin: plan, licence details, read-only state, student count vs limit
 *   api.licence.install({ licenceText }) admin: check the signature and install (allowed while read-only)
 *   internal licence:installFromCli    deployment operator, e.g. when the school is already suspended:
 *     npx convex run licence:installFromCli '{"licenceText":"ATRIUM-LICENCE-1...."}'
 *
 * Installing sets the school's plan to "self_hosted", stores the licence and
 * switches the school's modules to the licence's modules. The school then
 * follows the lifecycle in model/schoolLifecycle.ts: active until the end
 * date, read-only for 30 days, then suspended.
 *
 * The deployment needs env LICENCE_PUBLIC_KEY (base64 SPKI, from
 * scripts/licence/keygen.ts). Without it every licence is refused.
 */
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, type MutationCtx } from "./_generated/server";
import { requireActor } from "./core/actor";
import { requirePermission } from "./core/authorization";
import { invalid, notFound } from "./core/errors";
import { schoolAction, schoolQuery } from "./core/functions";
import { writeAudit } from "./model/audit";
import { endOfIstDay, startOfIstDay, verifyLicence, type LicencePayload } from "./model/licenceFormat";
import { applyModuleSelection } from "./model/modules";
import { lifecycleOf } from "./model/schoolLifecycle";

const vPayload = v.object({
  v: v.literal(1),
  licenceId: v.string(),
  holder: v.string(),
  schoolCode: v.optional(v.string()),
  issuedAt: v.string(),
  expiresAt: v.union(v.string(), v.null()),
  modules: v.array(v.string()),
  maxStudents: v.union(v.number(), v.null()),
});

async function verifiedPayload(licenceText: string): Promise<LicencePayload> {
  if (licenceText.length > 8000) throw invalid("This is not a licence file.", { licenceText: "Too long" });
  const key = process.env.LICENCE_PUBLIC_KEY;
  if (!key) throw invalid("The licence check is not set up on this server (LICENCE_PUBLIC_KEY).");
  const r = await verifyLicence(licenceText, key);
  if (!r.ok) throw invalid(r.reason, { licenceText: "Not accepted" });
  return r.payload;
}

async function apply(ctx: MutationCtx, schoolId: Id<"schools">, payload: LicencePayload, actor: Parameters<typeof writeAudit>[1]["actor"]) {
  const school = await ctx.db.get(schoolId);
  if (!school) throw notFound("School");
  const codes = [school.loginCode, school.code].filter(Boolean);
  if (payload.schoolCode && !codes.includes(payload.schoolCode)) {
    throw invalid(`This licence is for another school (${payload.schoolCode}).`, { licenceText: "Other school" });
  }
  const now = Date.now();
  const expiresAt = payload.expiresAt ? endOfIstDay(payload.expiresAt) : null;
  if (expiresAt !== null && expiresAt < now) throw invalid(`This licence ended on ${payload.expiresAt}. Ask for a renewed licence.`, { licenceText: "Expired" });
  const licence = {
    licenceId: payload.licenceId, holder: payload.holder.trim(), issuedAt: startOfIstDay(payload.issuedAt), expiresAt,
    modules: payload.modules, maxStudents: payload.maxStudents, installedAt: now,
  };
  await ctx.db.patch(schoolId, { plan: "self_hosted", licence, trialEndsAt: undefined });
  await applyModuleSelection(ctx, { schoolId, enabled: payload.modules, updatedBy: `licence:${payload.licenceId}`, reason: "Licence installed" });
  await writeAudit(ctx, {
    schoolId, actor, action: "licence.installed", entity: { table: "schools", id: schoolId },
    summary: `Licence ${payload.licenceId} installed (${payload.expiresAt ? `valid to ${payload.expiresAt}` : "no end date"}; ${payload.modules.length} modules)`,
    metadata: { licenceId: payload.licenceId, expiresAt: payload.expiresAt, modules: payload.modules, maxStudents: payload.maxStudents },
  });
  return { licenceId: payload.licenceId, expiresAt, lifecycle: lifecycleOf({ ...school, plan: "self_hosted", licence, trialEndsAt: undefined }, now) };
}

export const applyAsAdmin = internalMutation({
  args: { callerMembershipId: v.optional(v.id("schoolMemberships")), payload: vPayload },
  handler: async (ctx, { callerMembershipId, payload }) => {
    // No requireWritable: installing a renewed licence is how a read-only school recovers.
    const actor = await requireActor(ctx, callerMembershipId);
    requirePermission(actor, "settings:manage");
    return await apply(ctx, actor.schoolId, payload, actor);
  },
});

export const applyFromCli = internalMutation({
  args: { schoolId: v.optional(v.id("schools")), payload: vPayload },
  handler: async (ctx, { schoolId, payload }) => {
    let id = schoolId;
    if (!id) {
      const schools = await ctx.db.query("schools").take(2);
      if (schools.length !== 1) throw invalid("Pass schoolId: this deployment does not have exactly one school.");
      id = schools[0]._id;
    }
    return await apply(ctx, id, payload, null);
  },
});

export const install = schoolAction({
  args: { licenceText: v.string() },
  handler: async (ctx, { licenceText }): Promise<{ licenceId: string; expiresAt: number | null }> => {
    const payload = await verifiedPayload(licenceText);
    const r: { licenceId: string; expiresAt: number | null } = await ctx.runMutation(internal.licence.applyAsAdmin, { callerMembershipId: ctx.membershipId, payload });
    return { licenceId: r.licenceId, expiresAt: r.expiresAt };
  },
});

export const installFromCli = internalAction({
  args: { licenceText: v.string(), schoolId: v.optional(v.id("schools")) },
  handler: async (ctx, { licenceText, schoolId }): Promise<{ licenceId: string; expiresAt: number | null }> => {
    const payload = await verifiedPayload(licenceText);
    const r: { licenceId: string; expiresAt: number | null } = await ctx.runMutation(internal.licence.applyFromCli, { payload, ...(schoolId ? { schoolId } : {}) });
    return { licenceId: r.licenceId, expiresAt: r.expiresAt };
  },
});

export const status = schoolQuery({
  args: {},
  handler: async (ctx) => {
    requirePermission(ctx.actor, "settings:manage");
    const school = (await ctx.db.get(ctx.actor.schoolId))!;
    const licence = school.licence ?? null;
    let activeStudents: number | null = null;
    if (licence?.maxStudents) {
      const rows = await ctx.db.query("students").withIndex("by_school_status_name", (q) => q.eq("schoolId", school._id).eq("status", "active")).take(licence.maxStudents + 1);
      activeStudents = rows.length;
    }
    return {
      lifecycle: lifecycleOf(school, Date.now()),
      licence: licence ? { licenceId: licence.licenceId, holder: licence.holder, issuedAt: licence.issuedAt, expiresAt: licence.expiresAt, modules: licence.modules, maxStudents: licence.maxStudents, installedAt: licence.installedAt } : null,
      /** Counted up to maxStudents + 1 (only when the licence has a limit). */
      activeStudents,
      overStudentLimit: licence?.maxStudents ? (activeStudents ?? 0) > licence.maxStudents : false,
    };
  },
});
