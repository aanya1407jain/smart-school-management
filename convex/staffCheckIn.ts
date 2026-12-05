/**
 * Teacher self check-in (Attendance; staff attendance is owned by Attendance, D3).
 *
 * A teacher arriving at school taps "Check in": the phone sends its location
 * (and, when the school requires it, one compressed selfie). The server
 * compares the location with the school's saved location and radius and
 * records the check-in. Suspicious check-ins are FLAGGED for the principal's
 * review — never rejected automatically, because GPS indoors and rural
 * networks are unreliable (see the research notes in
 * docs/contracts/TEACHER_CHECKIN_AND_PLATFORM.md).
 *
 *  - `staff:manage` (admin) sets the school location/radius, reviews flagged
 *    check-ins and can still mark staff attendance by hand (convex/staff.ts).
 *  - A teacher checks in for THEMSELF only (their membership's teacher record),
 *    once per school day, after accepting the consent notice once.
 *  - An accepted check-in ("ok", or "approved" on review) marks the teacher
 *    present in staffAttendance unless that day is already marked;
 *    a rejected one marks them absent.
 *  - Selfies are deleted after the school's retention period (daily job).
 */
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation } from "./_generated/server";
import { moduleQuery, moduleMutation } from "./core/functions";
import { getInSchool, requirePermission } from "./core/authorization";
import { conflict, forbidden, invalid, notFound } from "./core/errors";
import { assertIsoDate } from "./core/validators";
import { teacherDisplayName } from "./model/academics";
import { todayIn } from "./model/calendar";
import { writeAudit } from "./model/audit";
import type { Infer } from "convex/values";
import type { vCheckInFlag } from "./core/validators";

const attendanceQuery = moduleQuery("attendance");
const attendanceMutation = moduleMutation("attendance");
/** Opening a selfie only records that it was viewed: allowed while the school is read-only. */
const attendanceReadMutation = moduleMutation("attendance", { allowReadOnly: true });

type CheckInFlag = Infer<typeof vCheckInFlag>;

/** Bump when the consent text shown to teachers changes; teachers then accept again. */
export const CHECK_IN_CONSENT_VERSION = 1;

export const CHECK_IN_DEFAULTS = { radiusM: 150, selfieRequired: true, selfieRetentionDays: 30 } as const;
export const CHECK_IN_LIMITS = {
  radiusM: [50, 1000],
  selfieRetentionDays: [1, 365],
  /** Readings less precise than this (metres) are flagged `low_accuracy`. */
  maxAccuracyM: 150,
  /** Readings more precise than this (metres) are implausible on a phone: `suspicious_accuracy`. */
  minPlausibleAccuracyM: 1.5,
  /** Faster than this between two readings (m/s, ≈ 250 km/h) is an `impossible_jump`. */
  maxSpeedMps: 70,
  /** Device clock further than this from the server (ms) is a `clock_mismatch`. */
  maxClockSkewMs: 10 * 60_000,
  /** An offline check-in may be sent at most this long after it was captured (ms). */
  maxOfflineAgeMs: 36 * 3_600_000,
  /** Largest accepted selfie (bytes). The client compresses to ~50 KB. */
  maxSelfieBytes: 1_000_000,
} as const;

// ------------------------------------------------------------------ pure rules (unit-tested)

/** Great-circle distance in metres between two points (haversine). */
export function distanceM(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const R = 6_371_000, rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad, dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export type CheckInAssessmentInput = {
  school: { latitude?: number; longitude?: number; radiusM: number; selfieRequired: boolean };
  reading: { latitude: number; longitude: number; accuracyM: number } | null;
  hasSelfie: boolean;
  /** Device clock at submission (ms). */
  clientTime: number;
  /** Server clock at receipt (ms). */
  serverNow: number;
  /** Device capture time for an offline check-in (ms). */
  capturedAt?: number;
  /** This teacher's most recent earlier reading. */
  previous?: { latitude: number; longitude: number; at: number } | null;
  /** The school's IANA time zone, e.g. "Asia/Kolkata". */
  schoolTimeZone?: string;
  /** The phone's time zone and UTC offset (minutes east of UTC) when "Check in" was pressed. */
  device?: { timeZone?: string; utcOffsetMin?: number } | null;
};

/** Minutes east of UTC for `timeZone` at instant `at`, or null if the zone is unknown. */
export function utcOffsetMinutes(timeZone: string, at: number): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(at);
    const n = (t: string) => Number(parts.find((p) => p.type === t)?.value);
    const asUtc = Date.UTC(n("year"), n("month") - 1, n("day"), n("hour"), n("minute"), n("second"));
    const offset = Math.round((asUtc - Math.floor(at / 1000) * 1000) / 60_000);
    return Number.isFinite(offset) ? offset : null;
  } catch {
    return null;
  }
}

