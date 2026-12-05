/**
 * Teacher check-in — the shared contract between the backend (convex/staffCheckIn.ts)
 * and the screens. Types come straight from the Convex functions, so a backend
 * change shows up here as a type error. Screens import only from this folder
 * (contract.ts, hooks.ts, device.ts), never from Convex directly.
 *
 * Doc: docs/contracts/TEACHER_CHECKIN_AND_PLATFORM.md
 */
import type { FunctionReturnType } from "convex/server";
import type { api } from "@convex/_generated/api";

/** Teacher screen data (`myCheckIn`). */
export type MyCheckIn = FunctionReturnType<typeof api.staffCheckIn.myCheckIn>;
export type MyCheckInAvailable = Extract<MyCheckIn, { available: true }>;
export type TodayCheckIn = NonNullable<MyCheckInAvailable["today"]>;

/** Principal review page data (`checkInsByDate`). */
export type CheckInDay = FunctionReturnType<typeof api.staffCheckIn.checkInsByDate>;
export type CheckInRow = CheckInDay["rows"][number];

/** One opened check-in photo (`openCheckInSelfie`); every open is recorded in the audit log. */
export type OpenedSelfie = FunctionReturnType<typeof api.staffCheckIn.openCheckInSelfie>;

/** School check-in settings (`checkInSettings` / `saveCheckInSettings`). */
export type CheckInSettings = FunctionReturnType<typeof api.staffCheckIn.checkInSettings>;
export type SaveCheckInSettingsArgs = {
  enabled: boolean;
  latitude?: number;
  longitude?: number;
  radiusM: number;
  selfieRequired: boolean;
  selfieRetentionDays: number;
};

/** What the teacher's check-in returned (`checkIn`), or that it was saved offline. */
export type CheckInResult =
  | (FunctionReturnType<typeof api.staffCheckIn.checkIn> & { queued?: false })
  | { queued: true };

export type CheckInStatus = TodayCheckIn["status"]; // "ok" | "flagged" | "approved" | "rejected"
export type CheckInFlag = TodayCheckIn["flags"][number];

/** Plain-language labels for the flags (shown to the principal; softer text to the teacher). */
export const FLAG_LABEL: Record<CheckInFlag, string> = {
  no_location: "No location shared",
  outside_radius: "Outside the school area",
  low_accuracy: "Location not precise",
  suspicious_accuracy: "Location looks simulated",
  impossible_jump: "Moved impossibly fast since last check-in",
  clock_mismatch: "Phone clock is wrong",
  region_mismatch: "Phone set to another region (VPN?)",
  synced_late: "Sent later (was offline)",
  no_selfie: "No selfie",
  school_location_unset: "School location not set",
};

export const STATUS_LABEL: Record<CheckInStatus, string> = {
  ok: "Checked in",
  flagged: "Waiting for principal",
  approved: "Approved by principal",
  rejected: "Rejected by principal",
};

/** Limits the UI should enforce too (the server enforces them anyway). */
export const CHECK_IN_UI = {
  radiusM: { min: 50, max: 1000, step: 10, default: 150 },
  selfieRetentionDays: { min: 1, max: 365, default: 30 },
  /** Target selfie size after compression. */
  selfieTargetBytes: 50_000,
  selfieMaxSide: 480,
} as const;

/** The consent notice the teacher accepts (version must match the server). */
export const CONSENT_NOTICE = {
  version: 1,
  title: "Before you check in",
  points: [
    "When you press Check in, the app reads your phone's location once and takes one small photo of you.",
    "Location is used only to confirm you are at school. We do not track you at any other time.",
    "Your photo is seen only by the principal/admin and is deleted automatically after the number of days your school has set (normally 30).",
    "If something looks unusual, your check-in is not refused — the principal reviews it.",
    "You can ask the principal to mark your attendance manually instead.",
  ],
} as const;
