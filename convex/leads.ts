/**
 * Website "Start free trial" / "Book a demo" form (docs/contracts/MARKETING_SITE.md §7, §11a).
 *
 *   api.leads.submit({ kind, name, role, schoolName, city, state, studentBand, phone, email, modules?, message?, website? })
 *   → { ok: true }
 *
 * Public and signed-out by design. Spam protection, all on the server:
 *  - `website` is a hidden honeypot field: real visitors leave it empty; when
 *    it is filled the request is accepted silently and nothing is stored;
 *  - at most 3 requests per email and per phone number in 24 hours (RATE_LIMITED);
 *  - at most 60 requests across the whole site per hour (RATE_LIMITED);
 *  - strict lengths and formats (INVALID_ARGUMENT with the field name).
 * Platform operators read and update requests in convex/platform.ts.
 */
import { v } from "convex/values";
import { mutation, type MutationCtx } from "./_generated/server";
import { AppError, invalid } from "./core/errors";
import { MODULE_KEYS, vModuleKey } from "./core/modules";

const HOUR = 60 * 60 * 1000;
export const LEADS_PER_CONTACT_PER_DAY = 3;
export const LEADS_PER_HOUR_SITEWIDE = 60;

const vStudentBand = v.union(v.literal("lt300"), v.literal("300_1000"), v.literal("1000_3000"), v.literal("gt3000"));

function text(value: string, field: string, min: number, max: number): string {
  const t = value.replace(/\s+/g, " ").trim();
  if (t.length < min) throw invalid(min <= 1 ? "Please fill this in." : `Please enter at least ${min} characters.`, { [field]: "Required" });
  if (t.length > max) throw invalid(`Please keep this under ${max} characters.`, { [field]: "Too long" });
  return t;
}

/** Indian mobile number → 10 digits ("+91 98765 43210" → "9876543210"), or null. */
export function canonicalIndianMobile(raw: string): string | null {
  let d = raw.replace(/[\s\-()]/g, "");
  if (d.startsWith("+91")) d = d.slice(3);
  else if (d.startsWith("0091")) d = d.slice(4);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

async function recentCount(ctx: MutationCtx, index: "by_email_created" | "by_phone_created", field: "email" | "phone", value: string, since: number) {
  const rows = await ctx.db.query("leads").withIndex(index, (q) => q.eq(field, value).gte("createdAt", since)).take(LEADS_PER_CONTACT_PER_DAY + 1);
  return rows.length;
}

export const submit = mutation({
  args: {
    kind: v.union(v.literal("trial"), v.literal("demo")),
    name: v.string(),
    role: v.string(),
    schoolName: v.string(),
    city: v.string(),
    state: v.string(),
    studentBand: vStudentBand,
    phone: v.string(),
    email: v.string(),
    modules: v.optional(v.array(vModuleKey)),
    message: v.optional(v.string()),
    /** Honeypot: hidden from people, filled by bots. */
    website: v.optional(v.string()),
  },
  handler: async (ctx, a) => {
    if (a.website && a.website.trim() !== "") return { ok: true as const };

    const name = text(a.name, "name", 2, 80);
    const role = text(a.role, "role", 2, 60);
    const schoolName = text(a.schoolName, "schoolName", 2, 160);
    const city = text(a.city, "city", 2, 80);
    const state = text(a.state, "state", 2, 80);
    const phone = canonicalIndianMobile(a.phone);
    if (!phone) throw invalid("Enter a 10-digit Indian mobile number.", { phone: "Invalid" });
    const email = a.email.trim().toLowerCase();
    if (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw invalid("Enter a valid email address.", { email: "Invalid" });
    const message = a.message?.trim() ? text(a.message, "message", 1, 2000) : undefined;
    const modules = [...new Set(a.modules ?? [])].filter((m) => (MODULE_KEYS as readonly string[]).includes(m));

    const now = Date.now();
    const dayAgo = now - 24 * HOUR;
    if ((await recentCount(ctx, "by_email_created", "email", email, dayAgo)) >= LEADS_PER_CONTACT_PER_DAY
      || (await recentCount(ctx, "by_phone_created", "phone", phone, dayAgo)) >= LEADS_PER_CONTACT_PER_DAY) {
      throw new AppError("RATE_LIMITED", "We already have your request — our team will contact you soon.");
    }
    const lastHour = await ctx.db.query("leads").withIndex("by_created", (q) => q.gte("createdAt", now - HOUR)).take(LEADS_PER_HOUR_SITEWIDE + 1);
    if (lastHour.length >= LEADS_PER_HOUR_SITEWIDE) {
      throw new AppError("RATE_LIMITED", "We're receiving a lot of requests right now. Please try again in a little while.");
    }

    await ctx.db.insert("leads", {
      kind: a.kind, name, role, schoolName, city, state, studentBand: a.studentBand, phone, email, modules,
      ...(message ? { message } : {}),
      status: "new", createdAt: now,
    });
    return { ok: true as const };
  },
});