/**
 * VPN / location-changing apps: a web page cannot see whether a VPN is on, but such apps
 * often also switch the phone to the region they pretend to be in. So a phone whose time
 * zone differs from the school's is flagged `region_mismatch`. Best effort: a VPN that
 * leaves the phone's region alone cannot be detected from a browser.
 */
export function regionMismatch(schoolTimeZone: string | undefined, device: CheckInAssessmentInput["device"], at: number): boolean {
  if (!schoolTimeZone || !device) return false;
  const school = utcOffsetMinutes(schoolTimeZone, at);
  if (school === null) return false;
  const phone = typeof device.utcOffsetMin === "number" && Number.isFinite(device.utcOffsetMin)
    ? device.utcOffsetMin
    : device.timeZone ? utcOffsetMinutes(device.timeZone, at) : null;
  return phone !== null && Math.abs(phone - school) >= 30;
}

/** Flags for a check-in. Empty = nothing suspicious. Pure: no database, no clock. */
export function assessCheckIn(i: CheckInAssessmentInput): { flags: CheckInFlag[]; distanceM: number | null } {
  const flags: CheckInFlag[] = [];
  const L = CHECK_IN_LIMITS;
  let dist: number | null = null;
  const schoolSet = i.school.latitude !== undefined && i.school.longitude !== undefined;
  if (!schoolSet) flags.push("school_location_unset");
  if (!i.reading) flags.push("no_location");
  else {
    if (i.reading.accuracyM > L.maxAccuracyM) flags.push("low_accuracy");
    if (i.reading.accuracyM < L.minPlausibleAccuracyM) flags.push("suspicious_accuracy");
    if (schoolSet) {
      dist = distanceM({ latitude: i.school.latitude!, longitude: i.school.longitude! }, i.reading);
      // The fence grows with the reading's own uncertainty (capped), so honest indoor readings pass.
      if (dist > i.school.radiusM + Math.min(i.reading.accuracyM, L.maxAccuracyM)) flags.push("outside_radius");
    }
    if (i.previous) {
      const at = i.capturedAt ?? i.serverNow;
      const seconds = (at - i.previous.at) / 1000;
      const moved = distanceM(i.previous, i.reading);
      if (seconds > 0 && moved > 1000 && moved / seconds > L.maxSpeedMps) flags.push("impossible_jump");
    }
  }
  if (regionMismatch(i.schoolTimeZone, i.device, i.capturedAt ?? i.serverNow)) flags.push("region_mismatch");
  if (i.capturedAt !== undefined) flags.push("synced_late");
  else if (Math.abs(i.clientTime - i.serverNow) > L.maxClockSkewMs) flags.push("clock_mismatch");
  if (i.school.selfieRequired && !i.hasSelfie) flags.push("no_selfie");
  return { flags, distanceM: dist === null ? null : Math.round(dist) };
}

// ------------------------------------------------------------------ helpers

async function settingsOf(ctx: QueryCtx, schoolId: Id<"schools">) {
  return await ctx.db.query("staffCheckInSettings").withIndex("by_school", (q) => q.eq("schoolId", schoolId)).unique();
}

