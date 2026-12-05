# Brief — Public website (marketing) for Atrium

**For:** Apoorva and Trisha (website pages and screens).
**Backend parts** (lead form, public module list): built by the backend lead and on the dev deployment. Hooks with mocks are in `src/features/marketing/site-api.ts` (§11).
**Status (5 Dec 2026):** website built locally (not committed): home sections, `/features` + 5 module pages, `/pricing`, `/faq`, `/get-started`. Code: `src/features/landing/more.tsx`, `src/features/marketing/*`. Backend + hooks on dev.

---

## 1. The goal

Today `/` speaks to people who already have an account ("Sign in with the Login ID from your school office"). A principal or school owner who is *shopping* cannot learn:

- what Atrium covers,
- how a school gets started,
- what it costs, or how to try it,
- how to contact us.

The site must answer all four within one scroll and give them a clear next step: **Start a free trial** or **Book a demo**.

## 2. Ground rules

1. **Do not change the design.** Keep the theme, colours, type, components and motion. New sections reuse what `src/features/landing/` already has (`Reveal`, `Tile`, the mini previews, `AppIcon`, the existing buttons).
2. **Every claim must be true today.** Our edge over competitors is being credible. Their sites contradict themselves, for example "500+ schools" in one place and "2,000+" in another, and "ISO certified" with no detail.
   - No made-up numbers, ratings, testimonials or client logos. Leave proof slots empty or hidden until we have real pilot schools.
   - No "100% secure", "ISO", "99.9% uptime" or "AI-powered" unless the backend lead confirms it.
3. **Do not promise features we decided against:**
   - no parent accounts, parent app or parent portal (decision of 22 Oct 2026: roles are Admin, Teacher and Student only);
   - no payroll or HR beyond staff attendance and leave;
   - no bus GPS, biometric or RFID hardware;
   - no Hindi or other-language interface (English only today).
4. **Fix the existing copy:** the Modules section says marking a student absent updates "the parent portal". Change it to something true, e.g. "the student's portal, the report and the principal's dashboard all update."
5. Don't name competitors anywhere on the site.

## 3. Pages

| Route | Page | Priority |
|---|---|---|
| `/` | Home (extended, see §4) | P0 |
| `/features` | All modules overview | P1 |
| `/features/students`, `/features/academics`, `/features/attendance`, `/features/fees`, `/features/administration` | One page per module (§5) | P1 |
| `/pricing` | Plans and trial (§6) | P1 — wording needs an owner decision |
| `/get-started` | Trial / demo form (§7) | P0 |
| `/faq` | Can also be a home-page section only | P2 |
| `/security` | Optional longer version of the security section | P2 |
| `/login` | Unchanged entry point for existing users | — |

Nav (signed out): **Features · Pricing · FAQ · Sign in · [Start free trial]** (primary button).
Signed-in visitors keep today's behaviour: they go straight to their workspace.

## 4. Home page — section order

Existing sections are marked *(keep)*.

1. **Hero** *(keep)*. Add a primary **Start free trial** button and a secondary **Book a demo** button. Keep "Sign in" as a smaller link for existing users. The sub-line should say *who it's for*, e.g. "School management for principals, teachers and students — attendance, fees, exams and more in one place."
2. **The daily problems** *(new)*. 4–6 short cards in the school's own words, each pointing to a module:
   - attendance registers kept on paper, so totals take a day;
   - fee dues tracked in a notebook;
   - not knowing which teachers are actually on campus;
   - report cards that take a week of copying marks;
   - notices that never reach students;
   - timetable clashes found on Monday morning.
3. **Ask Atrium (⌘K)** *(keep)*.
4. **Modules** *(keep the 5 visual tiles)*. Add below them a compact grid of **everything included** (list in §5), with one outcome-style line per item and a link to the module page.
5. **Teacher check-in** *(new highlight)*: selfie plus location check, reviewed by the principal. It is a strong differentiator; reuse the check-in visuals.
6. **One school, three views** *(keep)*: Principal / Teacher / Student.
7. **How you get started** *(new)*, three steps:
   1. we set up your school and its school code;
   2. you import students and staff from a spreadsheet;
   3. teachers and students sign in with *School code + Login ID*, and it installs on any phone like an app.
