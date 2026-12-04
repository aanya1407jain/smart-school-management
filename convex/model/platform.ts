/**
 * Platform operators — the provider's staff who run the centralized deployment
 * (create schools, trials, suspensions, exports). See convex/platform.ts.
 *
 * An operator is a normal `users` row + a `platformOperators` row; it has NO
 * school membership, so every school function refuses it (NO_SCHOOL_ACCESS) and
 * platform functions refuse everyone else. Operators sign in on the normal page
 * with school code PLATFORM + their Login ID (stored "PLATFORM.OPS-001").
 */
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { getCurrentUser, passwordChangePending } from "../core/actor";
import { AppError, forbidden, passwordChangeRequired, unauthenticated } from "../core/errors";
import { PLATFORM_LOGIN_CODE } from "./schoolLogin";

export const PLATFORM_LOGIN_PREFIX = `${PLATFORM_LOGIN_CODE}.`;
export const isPlatformLoginId = (loginId: string) => loginId.startsWith(PLATFORM_LOGIN_PREFIX);

export type Operator = { userId: Id<"users">; operatorId: Id<"platformOperators">; displayName: string; loginId: string };

export async function operatorOf(ctx: QueryCtx, userId: Id<"users">): Promise<Doc<"platformOperators"> | null> {
  const row = await ctx.db.query("platformOperators").withIndex("by_user", (q) => q.eq("userId", userId)).first();
  return row && row.status === "active" ? row : null;
}

/** The signed-in platform operator, or throws (UNAUTHENTICATED / PASSWORD_CHANGE_REQUIRED / FORBIDDEN). */
export async function requireOperator(ctx: QueryCtx): Promise<Operator> {
  const user = await getCurrentUser(ctx);
  if (!user) throw unauthenticated();
  const op = await operatorOf(ctx, user._id);
  if (!op) throw forbidden("This is for platform operators only.");
  if (passwordChangePending(user)) throw passwordChangeRequired();
  return { userId: user._id, operatorId: op._id, displayName: op.displayName, loginId: op.loginId };
}

/**
 * Convex Auth createOrUpdateUser for a new PLATFORM.* account (server-side
 * createAccount from platform:createOperator): creates the user and activates
 * the reserved operator row.
 */
export async function activatePendingOperator(ctx: MutationCtx, args: { loginId: string; requiresPasswordChange?: boolean }): Promise<Id<"users">> {
  const op = await ctx.db.query("platformOperators").withIndex("by_login_id", (q) => q.eq("loginId", args.loginId)).first();
  if (!op || op.status !== "invited" || op.userId) throw new AppError("FORBIDDEN", "Accounts are created by your school.");
  if (await ctx.db.query("users").withIndex("by_login_id", (q) => q.eq("loginId", args.loginId)).first()) {
    throw new AppError("CONFLICT", "This Login ID already belongs to an account.");
  }
  const now = Date.now();
  const userId = await ctx.db.insert("users", {
    loginId: args.loginId,
    name: op.displayName,
    ...(op.email ? { email: op.email } : {}),
    ...(args.requiresPasswordChange ? { requiresPasswordChange: true } : {}),
  });
  await ctx.db.patch(op._id, { userId, status: "active", activatedAt: now });
  await writePlatformAudit(ctx, null, { action: "platform.operator_created", summary: `Platform operator ${args.loginId} (${op.displayName}) created` });
  return userId;
}

export async function writePlatformAudit(
  ctx: MutationCtx,
  operator: Pick<Operator, "userId" | "displayName"> | null,
  entry: { action: string; summary: string; schoolId?: Id<"schools">; metadata?: Record<string, unknown> },
) {
  await ctx.db.insert("platformAuditLogs", {
    at: Date.now(),
    ...(operator ? { actorUserId: operator.userId, actorName: operator.displayName } : {}),
    action: entry.action,
    summary: entry.summary,
    ...(entry.schoolId ? { schoolId: entry.schoolId } : {}),
    ...(entry.metadata ? { metadata: entry.metadata } : {}),
  });
}