function publicSettings(s: Doc<"staffCheckInSettings"> | null) {
  return {
    configured: s !== null,
    enabled: s?.enabled ?? false,
    latitude: s?.latitude ?? null,
    longitude: s?.longitude ?? null,
    radiusM: s?.radiusM ?? CHECK_IN_DEFAULTS.radiusM,
    selfieRequired: s?.selfieRequired ?? CHECK_IN_DEFAULTS.selfieRequired,
    selfieRetentionDays: s?.selfieRetentionDays ?? CHECK_IN_DEFAULTS.selfieRetentionDays,
    updatedAt: s?.updatedAt ?? null,
  };
}

async function myTeacher(ctx: Parameters<typeof getInSchool>[0] & { actor: { teacherId?: Id<"teachers"> | null } }) {
  if (!ctx.actor.teacherId) throw forbidden("Only staff with a teacher record can check in.");
  return await getInSchool(ctx, "teachers", ctx.actor.teacherId, "Teacher");
}

/** Set the teacher's staff attendance for a day, keeping any mark a person already made unless `override`. */
async function markStaff(ctx: MutationCtx, schoolId: Id<"schools">, teacherId: Id<"teachers">, date: string, status: "present" | "absent", userId: Id<"users">, note: string, override: boolean) {
  const existing = (await ctx.db.query("staffAttendance").withIndex("by_teacher_date", (q) => q.eq("teacherId", teacherId).eq("date", date)).take(5)).find((r) => r.schoolId === schoolId);
  if (existing && !override) return;
  if (existing) await ctx.db.patch(existing._id, { status, markedByUserId: userId, note });
  else await ctx.db.insert("staffAttendance", { schoolId, teacherId, date, status, markedByUserId: userId, note });
}

/** One teacher's line on the principal's review page. */
type CheckInReviewRow = {
  teacherId: Id<"teachers">; name: string; employeeId: string;
  checkIn: null | {
    checkInId: Id<"staffCheckIns">; status: Doc<"staffCheckIns">["status"]; flags: Doc<"staffCheckIns">["flags"];
    checkedInAt: number; receivedAt: number; distanceM: number | null; accuracyM: number | null; deviceTimeZone: string | null;
    latitude: number | null; longitude: number | null; hasSelfie: boolean; selfieDeleted: boolean;
    reviewedAt: number | null; reviewNote: string | null;
  };
};

const vSettingsArgs = {
  enabled: v.boolean(),
  latitude: v.optional(v.number()),
  longitude: v.optional(v.number()),
  radiusM: v.number(),
  selfieRequired: v.boolean(),
  selfieRetentionDays: v.number(),
};

// ------------------------------------------------------------------ admin

/** The school's check-in rules (defaults when not set up yet). */
export const checkInSettings = attendanceQuery({
  args: {},
  handler: async (ctx) => {
    requirePermission(ctx.actor, "staff:manage");
    return publicSettings(await settingsOf(ctx, ctx.actor.schoolId));
  },
});

/** Save the school location, radius and selfie rules. */
export const saveCheckInSettings = attendanceMutation({
  args: vSettingsArgs,
  handler: async (ctx, a) => {
    requirePermission(ctx.actor, "staff:manage");
    const [rMin, rMax] = CHECK_IN_LIMITS.radiusM, [dMin, dMax] = CHECK_IN_LIMITS.selfieRetentionDays;
    if (!Number.isFinite(a.radiusM) || a.radiusM < rMin || a.radiusM > rMax) throw invalid(`The radius must be between ${rMin} and ${rMax} metres.`, { radiusM: "Out of range" });
    if (!Number.isInteger(a.selfieRetentionDays) || a.selfieRetentionDays < dMin || a.selfieRetentionDays > dMax) throw invalid(`Keep selfies for ${dMin}–${dMax} days.`, { selfieRetentionDays: "Out of range" });
    if ((a.latitude === undefined) !== (a.longitude === undefined)) throw invalid("Give both latitude and longitude.", { latitude: "Incomplete" });
    if (a.latitude !== undefined && (!Number.isFinite(a.latitude) || Math.abs(a.latitude) > 90)) throw invalid("Latitude must be between −90 and 90.", { latitude: "Invalid" });
    if (a.longitude !== undefined && (!Number.isFinite(a.longitude) || Math.abs(a.longitude) > 180)) throw invalid("Longitude must be between −180 and 180.", { longitude: "Invalid" });
    if (a.enabled && a.latitude === undefined) throw invalid("Save the school's location before turning check-in on.", { latitude: "Required" });
    const existing = await settingsOf(ctx, ctx.actor.schoolId);
    const doc = { ...a, radiusM: Math.round(a.radiusM), updatedAt: Date.now(), updatedByUserId: ctx.actor.userId };
    if (existing) await ctx.db.replace(existing._id, { schoolId: ctx.actor.schoolId, ...doc });
    else await ctx.db.insert("staffCheckInSettings", { schoolId: ctx.actor.schoolId, ...doc });
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "staff_attendance.check_in_settings_updated",
      entity: { table: "schools", id: ctx.actor.schoolId },
      summary: `Teacher check-in ${a.enabled ? "on" : "off"}: ${Math.round(a.radiusM)} m radius, selfie ${a.selfieRequired ? "required" : "optional"}`,
      metadata: { enabled: a.enabled, radiusM: Math.round(a.radiusM), selfieRequired: a.selfieRequired, locationSet: a.latitude !== undefined },
    });
    return publicSettings(await settingsOf(ctx, ctx.actor.schoolId));
  },
});