8. **Strict where it matters** *(keep)*. Only these claims, all true today:
   - every request is checked on the server, not just hidden in the interface;
   - an audit log of who changed what;
   - each school's data is kept separate from every other school;
   - your school's data can be exported.
9. **Pricing teaser** *(new)*: "Free trial → yearly licence", linking to `/pricing`.
10. **FAQ** *(new, §8)*.
11. **Closing** *(keep)*. Change the action to **Start free trial** / **Book a demo**, with Sign in secondary.
12. **Footer** *(keep)*. Add Features, Pricing, FAQ, Contact, Privacy and Terms links. The legal pages need owner-supplied text.

**Proof slot** (hidden for now): when we have pilot schools, add named schools and real numbers between sections 6 and 7. Do not fill it with placeholders on the live site.

## 5. Module pages — the 5 modules we actually sell

Schools are licensed per module (the same 5 the backend switches on and off), so the website must use exactly these names.

Each page follows the same pattern:
- the problem;
- what's included, as a list;
- what changes for the school, as 3 outcomes;
- 3–5 FAQs;
- the call to action.

| Page | Module | What's included (true today) |
|---|---|---|
| `/features/students` | **Student Management** | Admissions; the student list with totals; enrolment, transfers and withdrawals; promotions to the next class; spreadsheet import; student documents; certificates students can view |
| `/features/academics` | **Academics & Examinations** | Exams and marks entry; results and report cards; clash-free timetable for classes and teachers; homework that students see on their phones; teacher remarks |
| `/features/attendance` | **Attendance & Operations** | 10-second class registers (present / late / absent / leave); staff attendance and leave; **teacher check-in with selfie + location**, reviewed by the principal; low-attendance lists |
| `/features/fees` | **Accounts & Finance** | Fee structures and concessions; payments with numbered receipts; balances and dues by class; fee reports; automatic due reminders |
| `/features/administration` | **Administration & Insights** | Notices and events; school reports and dashboards |

**Included with every module:**
- sign-in accounts issued by the school (School code + Login ID);
- roles and permissions;
- notifications;
- the audit log;
- Ask Atrium (⌘K);
- install-as-app on phones.

Outcome wording should be specific and modest, e.g. "See who hasn't paid, by class, in one screen" — not "Collect 100% of fees".

## 6. Pricing page

Needs an owner/mentor decision before real numbers go live. The structure is fixed by the client requirements:

- **Free trial**: a full-featured school for a limited period. The length is decided by the backend (trial lifecycle, Part D).
- **Yearly licence**: priced by number of students and/or modules (to be decided).
- **Contact us** for groups of schools.

Until numbers are decided, show the three tiers with "Talk to us" instead of a price. Never show a price that isn't approved.

## 7. Get started form (`/get-started`)

One form with a toggle: **Start free trial** | **Book a demo**.

| Field | Required | Notes |
|---|---|---|
| Your name | yes | |
| Role | yes | Principal / Owner / Administrator / Teacher / Other |
| School name | yes | |
| City, State | yes | |
| Approx. number of students | yes | <300 / 300–1,000 / 1,000–3,000 / 3,000+ |
| Phone | yes | Indian mobile, 10 digits |
| Email | yes | |
| Modules you're interested in | no | Checkboxes for the 5 modules (an idea taken from the competitor's "what would you like to improve first?") |
| Message | no | |

- After submitting: a thank-you state saying what happens next ("We'll contact you within one working day").
- Show a calm error message if sending fails.
- No CAPTCHA puzzle. Spam is handled on the server.

## 8. FAQ — questions and answers we can give truthfully

Answers marked *[confirm]* need the owner to confirm before going live.

