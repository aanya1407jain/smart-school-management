/**
 * Background deletion of a school's data, started by platform:deleteSchool
 * (operator, school suspended, recent export, code typed to confirm).
 *
 * One table at a time, PURGE_BATCH rows per step; each step reschedules the
 * next, so no single transaction grows large. Uploaded files referenced by a
 * deleted row are deleted from storage. When a membership is deleted and the
 * person has no other membership (and is not a platform operator), their
 * sign-in account is removed too: user, password account, sessions, refresh
 * tokens, verification codes. The `schools` row stays as a tombstone with
 * `deletion.purgedAt`.
 */
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { PURGE_TABLES } from "./model/schoolTables";

export const PURGE_BATCH = 200;

type AnyDoc = Record<string, unknown> & { _id: string };

async function deleteStorageOf(ctx: MutationCtx, doc: AnyDoc) {
  for (const [key, value] of Object.entries(doc)) {
    if (typeof value === "string" && (key === "storageId" || key.endsWith("StorageId"))) {
      try { await ctx.storage.delete(value as Id<"_storage">); } catch { /* already gone */ }
    }
  }
}

/** Remove a person's sign-in identity when this was their last school and they are not an operator. */
async function deleteIdentityIfOrphaned(ctx: MutationCtx, userId: Id<"users">) {
  const remaining = await ctx.db.query("schoolMemberships").withIndex("by_user", (q) => q.eq("userId", userId)).first();
  if (remaining) return;
  if (await ctx.db.query("platformOperators").withIndex("by_user", (q) => q.eq("userId", userId)).first()) return;
  for (const account of await ctx.db.query("authAccounts").withIndex("userIdAndProvider", (q) => q.eq("userId", userId)).collect()) {
    for (const code of await ctx.db.query("authVerificationCodes").withIndex("accountId", (q) => q.eq("accountId", account._id)).collect()) await ctx.db.delete(code._id);
    await ctx.db.delete(account._id);
  }
  for (const session of await ctx.db.query("authSessions").withIndex("userId", (q) => q.eq("userId", userId)).collect()) {
    for (const token of await ctx.db.query("authRefreshTokens").withIndex("sessionId", (q) => q.eq("sessionId", session._id)).collect()) await ctx.db.delete(token._id);
    await ctx.db.delete(session._id);
  }
  if (await ctx.db.get(userId)) await ctx.db.delete(userId);
}

export const purgeStep = internalMutation({
  args: { schoolId: v.id("schools"), tableIndex: v.number() },
  handler: async (ctx, { schoolId, tableIndex }) => {
    const school = await ctx.db.get(schoolId);
    if (!school?.deletion || school.deletion.purgedAt) return { done: true };
    const table = PURGE_TABLES[tableIndex];
    if (!table) {
      if (school.logoStorageId) { try { await ctx.storage.delete(school.logoStorageId); } catch { /* gone */ } }
      await ctx.db.patch(schoolId, { deletion: { ...school.deletion, purgedAt: Date.now() }, logoStorageId: undefined, licence: undefined });
      await ctx.db.insert("platformAuditLogs", { at: Date.now(), action: "platform.school_purged", schoolId, summary: `${school.name}: all school data deleted` });
      return { done: true };
    }
    const rows = (await ctx.db
      .query(table)
      .filter((q) => q.eq(q.field("schoolId"), schoolId))
      .take(PURGE_BATCH)) as unknown as AnyDoc[];
    for (const doc of rows) {
      await deleteStorageOf(ctx, doc);
      await ctx.db.delete(doc._id as Id<typeof table>);
      if (table === "schoolMemberships" && typeof doc.userId === "string") await deleteIdentityIfOrphaned(ctx, doc.userId as Id<"users">);
    }
    const next = rows.length === PURGE_BATCH ? tableIndex : tableIndex + 1;
    await ctx.scheduler.runAfter(0, internal.platformPurge.purgeStep, { schoolId, tableIndex: next });
    return { done: false, table, deleted: rows.length };
  },
});