/**
 * Check-ins on a school day, for review: every active teacher with their
 * check-in (or null), flags first. Selfie URLs are short-lived signed URLs.
 */
export const checkInsByDate = attendanceQuery({
  args: { date: v.string() },
  handler: async (ctx, { date }) => {
    requirePermission(ctx.actor, "staff:manage");
    assertIsoDate(date, "date");
    const [teachers, checkIns] = await Promise.all([
      ctx.db.query("teachers").withIndex("by_school_status", (q) => q.eq("schoolId", ctx.actor.schoolId).eq("status", "active")).take(1000),
      ctx.db.query("staffCheckIns").withIndex("by_school_date", (q) => q.eq("schoolId", ctx.actor.schoolId).eq("date", date)).take(1000),
    ]);
    const byTeacher = new Map(checkIns.map((c) => [c.teacherId, c]));
    const rows: CheckInReviewRow[] = [];
    for (const t of teachers) {
      const c = byTeacher.get(t._id) ?? null;
      rows.push({
        teacherId: t._id, name: teacherDisplayName(t), employeeId: t.employeeId,
        checkIn: c && {
          checkInId: c._id, status: c.status, flags: c.flags, checkedInAt: c.checkedInAt, receivedAt: c.receivedAt,
          distanceM: c.distanceM ?? null, accuracyM: c.accuracyM ?? null, deviceTimeZone: c.deviceTimeZone ?? null,
          latitude: c.latitude ?? null, longitude: c.longitude ?? null,
          // No photo URL here: photos are opened one at a time with openCheckInSelfie, which logs the view.
          hasSelfie: !!c.selfieStorageId && !c.selfieDeletedAt,
          selfieDeleted: c.selfieDeletedAt !== undefined,
          reviewedAt: c.reviewedAt ?? null, reviewNote: c.reviewNote ?? null,
        },
      });
    }
    const rank = (r: (typeof rows)[number]) => (!r.checkIn ? 2 : r.checkIn.status === "flagged" ? 0 : 1);
    rows.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    return {
      date,
      counts: {
        teachers: teachers.length,
        checkedIn: checkIns.length,
        flagged: checkIns.filter((c) => c.status === "flagged").length,
        notCheckedIn: rows.filter((r) => !r.checkIn).length,
      },
      rows,
    };
  },
});

/** Approve or reject a check-in (normally a flagged one). Approve → present; reject → absent. */
/**
 * Open one check-in photo for verification. Returns a short-lived signed URL
 * and records the view in the audit log (who looked at whose photo, when), so
 * photo access is accountable. Principal/admin only (staff:manage).
 */
