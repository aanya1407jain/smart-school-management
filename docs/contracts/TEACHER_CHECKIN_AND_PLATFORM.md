# Shared contract — Teacher check-in, school-code login, platform console, trial

Who does what:

- **Backend + integration**: Convex functions, data model, security, tests, and the data hooks
  the screens call.
- **Apoorva (UI)**: the screens. Build against the hooks below. You never call Convex directly,
  and you never need backend access.

Status: **Part A is built and tested** (backend + hooks + mock + baseline screens).
Parts B–D are fixed contracts: build the screens against them. The backend follows in the
same shapes.

---

## How to run it locally (no backend access needed)

1. Use the shared **dev** `.env.local` (ask for it; it holds only the dev `NEXT_PUBLIC_CONVEX_URL`).
2. Add one line to `.env.local`:

   ```
   NEXT_PUBLIC_MOCK_CHECKIN=1
   ```

3. Run `npm install`, then `npm run dev`.
4. Open `/login` → **Try a demo account**:
   - **Principal** (admin) → *Teacher check-ins* in the sidebar.
   - **Teacher** → *Check in* in the sidebar.
5. Pages using mock data show a yellow badge: **"Mock data — not connected to the server"**.

### Mock scenarios (teacher page)

Add `?mock=<state>` to the URL to start in that state:

| `?mock=` | What you see |
|---|---|
| `new` (default) | Consent notice first |
| `ready` | Consent done, ready to check in |
| `ok` | Already checked in (green) |
| `flagged` | Checked in, waiting for principal (amber, with reasons) |
| `rejected` | Principal rejected it (red, with note) |
| `disabled` | Principal hasn't turned check-in on |
| `no_teacher` | Account isn't a teacher |
| `unset` | (admin page) School location not set yet |

Force the result of pressing **Check in** with `?mockResult=ok|flagged|queued|error`.

Mock state lives in memory for the tab. The principal page and the teacher page share it until
you reload.

---

## Part A — Teacher check-in (DONE: backend, hooks, baseline screens)

Files (all under `src/features/attendance/check-in/`):

| File | Owner | What |
|---|---|---|
| `contract.ts` | backend | Types (derived from Convex), flag/status labels, limits, consent text |
| `hooks.ts` | backend | `useTeacherCheckIn`, `useCheckInReview`, `useCheckInSettings` (mock or live) |
| `device.ts` | backend | `readLocation()`, `compressSelfie()` (~50 KB JPEG), offline queue |
| `mock.ts` | backend | Mock data + scenarios |
| `teacher-check-in.tsx` | **UI** | Teacher screen — baseline works; **restyle / rebuild freely** |
| `admin-check-ins.tsx` | **UI** | Principal screen — baseline works; **restyle / rebuild freely** |

Pages: `src/app/teacher/attendance/check-in/page.tsx` and `src/app/admin/attendance/check-ins/page.tsx`.
Nav entries already exist.

**Rule:** in the UI files, import only from `./contract`, `./hooks`, `./device` and `@/components/ui`.
If you need a field that isn't there, ask. Don't add it in the mock only.

### A1. Teacher screen — `useTeacherCheckIn()`

```ts
const { data, acceptConsent, submit, queued } = useTeacherCheckIn();
```

`data` is `undefined` while loading, then one of:

```ts
{ available: false, reason: "not_enabled" | "no_teacher_record" }
{
  available: true,
  rules: { latitude, longitude, radiusM, selfieRequired, selfieRetentionDays },
  consentGiven: boolean,
  consentVersion: number,
  today: null | { checkInId, status: "ok"|"flagged"|"approved"|"rejected", flags: CheckInFlag[],
                  checkedInAt: number, distanceM: number|null, reviewNote: string|null },
}
```

Screen states (in order):

1. **Loading**.
2. **Unavailable** — not turned on / not a teacher.
3. **Consent** — show `CONSENT_NOTICE.points`, button → `await acceptConsent()`.
4. **Ready** — location status + camera + "Check in now".
   - Location: `await readLocation()` → `{latitude, longitude, accuracyM}`. It rejects with
     `"denied" | "unsupported" | "unavailable" | "timeout"`; show help text for each.
   - Camera: `getUserMedia({ video: { facingMode: "user" } })` → `<video>`.
     Then `await compressSelfie(videoEl)` → `Blob` (~50 KB). Show a preview + Retake.
   - Submit: `await submit({ location: reading | null, selfie: blob | null })`.
5. **Result** — `submit` returns either:
   - `{ queued: true }` → "Saved offline, will send automatically".
   - `{ checkInId, date, status, flags, distanceM }` → show `STATUS_LABEL[status]`.
     If `flagged`, list `FLAG_LABEL[f]` for each flag ("Your principal will review this").
6. **Already checked in today** (`data.today` not null) → same result card.
7. `queued` not null → banner "Your check-in from HH:MM will be sent when online".

Errors: `submit` throws for refusals ("already checked in", "accept the notice first", …).
Show `errorMessage(e)` in a toast.

**Never block the teacher.** No location or no photo still submits; the server flags it.

### A2. Principal screen — settings: `useCheckInSettings()`

```ts
const { settings, save } = useCheckInSettings();
// settings: { configured, enabled, latitude|null, longitude|null, radiusM, selfieRequired, selfieRetentionDays, updatedAt|null }
await save({ enabled, latitude?, longitude?, radiusM, selfieRequired, selfieRetentionDays });
```

- "Use my current location" → `readLocation()` → fill lat/long, then Save.
- Radius slider uses `CHECK_IN_UI.radiusM`: min 50, max 1000, step 10, default 150.
- Retention: 1–365 days (default 30).
- Turning on without a location → error "Save the school's location before turning check-in on."
- A map preview is optional; no map key is needed for the first version.