- **How long does setup take?** *[confirm]* Your school is set up for you; you import students and staff from a spreadsheet, and teachers can start the same week.
- **Can you move our existing data?** Students and staff are imported from Excel/CSV. *[confirm whether we do it for them]*
- **Is our data safe?** Every request is checked on the server, each school's data is separate, and every change is recorded in an audit log.
- **Do teachers need training?** Each screen is built for one daily job (take the register, enter marks). *[confirm what training we offer]*
- **Does it work on phones?** Yes — it runs in the browser and installs on the home screen like an app. No app-store download is needed.
- **Can parents log in?** Not as separate accounts. Students sign in with their scholar number and see their own attendance, homework, results and fees.
- **What if someone forgets their password?** The school office resets it.
- **Can we choose only some modules?** Yes, modules are licensed separately. *[confirm pricing model]*

## 9. SEO basics

- A unique `<title>` and meta description per page. Module pages use plain search words, e.g. "School fee management software — Atrium".
- One `<h1>` per page.
- Real text, not text inside images.
- Descriptive alt text.
- Fast pages: the existing site is already light, so keep it that way.

## 10. What not to copy from competitors

- Dead buttons (`href="#"`) and placeholder text left on the live site.
- Walls of 40–65 module tiles with filler descriptions.
- Statistics, ratings or certifications that can't be backed up.
- Leads that go only to WhatsApp or phone with no record kept. We capture every lead in the form.

---

## 11. Backend contracts (DONE locally — `src/features/marketing/site-api.ts`)

Build against the mock (`NEXT_PUBLIC_MOCK_SITE=1`, automatic without a Convex URL); the live functions (`convex/leads.ts`, `convex/site.ts`) replace it without UI changes once deployed.

### 11a. `useLeadForm()` — the Get started form

```ts
const { submit } = useLeadForm();
await submit({
  kind: "trial" | "demo",
  name, role, schoolName, city, state,
  studentBand: "lt300" | "300_1000" | "1000_3000" | "gt3000",
  phone, email,
  modules?: ("students" | "academics" | "attendance" | "fees" | "administration")[],
  message?,
});
// resolves { ok: true }
// throws Error with .code: "INVALID_INPUT" (with field) | "RATE_LIMITED" | "UNAVAILABLE"
```

- Errors are `LeadFormError` with `.code` and a ready-to-show `.message` (`.field` for `INVALID_INPUT`).
- Render a hidden, empty input named `website` and pass its value as `website` — a spam trap (bots fill it; the request is silently dropped).
- Helpers exported for the form: `STUDENT_BANDS`, `LEAD_ROLES`.
- **Mock:** resolves after 600 ms. Email `fail@example.com` throws `UNAVAILABLE`; `limit@example.com` throws `RATE_LIMITED`.
- **Backend:** public Convex mutation (no sign-in). Server-side checks: formats and lengths, Indian mobile numbers, at most 3 requests per email/phone a day, 60 site-wide per hour. Requests appear in the platform console (`usePlatformLeads`), where an operator can create the school straight from one.

### 11b. Self-serve trial

Decision taken in the backend: a trial is **not** created automatically from an anonymous web form (it would let anyone create schools and spam accounts). "Start free trial" submits the lead form with `kind: "trial"`; an operator creates the school from that request in one step (Part C, `createSchool({ leadId })`) and sends the admin their sign-in. Trial facts for the page: `useTrialFacts()` → `{ trialDays: 120, readOnlyDaysAfterTrial: 30 }`.

### 11c. `usePublicModules()` — the module list

```ts
const modules = usePublicModules();
// [{ key, label, description }]  — the 5 sellable modules, in display order
```

This keeps the website's module names in step with what the product actually licenses.

---

## 12. Open decisions (owner / mentor)

1. Trial length: built as 120 days + 30 days read-only (from the existing contract) — confirm, or tell the backend lead the new numbers.
2. Pricing model and whether to show prices publicly.
3. Who answers leads, and the response-time promise shown after the form.
4. Privacy policy and terms text.
5. Whether we offer data migration and training as a service (FAQ answers).