export const openCheckInSelfie = attendanceReadMutation({
  args: { checkInId: v.id("staffCheckIns") },
  handler: async (ctx, { checkInId }) => {
    requirePermission(ctx.actor, "staff:manage");
    const c = await getInSchool(ctx, "staffCheckIns", checkInId, "Check-in");
    if (!c.selfieStorageId || c.selfieDeletedAt) throw notFound("Photo");
    const url = await ctx.storage.getUrl(c.selfieStorageId);
    if (!url) throw notFound("Photo");
    const teacher = await ctx.db.get(c.teacherId);
    const name = teacher ? teacherDisplayName(teacher) : "a teacher";
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "staff_attendance.check_in_selfie_viewed",
      entity: { table: "staffCheckIns", id: c._id },
      summary: `Viewed ${name}'s check-in photo for ${c.date}`,
      metadata: { teacherId: c.teacherId, date: c.date },
    });
    return { url, teacherName: name, employeeId: teacher?.employeeId ?? null, date: c.date, checkedInAt: c.checkedInAt };
  },
});

export const reviewCheckIn = attendanceMutation({
  args: { checkInId: v.id("staffCheckIns"), decision: v.union(v.literal("approve"), v.literal("reject")), note: v.optional(v.string()) },
  handler: async (ctx, a) => {
    requirePermission(ctx.actor, "staff:manage");
    const c = await getInSchool(ctx, "staffCheckIns", a.checkInId, "Check-in");
    if (ctx.actor.teacherId && c.teacherId === ctx.actor.teacherId) throw forbidden("You cannot review your own check-in.");
    const note = a.note?.trim().slice(0, 500) || undefined;
    if (a.decision === "reject" && !note) throw invalid("Add a short reason when rejecting a check-in.", { note: "Required" });
    const status = a.decision === "approve" ? "approved" : "rejected";
    await ctx.db.patch(c._id, { status, reviewedByUserId: ctx.actor.userId, reviewedAt: Date.now(), reviewNote: note });
    await markStaff(ctx, c.schoolId, c.teacherId, c.date, a.decision === "approve" ? "present" : "absent", ctx.actor.userId,
      `Check-in ${status}${note ? `: ${note}` : ""}`, true);
    const teacher = await ctx.db.get(c.teacherId);
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: `staff_attendance.check_in_${status}`,
      entity: { table: "staffCheckIns", id: c._id },
      summary: `${status === "approved" ? "Approved" : "Rejected"} ${teacher ? teacherDisplayName(teacher) : "a teacher"}'s check-in on ${c.date}`,
      metadata: { flags: c.flags, ...(note ? { note } : {}) },
    });
    return { checkInId: c._id, status };
  },
});

// ------------------------------------------------------------------ teacher

/**
 * What the check-in screen needs for the signed-in teacher on `date` (their
 * school-local today, sent by the client because queries cannot read the clock).
 */
export const myCheckIn = attendanceQuery({
  args: { date: v.string() },
  handler: async (ctx, { date }) => {
    assertIsoDate(date, "date");
    if (!ctx.actor.teacherId) return { available: false as const, reason: "no_teacher_record" as const };
    const teacher = await getInSchool(ctx, "teachers", ctx.actor.teacherId, "Teacher");
    const s = await settingsOf(ctx, ctx.actor.schoolId);
    if (!s || !s.enabled) return { available: false as const, reason: "not_enabled" as const };
    const consent = await ctx.db.query("staffCheckInConsents").withIndex("by_teacher", (q) => q.eq("teacherId", teacher._id)).order("desc").first();
    const c = (await ctx.db.query("staffCheckIns").withIndex("by_teacher_date", (q) => q.eq("teacherId", teacher._id).eq("date", date)).take(5)).find((r) => r.schoolId === ctx.actor.schoolId) ?? null;
    return {
      available: true as const,
      rules: { latitude: s.latitude ?? null, longitude: s.longitude ?? null, radiusM: s.radiusM, selfieRequired: s.selfieRequired, selfieRetentionDays: s.selfieRetentionDays },
      consentGiven: consent !== null && consent.version >= CHECK_IN_CONSENT_VERSION,
      consentVersion: CHECK_IN_CONSENT_VERSION,
      today: c && { checkInId: c._id, status: c.status, flags: c.flags, checkedInAt: c.checkedInAt, distanceM: c.distanceM ?? null, reviewNote: c.reviewNote ?? null },
    };
  },
});

