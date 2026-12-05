/**
 * Teacher check-in — mock backend for building screens without Convex.
 * Same shapes as the real functions (see contract.ts). State lives in memory for
 * the tab, so the teacher and principal pages see each other's changes.
 *
 * Pick a starting state with `?mock=` in the URL:
 *   new (default) · ready · ok · flagged · rejected · disabled · no_teacher · unset
 * Force a result of the next check-in with `?mockResult=ok|flagged|queued|error`.
 */
import type { Id } from "@convex/_generated/dataModel";
import type { CheckInDay, CheckInFlag, CheckInResult, CheckInRow, CheckInSettings, MyCheckIn, OpenedSelfie, SaveCheckInSettingsArgs } from "./contract";
import { CHECK_IN_UI } from "./contract";
import type { LocationReading } from "./device";

type Listener = () => void;
const SCHOOL = { latitude: 23.2599, longitude: 77.4126 };
const id = <T extends string>(s: string) => s as unknown as Id<T & never>;
/** A local placeholder "selfie" (initials on a tinted square) so mock mode makes no network calls. */
const selfie = (name: string) => {
  const initials = name.split(" ").map((w) => w[0]).join("").slice(0, 2);
  const hue = [...name].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240"><rect width="240" height="240" fill="hsl(${hue} 45% 82%)"/><text x="120" y="140" font-family="sans-serif" font-size="72" text-anchor="middle" fill="hsl(${hue} 40% 30%)">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
};
const param = (k: string) => (typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get(k));
const delay = (ms = 600) => new Promise((r) => setTimeout(r, ms));
const at = (h: number, m: number) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.getTime(); };

type State = { settings: CheckInSettings; consent: boolean; noTeacher: boolean; rows: CheckInRow[] };

function seedRows(): CheckInRow[] {
  const row = (n: number, name: string, c: Partial<NonNullable<CheckInRow["checkIn"]>> | null): CheckInRow => ({
    teacherId: id<"teachers">(`t${n}`), name, employeeId: `TCH-0000${n}`,
    checkIn: c && {
      checkInId: id<"staffCheckIns">(`c${n}`), status: "ok", flags: [], checkedInAt: at(7, 40 + n), receivedAt: at(7, 40 + n),
      distanceM: 30 + n * 7, accuracyM: 12, deviceTimeZone: null, latitude: SCHOOL.latitude, longitude: SCHOOL.longitude,
      hasSelfie: true, selfieDeleted: false, reviewedAt: null, reviewNote: null, ...c,
    },
  });
  return [
    row(1, "Anita Sharma", { status: "flagged", flags: ["outside_radius"], distanceM: 2140, accuracyM: 18 }),
    row(2, "Rakesh Verma", { status: "flagged", flags: ["synced_late", "low_accuracy"], distanceM: 120, accuracyM: 220, checkedInAt: at(7, 55), receivedAt: at(9, 10) }),
    row(3, "Meena Iyer", {}),
    row(4, "Sunil Patel", { status: "approved", flags: ["no_selfie"], hasSelfie: false, reviewedAt: at(9, 0), reviewNote: "Camera broken, saw him in staff room" }),
    row(5, "Kavita Joshi", null),
    row(6, "Imran Khan", null),
  ];
}

function initial(): State {
  const scenario = param("mock") ?? "new";
  const settings: CheckInSettings = {
    configured: scenario !== "unset", enabled: scenario !== "disabled" && scenario !== "unset",
    latitude: scenario === "unset" ? null : SCHOOL.latitude, longitude: scenario === "unset" ? null : SCHOOL.longitude,
    radiusM: CHECK_IN_UI.radiusM.default, selfieRequired: true, selfieRetentionDays: 30, updatedAt: scenario === "unset" ? null : Date.now(),
  };
  const rows = seedRows();
  // "Me" is teacher 6 (not checked in yet) unless the scenario says otherwise.
  const me = rows[5];
  if (scenario === "ok") me.checkIn = { ...rows[2].checkIn!, checkInId: id<"staffCheckIns">("c6") };
  if (scenario === "flagged") me.checkIn = { ...rows[0].checkIn!, checkInId: id<"staffCheckIns">("c6") };
  if (scenario === "rejected") me.checkIn = { ...rows[0].checkIn!, checkInId: id<"staffCheckIns">("c6"), status: "rejected", reviewedAt: Date.now(), reviewNote: "You were not at school" };
  return { settings, consent: scenario !== "new", noTeacher: scenario === "no_teacher", rows };
}

let state: State | null = null;
const listeners = new Set<Listener>();
const get = () => (state ??= initial());
const set = (fn: (s: State) => State) => { state = fn(get()); listeners.forEach((l) => l()); };
export const subscribe = (l: Listener) => { listeners.add(l); return () => listeners.delete(l); };

// ------------------------------------------------------------ "queries"