### A3. Principal screen — review: `useCheckInReview(date)`

```ts
const { day, review, openSelfie } = useCheckInReview("2026-12-03");
// day: { date, counts: { teachers, checkedIn, flagged, notCheckedIn }, rows: CheckInRow[] }
// CheckInRow: { teacherId, name, employeeId, checkIn: null | {
//    checkInId, status, flags, checkedInAt, receivedAt, distanceM, accuracyM, latitude, longitude,
//    hasSelfie, selfieDeleted, reviewedAt|null, reviewNote|null } }
await review({ checkInId, decision: "approve" | "reject", note? }); // note REQUIRED for reject
const photo = await openSelfie(checkInId);
// → { url, teacherName, employeeId, date, checkedInAt }  — url is short-lived; don't store it
```

**Photos (privacy rule):** the list has no photo URLs, only `hasSelfie`.

- A photo is fetched only when the principal taps **View** (`openSelfie`).
- Every call is written to the audit log ("Viewed X's check-in photo"), so call it only on a real
  tap. Never call it to show thumbnails or to prefetch.
- Show it large, in a modal or full screen, with the teacher's name, time, distance and flags.
  Approve/Reject buttons sit right there.
- Say in the viewer that viewing is recorded.
- Teachers can never open photos. Only users with `staff:manage` can.

- Rows arrive sorted: flagged first, then checked in, then not checked in.
- Approve → teacher marked **present**. Reject → **absent** (needs a reason). Show this in the UI.
- `hasSelfie: false` + `selfieDeleted: true` → "Photo deleted (older than N days)"; `selfieDeleted: false` → "No photo".
- **Manual attendance** for teachers who didn't check in: link to the existing
  *Teachers & Staff → Staff attendance* page. It already works, so don't rebuild it.

### Flags (what each means)

| flag | Principal label |
|---|---|
| `outside_radius` | Outside the school area |
| `no_location` | No location shared |
| `low_accuracy` | Location not precise (worse than 150 m) |
| `suspicious_accuracy` | Location looks simulated (too perfect) |
| `impossible_jump` | Moved impossibly fast since last check-in |
| `clock_mismatch` | Phone clock is wrong (>10 min) |
| `synced_late` | Sent later (was offline) |
| `no_selfie` | No selfie |
| `school_location_unset` | School location not set |

---

## Part B — SIH-style login with school code (CONTRACT; backend next)

Route: `/login` (replaces the current form; keep the demo-account helper).

UI: three tabs — **School (Admin)**, **Teacher**, **Student**. Each tab has the same fields:

| Field | Notes |
|---|---|
| School code | 4–10 chars, upper-case, e.g. `ASTER`. Remember the last one on the device. |
| Login ID | Admin: `ADMIN-001`; Teacher: `TCH-00012`; Student: scholar number |
| Password | Show/hide toggle |

Hook (will be in `src/features/auth/login-contract.ts`):

```ts
const { signIn, lookupSchool } = useSchoolLogin();
await lookupSchool("ASTER") // → { found: true, name: "Aster Academy", logoUrl: string|null, status: "active"|"trial"|"read_only"|"suspended" } | { found: false }
await signIn({ schoolCode, loginId, password, role: "admin" | "teacher" | "student" })
// throws: "INVALID_CREDENTIALS" | "SCHOOL_NOT_FOUND" | "SCHOOL_SUSPENDED" | "WRONG_ROLE_TAB"
```

- Show the school name under the code field once `lookupSchool` finds it.
- `WRONG_ROLE_TAB`: "This is a teacher account — use the Teacher tab."
- Errors never say whether the ID or the password was wrong.
- Self-hosted builds (one school): hide the School code field (`useSchoolLogin().singleSchool === true`).

## Part C — Platform console (CONTRACT; backend next)

Hidden route: `/platform` (separate login for platform operators; not linked anywhere).

| Screen | Data |
|---|---|
| Schools list | `{ schoolId, code, name, status, plan: "trial"|"paid"|"self_hosted", trialEndsAt|null, students, teachers, createdAt }[]` + search + status filter |
| Create school | form: `name, code, city, state, board, adminName, adminPhone, modules: ModuleKey[], plan, trialDays (default 120)` → returns `{ schoolId, adminLoginId, tempPassword }` (show once, copy button) |
| School detail | info + actions: **Extend trial** (+days), **Make read-only**, **Suspend**, **Reactivate**, **Export data** (downloads zip), **Delete** (type the code to confirm; only after export) |
| Modules | toggle per school: `students, academics, attendance, finance, administration` |

## Part D — Trial screens (CONTRACT; backend next)

The session will expose `school.lifecycle`:

```ts
{ status: "active" | "trial" | "read_only" | "suspended", trialEndsAt: number|null, daysLeft: number|null, readOnlySince: number|null }
```

| Status | UI |
|---|---|
| `trial`, daysLeft > 14 | small pill in the top bar "Trial · N days left" |
| `trial`, daysLeft ≤ 14 | amber banner on every page "Your trial ends on DATE. Contact us to continue." |
| `read_only` | red banner "Trial ended — read-only. You can view and export, not change." Disable save buttons (hook: `useCanWrite()` → false) |
| `suspended` | full page `/suspended`: "This school's access is paused." + contact + (admin only) "Download your data" |

Timeline: 4 months trial → read-only for 30 days → suspended → data exported and deleted
after notice.

---

## Backend guarantees (so the UI doesn't need to)

- Every function checks the school and role on the server. The UI hiding a button is only cosmetic.
- Two schools never see each other's data (tested with two schools).
- Teacher selfies are deleted automatically after the school's retention days (daily job, 03:00 IST).
- Every time a principal/admin opens a check-in photo, it is recorded in the audit log (Audit log → Staff).