/** Record the teacher's consent to location + selfie check-in. */
export const acceptCheckInConsent = attendanceMutation({
  args: { version: v.number() },
  handler: async (ctx, { version }) => {
    const teacher = await myTeacher(ctx);
    if (version !== CHECK_IN_CONSENT_VERSION) throw conflict("The consent notice has changed. Reload the page and read it again.");
    await ctx.db.insert("staffCheckInConsents", { schoolId: ctx.actor.schoolId, teacherId: teacher._id, userId: ctx.actor.userId, version, acceptedAt: Date.now() });
    await writeAudit(ctx, {
      schoolId: ctx.actor.schoolId, actor: ctx.actor, action: "staff_attendance.check_in_consent",
      entity: { table: "teachers", id: teacher._id }, summary: `${teacherDisplayName(teacher)} accepted the check-in notice (v${version})`,
    });
    return { ok: true as const };
  },
});

/** A one-time URL to upload today's selfie to (POST the JPEG; the response holds its storageId). */
export const checkInSelfieUploadUrl = attendanceMutation({
  args: {},
  handler: async (ctx) => {
    await myTeacher(ctx);
    const s = await settingsOf(ctx, ctx.actor.schoolId);
    if (!s?.enabled) throw forbidden("Teacher check-in is not turned on for this school.");
    return await ctx.storage.generateUploadUrl();
  },
});