export function myCheckIn(): MyCheckIn {
  const s = get();
  if (s.noTeacher) return { available: false, reason: "no_teacher_record" };
  if (!s.settings.enabled) return { available: false, reason: "not_enabled" };
  const c = s.rows[5].checkIn;
  return {
    available: true,
    rules: { latitude: s.settings.latitude, longitude: s.settings.longitude, radiusM: s.settings.radiusM, selfieRequired: s.settings.selfieRequired, selfieRetentionDays: s.settings.selfieRetentionDays },
    consentGiven: s.consent, consentVersion: 1,
    today: c && { checkInId: c.checkInId, status: c.status, flags: c.flags, checkedInAt: c.checkedInAt, distanceM: c.distanceM, reviewNote: c.reviewNote },
  };
}

export function checkInsByDate(date: string): CheckInDay {
  const rows = [...get().rows];
  const rank = (r: CheckInRow) => (!r.checkIn ? 2 : r.checkIn.status === "flagged" ? 0 : 1);
  rows.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return {
    date, rows,
    counts: { teachers: rows.length, checkedIn: rows.filter((r) => r.checkIn).length, flagged: rows.filter((r) => r.checkIn?.status === "flagged").length, notCheckedIn: rows.filter((r) => !r.checkIn).length },
  };
}

export const checkInSettings = (): CheckInSettings => get().settings;

// ------------------------------------------------------------ "mutations"

export async function acceptConsent() {
  await delay(300);
  set((s) => ({ ...s, consent: true }));
}

export async function checkIn(args: { location: LocationReading | null; selfie: Blob | null }): Promise<CheckInResult> {
  await delay(900);
  const forced = param("mockResult");
  if (forced === "error") throw new Error("Mock: the server refused the check-in.");
  if (forced === "queued") return { queued: true };
  const s = get();
  const flags: CheckInFlag[] = [];
  if (!args.location) flags.push("no_location");
  if (s.settings.selfieRequired && !args.selfie) flags.push("no_selfie");
  if (forced === "flagged" && !flags.length) flags.push("outside_radius");
  const status = flags.length ? "flagged" : "ok";
  const checkInId = id<"staffCheckIns">("c6");
  const now = Date.now();
  if (args.selfie) uploaded.set("c6", URL.createObjectURL(args.selfie));
  const distance = !args.location ? null : forced === "flagged" ? 2140 : 42;
  set((st) => ({
    ...st,
    rows: st.rows.map((r, i) => i !== 5 ? r : {
      ...r, checkIn: {
        checkInId, status, flags, checkedInAt: now, receivedAt: now, distanceM: distance,
        accuracyM: args.location?.accuracyM ?? null, deviceTimeZone: null, latitude: args.location?.latitude ?? null, longitude: args.location?.longitude ?? null,
        hasSelfie: !!args.selfie, selfieDeleted: false, reviewedAt: null, reviewNote: null,
      },
    }),
  }));
  return { checkInId, date: new Date().toISOString().slice(0, 10), status, flags, distanceM: distance };
}

/** Photos taken in mock mode (by check-in id); seeded rows use a generated placeholder. */
const uploaded = new Map<string, string>();

/** Mock of openCheckInSelfie: the real one also writes an audit entry. */
export async function openSelfie(checkInId: Id<"staffCheckIns">): Promise<OpenedSelfie> {
  await delay(300);
  const row = get().rows.find((r) => r.checkIn?.checkInId === checkInId);
  if (!row?.checkIn?.hasSelfie) throw new Error("Photo not found.");
  const url = uploaded.get(String(checkInId)) ?? selfie(row.name);
  console.info(`[mock audit] staff_attendance.check_in_selfie_viewed — ${row.name}`);
  return { url, teacherName: row.name, employeeId: row.employeeId, date: new Date().toISOString().slice(0, 10), checkedInAt: row.checkIn.checkedInAt };
}

export async function reviewCheckIn(args: { checkInId: Id<"staffCheckIns">; decision: "approve" | "reject"; note?: string }) {
  await delay(400);
  if (args.decision === "reject" && !args.note?.trim()) throw new Error("Add a short reason when rejecting a check-in.");
  const status = args.decision === "approve" ? "approved" as const : "rejected" as const;
  set((s) => ({ ...s, rows: s.rows.map((r) => r.checkIn?.checkInId === args.checkInId ? { ...r, checkIn: { ...r.checkIn, status, reviewedAt: Date.now(), reviewNote: args.note?.trim() || null } } : r) }));
  return { checkInId: args.checkInId, status };
}

export async function saveSettings(a: SaveCheckInSettingsArgs): Promise<CheckInSettings> {
  await delay(400);
  if (a.enabled && a.latitude === undefined) throw new Error("Save the school's location before turning check-in on.");
  if (a.radiusM < CHECK_IN_UI.radiusM.min || a.radiusM > CHECK_IN_UI.radiusM.max) throw new Error("The radius must be between 50 and 1000 metres.");
  set((s) => ({ ...s, settings: { configured: true, enabled: a.enabled, latitude: a.latitude ?? null, longitude: a.longitude ?? null, radiusM: a.radiusM, selfieRequired: a.selfieRequired, selfieRetentionDays: a.selfieRetentionDays, updatedAt: Date.now() } }));
  return get().settings;
}
