# Shared contract — Teacher check-in, school-code login, platform console, trial

Who does what:

- **Backend + integration**: Convex functions, data model, security, tests, and the data hooks
  the screens call.
- **Apoorva (UI)**: the screens. Build against the hooks below. You never call Convex directly,
  and you never need backend access.

Status (5 Dec 2026): **backend for Parts A–E is on the dev deployment. Screens built locally (not committed):**

| Part | Screen | Code |
|---|---|---|
| A | Teacher check-in, principal review (baseline) | `src/features/attendance/check-in/*.tsx` |
| B | `/login`: School / Teacher / Student tabs + School code (code `PLATFORM` → operator sign-in) | `src/features/auth/login-screen.tsx` |
| C | Platform console: `/platform`, `/platform/schools`, `/platform/schools/new`, `/platform/schools/[schoolId]`, `/platform/requests`, `/platform/activity` | `src/features/platform/console/` |
| D | Trial pill (top bar) and trial-ending / read-only banner (principal/admin only), paused page (everyone) | `src/features/school-lifecycle/lifecycle-notice.tsx` (used by `app-shell.tsx`, `topbar.tsx`) |
| E | Settings → Licence tab (self-hosted schools; `/admin/settings#licence`) | `src/features/licence/licence-panel.tsx` |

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
| `region_mismatch` | Phone set to another region (VPN?) — the phone's time zone differs from the school's by 30+ min. Best-effort VPN / location-app signal: a web page cannot see a VPN directly, and a VPN that leaves the phone's region alone is not detected. The review row shows `deviceTimeZone`. |
| `synced_late` | Sent later (was offline) |
| `no_selfie` | No selfie |
| `school_location_unset` | School location not set |

---

### Phase 2 — face match + liveness (NOT built; planned)

Decided 5 Dec 2026: keep for later. Notes for when it starts:

- **Law first.** A face template is biometric (sensitive) personal data under India's DPDP Act 2023.
  Needs explicit, separate consent (a new consent version), a stated purpose, a retention limit,
  deletion when the teacher leaves, and a way to check in without it (fallback = today's flow + review).
- **Enrolment.** The principal approves one enrolment photo per teacher, taken in person at school.
  Store only the face *embedding* (a list of numbers), never extra photos; delete it when the teacher leaves.
- **Check-in.** On the phone: a short live prompt (blink, or turn the head left/right — random order)
  checked by an in-browser face-landmark model; then one still frame → embedding → compared with the
  enrolled one. No video is stored or sent. Result = new flags (`face_mismatch`, `liveness_failed`),
  still **flagged for review, never refused**, same as Phase 1.
- **Where it runs.** In the browser (works offline, nothing biometric leaves the phone except the
  match score), or on the server if phones are too slow — decide after testing on the school's cheapest phones.
- **Library.** Pick a maintained, self-hostable model (model files served from our own app, not a third-party CDN).
- **Tests.** Same pattern as Phase 1: pure scoring rules unit-tested; flags reviewed on the principal's page.

---

## Part B — SIH-style login with school code (backend, tests, hook + mock DONE locally — NOT yet on the dev deployment; the screen is the UI owner's)

Route: `/login` — the new form replaces the current one. Keep the demo-account helper: picking a persona should fill code `ASTER`, the Login ID, the password and the matching tab (persona `role` → tab).

UI: three tabs — **School** (admin), **Teacher**, **Student** — with the same fields:

| Field | Notes |
|---|---|
| School code | 3–10 letters/digits, starting with a letter, upper-case (e.g. `ASTER`). Prefilled from the last code used on this device. Hidden when `options.schoolCode === "hidden"`. |
| Login ID | School/Teacher: "Login ID" (`ADMIN-001`, `TCH-00012`); Student: "Scholar number". Labels/placeholders come from `LOGIN_TABS`. |
| Password | Show/hide toggle |

Hook: `src/features/auth/school-login.ts`

```ts
import { useSchoolLogin, LOGIN_TABS, SchoolLoginError } from "@/features/auth/school-login";
const { options, lookupSchool, signIn, rememberedCode, mode } = useSchoolLogin();

options        // { schoolCode: "required" | "hidden" } | undefined (loading)
await lookupSchool("aster")
// → { found: true, code: "ASTER", name, shortName, logoUrl: string|null, status: "active"|"suspended"|"archived", scoped: boolean }
// | { found: false }            (debounce ~350 ms while typing)
await signIn({ schoolCode, loginId, password, tab: "admin" | "teacher" | "student" })
// → "passwordChange"  (temporary password: page sends them to set a new one)
// → { role }          (signed in; the page's "signed in → workspace" effect routes them)
// throws SchoolLoginError with .code:
//   "SCHOOL_CODE_REQUIRED" | "SCHOOL_NOT_FOUND" | "SCHOOL_SUSPENDED" | "INVALID_CREDENTIALS" | "WRONG_ROLE_TAB"
//   .message is ready to show, e.g. "This is a teacher account — use the Teacher tab."
rememberedCode // last code used on this device ("" if none)
mode           // "mock" | "live"
```

- Show the school name under the code field once `lookupSchool` finds it; "No school has this code" when not.
- `WRONG_ROLE_TAB`: the hook signs the person out again before throwing.
- **Important:** `/login` currently redirects as soon as someone is signed in. That redirect must wait while `signIn` is running (e.g. skip it while a `signingIn` flag is true), otherwise a wrong-tab sign-in briefly lands on the dashboard before the tab check finishes.
- Errors never say whether the ID or the password was wrong.

### Running it locally

`NEXT_PUBLIC_MOCK_SCHOOL_LOGIN=1 npm run dev` (with the dev `.env.local`). The school lookup is mocked; signing in uses the real demo accounts.

| Mock code | Behaviour |
|---|---|
| `ASTER` | Aster Academy — the real demo school (plain IDs). All demo accounts sign in. |
| `BLUEBELL` | Active, school-scoped. (Lookup only — no real accounts behind it until the backend is deployed.) |
| `PAUSED` | Suspended → `SCHOOL_SUSPENDED` |
| anything else | `SCHOOL_NOT_FOUND` |

Use `mode === "mock"` to show a small "mock lookup" badge. Without the flag the hook is in live mode, which does not work yet because the live queries (`schools.signInOptions`, `schools.findBySchoolCode`) are not on the dev deployment yet. Going live needs a Convex push (owner's approval).

### How Login IDs stay unique across schools (backend)

- `schools.loginCode` (unique) + `schools.loginScope: "school"`. A scoped school stores every Login ID as `CODE.LOCALID` (e.g. `ASTER.TCH-00012`); people never type or see the prefix — sign-in joins code + ID (`convex/auth.ts`), so two schools can both issue `S1001`.
- Schools without `loginScope` (the existing school, self-hosted) keep plain IDs; no migration.
- `internal.schools.setLoginCode({ schoolId, code, scoped })` sets a code (audited). Scoping is refused once a school has accounts, and a scoped school's code is locked.
- Tests: `tests/convex/school-code-login.test.ts`.

## Part C — Platform console (backend, tests, hooks + mock DONE locally — NOT yet on the dev deployment; screens are the UI owner's)

Who: platform operators (our own team), never school staff. They sign in on the normal `/login` page with **School code `PLATFORM`** + their Login ID (`OPS-001`), or on a dedicated `/platform` sign-in page using `usePlatformSession().signIn`. Operators are created from the CLI only (see "Running it" below).

Hooks: `src/features/platform/platform-api.ts`

```ts
const session = usePlatformSession();
// session.status: "loading" | "signedOut" | "notOperator" | "passwordChangeRequired" | "signedIn"
// session.operator: { displayName, loginId: "OPS-001", schoolCode: "PLATFORM" } | null
// session.signIn({ loginId, password }) · session.signOut() · session.changePassword(current, next)

const rows = usePlatformSchools({ search?, status?: "active"|"trial"|"read_only"|"suspended" });
// [{ schoolId, code, name, city, state, status, reason, plan: "trial"|"paid"|"self_hosted",
//    trialEndsAt|null, daysLeft|null, students, teachers, createdAt, deleted: null|"purging"|"purged" }]

const school = usePlatformSchool(schoolId);   // undefined = loading, null = not found
// row fields + { lifecycle, board, phone, email, address, scopedLoginIds, modules: ModuleKey[],
//   admins: [{ displayName, loginId, status }], licence|null, lastExportAt|null,
//   exports: [{ exportId, createdAt, rows, bytes }], log: [{ at, action, summary, by }], canDelete }

const act = usePlatformActions();
await act.createSchool({ name, code, city, state, board?, adminName, adminEmail?, adminPhone?,
                         modules?: ModuleKey[], plan: "trial"|"paid", trialDays? /* default 120 */, leadId? })
// → { schoolId, schoolCode: "ASTER", adminLoginId: "ADMIN-001", temporaryPassword }  ← show ONCE with a copy button
await act.extendTrial(schoolId, days)        // trial schools only
await act.setPlan(schoolId, "paid" | "trial" | "self_hosted", trialDays?)
await act.makeReadOnly(schoolId, reason?)    // view + export only, until reactivated
await act.suspend(schoolId, reason?)         // no sign-in at all
await act.reactivate(schoolId)               // undoes read-only/suspend (an expired trial also needs extend or "paid")
await act.setModules(schoolId, modules)
await act.exportSchool(schoolId)             // → { url, rows, bytes } — download link (JSON lines)
await act.deleteSchool(schoolId, typedCode)  // only when school.canDelete (suspended + exported in the last 7 days)

const leads = usePlatformLeads(status?);     // website requests (MARKETING_SITE.md)
await act.updateLead(leadId, "new"|"contacted"|"converted"|"closed", note?)
const log = usePlatformAuditLog();           // everything operators did
```

Errors throw with `data.code` and a ready-to-show `data.message` (`INVALID_ARGUMENT` also has `data.fields`, e.g. `{ code: "Taken" }`).

| Screen | Uses |
|---|---|
| Sign-in / change first password | `usePlatformSession` |
| Schools list (search + status filter) | `usePlatformSchools` |
| Create school (from scratch or from a website request) | `act.createSchool` → show the one-time credentials |
| School detail + actions | `usePlatformSchool` + `act.*`; Delete only when `canDelete`, asking for the code to be typed |
| Website requests | `usePlatformLeads`, `act.updateLead`, "Create school" pre-filled from a request (`leadId`) |
| Activity | `usePlatformAuditLog` |

**Mock** (`NEXT_PUBLIC_MOCK_PLATFORM=1`): sign in with `OPS-001` + any password. Schools: ASTER (trial, 87 days left), BLUEBELL (paid), CEDAR (trial ended → read-only), PAUSED (suspended). Two website requests. Every action works in memory (a page refresh resets it).

## Part D — Trial / read-only / suspended (backend, tests, hook DONE locally)

Hook: `src/features/school-lifecycle/lifecycle.ts`

```ts
const lifecycle = useSchoolLifecycle();    // from the session; null for demo data / signed out
// { status: "active"|"trial"|"read_only"|"suspended", plan, reason, trialEndsAt, licenceExpiresAt,
//   daysLeft, readOnlySince, suspendsAt }
const canWrite = useCanWrite();            // false → disable save buttons
const notice = lifecycleNotice(lifecycle); // final copy: { kind: "pill"|"banner"|"page", tone, text, title? } | null
isReadOnlyError(e)                         // a save failed with SCHOOL_READ_ONLY → show the banner text
```

| `lifecycleNotice` | Show |
|---|---|
| `pill` | small pill in the top bar, e.g. "Trial · 87 days left" (trial with more than 14 days) |
| `banner` + `warning` | amber banner on every page: trial or licence ends within 14 days |
| `banner` + `danger` | red banner: read-only ("Trial ended — read-only. You can view and export, not change. Access ends on …") |
| `page` | full page: "This school's access is paused." (normally unreachable — suspended schools cannot sign in; the sign-in page already shows "access is paused" via the school-code lookup) |

Timeline (automatic, decided by dates on the server): trial **120 days** → **read-only 30 days** → **suspended**. Then an operator exports and deletes (Part C). Operators can extend, convert to paid, make read-only or suspend at any time.

The server enforces it whatever the UI shows: every change is refused with `SCHOOL_READ_ONLY` while read-only; marking notifications read and opening audited files still work; a suspended school gets no session.

**Mock**: `NEXT_PUBLIC_MOCK_LIFECYCLE=trial | trial_ending | read_only | suspended` forces that state for whoever is signed in (UI only — the server is unaffected).

### Due for deletion (Dec 2026)

Nothing is deleted automatically. A suspended school is listed as **due for deletion**
`SUSPENDED_KEEP_DAYS` (30) days after it was suspended — by the trial/licence dates, or by an
operator (`schools.suspendedAt`, set by `platform:suspend`, cleared on reactivation).
`listSchools` rows carry `deletionDueAt`; the console has a **Due for deletion** filter and the school
page says "Due for deletion on …" / "Due for deletion since … Export and delete." The operator then
exports and deletes (delete still needs: suspended + export in the last 7 days + typed school code).

## Part E — Licence for self-hosted schools (backend, tests, hook DONE locally)

A self-hosted school receives a licence text from us and pastes it into **Settings → Licence** (admins only).

Hook: `src/features/licence/use-licence.ts`

```ts
const { status, install } = useLicence();
// status: { lifecycle, licence: { licenceId, holder, issuedAt, expiresAt|null, modules, maxStudents|null, installedAt } | null,
//           activeStudents|null, overStudentLimit }
await install(licenceText)   // → { licenceId, expiresAt }; refused with a ready-to-show message
```

- Show: holder, valid until (or "No end date"), modules, student limit (warn when `overStudentLimit`).
- Installing works while read-only — that is how an expired school recovers.
- A school with plan "self_hosted" and no licence is read-only ("No licence installed").

**Mock** (`NEXT_PUBLIC_MOCK_LICENCE=1`): any text starting `ATRIUM-LICENCE-1.` installs a one-year licence.

### Running it (operator / provider)

CLI-only (internal functions). Each needs the owner's approval on a real deployment.

| Command | What it does |
|---|---|
| `npx convex run platform:createOperator '{"displayName":"Asha (Support)"}'` | New operator → `PLATFORM` / `OPS-001` / temporary password |
| `npx convex run platform:setOperatorStatus '{"loginId":"OPS-001","status":"disabled"}'` | Disable / enable an operator |
| `npx tsx scripts/licence/keygen.ts <private-key-file>` | Once: creates the signing key pair, prints `LICENCE_PUBLIC_KEY` |
| `npx tsx scripts/licence/sign.ts <private-key-file> '<payload JSON>'` | Issue a licence (payload format in `convex/model/licenceFormat.ts`) |
| `npx convex env set LICENCE_PUBLIC_KEY <value>` | On each self-hosted deployment |
| `npx convex run licence:installFromCli '{"licenceText":"ATRIUM-LICENCE-1...."}'` | Install when the admin cannot sign in |

A school created with `setup:initSchool` on a server that has `LICENCE_PUBLIC_KEY` starts on the
`self_hosted` plan (read-only until its licence is installed). Server setup (e.g. Airtel) is on hold
until the school confirms its hosting.

---

## Backend guarantees (so the UI doesn't need to)

- Every function checks the school and role on the server. The UI hiding a button is only cosmetic.
- Two schools never see each other's data (tested with two schools).
- Teacher selfies are deleted automatically after the school's retention days (daily job, 03:00 IST).
- Every time a principal/admin opens a check-in photo, it is recorded in the audit log (Audit log → Staff).