/** Check in for today (or send an offline check-in captured earlier today). */
export const checkIn = attendanceMutation({
  args: {
    location: v.optional(v.object({ latitude: v.number(), longitude: v.number(), accuracyM: v.number() })),
    selfieStorageId: v.optional(v.id("_storage")),
    /** Device clock when the teacher pressed "Check in" (ms). */
    clientTime: v.number(),
    /** Set only for a check-in captured offline and sent later: the device capture time (ms). */
    capturedAt: v.optional(v.number()),
    /** The phone's time zone (IANA) and UTC offset in minutes east of UTC, when "Check in" was pressed. */
    device: v.optional(v.object({ timeZone: v.optional(v.string()), utcOffsetMin: v.optional(v.number()) })),
  },
  handler: async (ctx, a) => {
    const teacher = await myTeacher(ctx);
    const school = await ctx.db.get(ctx.actor.schoolId);
    if (!school) throw notFound("School");
    const s = await settingsOf(ctx, school._id);
    if (!s?.enabled) throw forbidden("Teacher check-in is not turned on for this school.");
    const consent = await ctx.db.query("staffCheckInConsents").withIndex("by_teacher", (q) => q.eq("teacherId", teacher._id)).order("desc").first();
    if (!consent || consent.version < CHECK_IN_CONSENT_VERSION) throw forbidden("Accept the check-in notice first.");

    const now = Date.now();
    if (a.capturedAt !== undefined && (a.capturedAt > now + 5 * 60_000 || now - a.capturedAt > CHECK_IN_LIMITS.maxOfflineAgeMs)) {
      throw invalid("This offline check-in is too old to send. Ask the principal to mark your attendance.", { capturedAt: "Too old" });
    }
    const at = a.capturedAt ?? now;
    const date = todayIn(school.timezone, at);
    const already = (await ctx.db.query("staffCheckIns").withIndex("by_teacher_date", (q) => q.eq("teacherId", teacher._id).eq("date", date)).take(5)).find((r) => r.schoolId === school._id);
    if (already) throw conflict("You have already checked in today.");

    const loc = a.location;
    if (loc && (!Number.isFinite(loc.latitude) || Math.abs(loc.latitude) > 90 || !Number.isFinite(loc.longitude) || Math.abs(loc.longitude) > 180 || !Number.isFinite(loc.accuracyM) || loc.accuracyM < 0)) {
      throw invalid("The location reading is not valid.", { location: "Invalid" });
    }
    if (a.selfieStorageId) {
      const meta = await ctx.db.system.get(a.selfieStorageId);
      if (!meta) throw notFound("Selfie");
      if (meta.contentType && !meta.contentType.startsWith("image/")) throw invalid("The selfie must be an image.", { selfie: "Not an image" });
      if (meta.size > CHECK_IN_LIMITS.maxSelfieBytes) throw invalid("The selfie is too large.", { selfie: "Too large" });
      const reused = await ctx.db.query("staffCheckIns").withIndex("by_teacher_date", (q) => q.eq("teacherId", teacher._id)).order("desc").take(10);
      if (reused.some((r) => r.selfieStorageId === a.selfieStorageId)) throw conflict("This selfie was already used for a check-in.");
    }
    const last = await ctx.db.query("staffCheckIns").withIndex("by_teacher_date", (q) => q.eq("teacherId", teacher._id)).order("desc").first();
    const { flags, distanceM: dist } = assessCheckIn({
      school: { latitude: s.latitude, longitude: s.longitude, radiusM: s.radiusM, selfieRequired: s.selfieRequired },
      reading: loc ?? null,
      hasSelfie: !!a.selfieStorageId,
      clientTime: a.clientTime,
      serverNow: now,
      capturedAt: a.capturedAt,
      previous: last && last.latitude !== undefined && last.longitude !== undefined ? { latitude: last.latitude, longitude: last.longitude, at: last.checkedInAt } : null,
      schoolTimeZone: school.timezone,
      device: a.device ?? null,
    });
    const deviceTimeZone = a.device?.timeZone?.trim().slice(0, 64) || undefined;
    const status = flags.length ? "flagged" as const : "ok" as const;
    const checkInId = await ctx.db.insert("staffCheckIns", {
      schoolId: school._id, teacherId: teacher._id, userId: ctx.actor.userId, date, checkedInAt: at, receivedAt: now,
      ...(loc ? { latitude: loc.latitude, longitude: loc.longitude, accuracyM: Math.round(loc.accuracyM) } : {}),
      ...(dist !== null ? { distanceM: dist } : {}),
      ...(deviceTimeZone ? { deviceTimeZone } : {}),
      ...(a.selfieStorageId ? { selfieStorageId: a.selfieStorageId } : {}),
      flags, status,
    });
    if (status === "ok") await markStaff(ctx, school._id, teacher._id, date, "present", ctx.actor.userId, "Checked in", false);
    await writeAudit(ctx, {
      schoolId: school._id, actor: ctx.actor, action: "staff_attendance.check_in",
      entity: { table: "staffCheckIns", id: checkInId },
      summary: `${teacherDisplayName(teacher)} checked in${status === "flagged" ? ` (flagged: ${flags.join(", ")})` : ""}`,
      metadata: { flags, ...(dist !== null ? { distanceM: dist } : {}) },
    });
    return { checkInId, date, status, flags, distanceM: dist };
  },
});

// ------------------------------------------------------------------ retention (daily job)

/** Delete selfies older than each school's retention period. Bounded per run; the next run continues. */
export const purgeExpiredSelfies = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    let deleted = 0;
    for (const s of await ctx.db.query("staffCheckInSettings").take(500)) {
      const school = await ctx.db.get(s.schoolId);
      if (!school) continue;
      const cutoff = todayIn(school.timezone, now - s.selfieRetentionDays * 86_400_000);
      // Rows not handled yet and older than the cutoff. Handling a row (even one without a selfie) sets
      // selfieDeletedAt, which moves it out of this index range, so every run starts on new work.
      const old = await ctx.db.query("staffCheckIns")
        .withIndex("by_school_selfieDeletedAt_date", (q) => q.eq("schoolId", s.schoolId).eq("selfieDeletedAt", undefined).lt("date", cutoff))
        .take(500);
      for (const c of old) {
        if (c.selfieStorageId) await ctx.storage.delete(c.selfieStorageId);
        await ctx.db.patch(c._id, { selfieStorageId: undefined, selfieDeletedAt: now });
        if (++deleted >= 200) return { deleted };
      }
    }
    return { deleted };
  },
});
