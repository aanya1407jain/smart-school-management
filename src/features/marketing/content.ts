/**
 * Public website copy (contract: docs/contracts/MARKETING_SITE.md §4–§8).
 * Every line here must be true of the product today: no numbers, ratings,
 * logos or certifications we cannot back up, and nothing we decided against
 * (parent accounts, payroll, GPS/biometric hardware, other languages).
 */
import type { ModuleKey } from "@convex/core/modules";
import type { AppIconName } from "@/components/icons/app-icon";

export type FeaturePage = {
  slug: "students" | "academics" | "attendance" | "fees" | "administration";
  key: ModuleKey;
  name: string;
  icon: AppIconName;
  /** <title> and meta description: plain search words. */
  seoTitle: string;
  seoDescription: string;
  headline: string;
  problem: string;
  included: { title: string; text: string }[];
  outcomes: string[];
  faqs: { q: string; a: string }[];
  /** How a school uses it, in order. */
  steps: { title: string; text: string }[];
  /** What each kind of account does with it. */
  roles: { role: "Principal & office" | "Teachers" | "Students"; text: string }[];
};

export const FEATURE_PAGES: FeaturePage[] = [
  {
    slug: "students", key: "students", name: "Student Management", icon: "students",
    seoTitle: "Student management software for schools",
    seoDescription: "Admissions, the student list, transfers, promotions and spreadsheet import for your school, in Atrium.",
    headline: "Every student record in one place, from admission to leaving.",
    problem: "Admission registers, class lists and transfer files live in different cupboards. Finding one student's history, or just how many are in Class 7, means asking the office to count.",
    included: [
      { title: "Admissions", text: "Add a new student once; every module uses the same record." },
      { title: "Student list with totals", text: "Search by name or scholar number and see totals by class and section." },
      { title: "Enrolment, transfers and withdrawals", text: "Move a student between sections, or record a transfer or withdrawal with its date." },
      { title: "Promotions", text: "Move a whole class to the next year in one step at session end." },
      { title: "Spreadsheet import", text: "Bring in existing students from Excel or CSV instead of typing them again." },
      { title: "Student documents", text: "Keep the files that belong to a student with their record." },
      { title: "Certificates", text: "Certificates that students can view from their own account." },
    ],
    outcomes: [
      "Find any student and their class in a few seconds.",
      "See how many students are in each class without counting.",
      "Start the new session with promotions done in one sitting.",
    ],
    steps: [
      { title: "Bring your students in", text: "Import the list you already have from Excel or CSV, or admit new students one by one." },
      { title: "Place them in sections", text: "Each student joins a class and section for the year; roll numbers follow automatically." },
      { title: "Carry them through the year", text: "Record transfers and withdrawals as they happen, then promote whole classes at session end." },
    ],
    roles: [
      { role: "Principal & office", text: "Admit, enrol, transfer and promote students, keep their documents and see totals by class." },
      { role: "Teachers", text: "See the students in the classes they teach." },
      { role: "Students", text: "See their own profile and certificates from their account." },
    ],
    faqs: [
      { q: "Can we bring in our existing student list?", a: "Yes. Students are imported from an Excel or CSV spreadsheet." },
      { q: "Do parents get their own login?", a: "No. Each student gets one account and sees their own attendance, homework, results and fees." },
      { q: "Who can change a student's record?", a: "Only accounts your school has given that permission. Every change is recorded in the audit log." },
    ],
  },
  {
    slug: "academics", key: "academics", name: "Academics & Examinations", icon: "exams",
    seoTitle: "School exam, report card and timetable software",
    seoDescription: "Marks entry, results and report cards, a clash-free timetable and homework on students' phones, in Atrium.",
    headline: "Marks in, report cards out. Timetables without clashes.",
    problem: "Report cards take a week of copying marks from registers into sheets. Timetable clashes turn up on Monday morning, and homework is written on the board and forgotten.",
    included: [
      { title: "Exams and marks entry", text: "Teachers enter marks for their own subjects and classes." },
      { title: "Results and report cards", text: "Grades and report cards come from the marks already entered." },
      { title: "Clash-free timetable", text: "Build the week for every class and teacher; a teacher can't be in two rooms at once." },
      { title: "Homework", text: "Set it once and students see it on their phones." },
      { title: "Teacher remarks", text: "Notes on a student's progress, kept with their record." },
    ],
    outcomes: [
      "Report cards come straight from the marks teachers enter, with no copying.",
      "Find timetable clashes while planning, not on the first day of term.",
      "Students see the homework set for their class on their own phones.",
    ],
    steps: [
      { title: "Plan the week", text: "Build the timetable for every class; Atrium won't put a teacher in two rooms at once." },
      { title: "Teach and assess", text: "Teachers set homework and enter marks for the subjects and classes they teach." },
      { title: "Publish results", text: "Grades and report cards come from those marks, and students see them once the school publishes." },
    ],
    roles: [
      { role: "Principal & office", text: "Set up subjects, exams and the timetable, and follow how marks entry is going." },
      { role: "Teachers", text: "See their own week, set homework and enter marks for their own classes." },
      { role: "Students", text: "See their timetable, homework and published results on their phone." },
    ],
    faqs: [
      { q: "Can each teacher enter only their own marks?", a: "Yes. A teacher sees the classes and subjects they teach; the server refuses anything else." },
      { q: "Do students see their results?", a: "Yes, results are shown in the student's own account once the school publishes them." },
      { q: "Does the timetable work for teachers too?", a: "Yes. Each teacher sees their own week, and the school sees every class." },
    ],
  },
  {
    slug: "attendance", key: "attendance", name: "Attendance & Operations", icon: "attendance",
    seoTitle: "School attendance and teacher check-in app",
    seoDescription: "Ten-second class registers, staff attendance and leave, and teacher check-in with selfie and location, in Atrium.",
    headline: "Registers in seconds, and know which teachers are on campus.",
    problem: "Paper registers mean the day's totals arrive the next day. And the principal often can't tell which teachers have actually reached school.",
    included: [
      { title: "Class registers", text: "Present, late, absent or leave, one tap each. A class takes about ten seconds." },
      { title: "Staff attendance and leave", text: "Record staff attendance and handle leave requests in the same place." },
      { title: "Teacher check-in", text: "Teachers check in from their phone with their location and, if the school wants, a selfie. The principal reviews anything flagged." },
      { title: "Low-attendance lists", text: "See which students are falling behind on attendance." },
    ],
    outcomes: [
      "Today's attendance totals are ready as soon as the registers are marked.",
      "See which teachers have checked in from the school campus this morning.",
      "Spot students with low attendance before the month is over.",
    ],
    steps: [
      { title: "Set your campus", text: "The principal saves the school's location once and chooses the radius that counts as on campus." },
      { title: "Mark and check in", text: "Teachers take the class register in seconds and check themselves in from their phone." },
      { title: "Review what's unusual", text: "Flagged check-ins and students with low attendance come to the principal to review." },
    ],
    roles: [
      { role: "Principal & office", text: "See today's totals, review flagged check-ins and handle staff leave." },
      { role: "Teachers", text: "Mark their class register and check in when they reach school." },
      { role: "Students", text: "See their own attendance record." },
    ],
    faqs: [
      { q: "How does teacher check-in work?", a: "The teacher taps Check in on their phone. Atrium compares their location with the school's location and a radius the school sets, and asks for a selfie if the school requires one." },
      { q: "What happens if a check-in looks wrong?", a: "It is flagged, for example when the teacher is outside the radius or the location is imprecise, and the principal reviews it." },
      { q: "How long are selfies kept?", a: "As long as the school chooses, 30 days by default. Opening a selfie is recorded in the audit log." },
      { q: "Do we need biometric machines?", a: "No. Check-in uses the teacher's own phone. Atrium does not connect to biometric or RFID hardware." },
    ],
  },
  {
    slug: "fees", key: "finance", name: "Accounts & Finance", icon: "fees",
    seoTitle: "School fee management software",
    seoDescription: "Fee structures, concessions, numbered receipts, dues by class and fee reports for your school, in Atrium.",
    headline: "Know who has paid, and who hasn't, by class.",
    problem: "Fee dues are tracked in a notebook. Receipts are handwritten, and working out who still owes money for the term takes an afternoon.",
    included: [
      { title: "Fee structures and concessions", text: "Set fees by class and add concessions such as sibling discounts." },
      { title: "Payments and receipts", text: "Record a payment and issue a numbered receipt." },
      { title: "Balances and dues", text: "See every student's balance and the dues for each class." },
      { title: "Fee reports", text: "Collections and dues in reports for the office and the principal." },
      { title: "Due reminders", text: "Reminders for fees that are due, sent automatically." },
    ],
    outcomes: [
      "See who hasn't paid, by class, in one screen.",
      "Every payment has a numbered receipt you can find again.",
      "Students see their own fee balance in their account.",
    ],
    steps: [
      { title: "Set the fees", text: "Create fee structures by class, with instalments and concessions such as sibling discounts." },
      { title: "Collect and receipt", text: "Record each payment and issue a numbered receipt you can find again." },
      { title: "Follow up dues", text: "See balances and dues by class, with reminders for fees that are due." },
    ],
    roles: [
      { role: "Principal & office", text: "Set fee structures, record payments and see collections and dues." },
      { role: "Teachers", text: "Fee figures stay with the office and the principal." },
      { role: "Students", text: "See their own fees, payments and balance." },
    ],
    faqs: [
      { q: "Can students see what they owe?", a: "Yes. A student's account shows their own fees and balance." },
      { q: "Can we give concessions?", a: "Yes, concessions are part of the fee structure." },
      { q: "Is there a record of who issued each receipt?", a: "Yes. Receipts are numbered and every change is recorded in the audit log." },
    ],
  },
  {
    slug: "administration", key: "administration", name: "Administration & Insights", icon: "reports",
    seoTitle: "School notices and reports dashboard",
    seoDescription: "Notices and events for students and staff, and school reports and dashboards for the principal, in Atrium.",
    headline: "Notices that reach everyone, and the school at a glance.",
    problem: "Notices are read out in assembly or pinned to a board and never reach the students who were absent. The principal waits for someone to compile figures from each department.",
    included: [
      { title: "Notices and events", text: "Post a notice or an event once, for the whole school or particular classes; they see it in their account." },
      { title: "Reports and dashboards", text: "Attendance, fees and other figures for the principal, from the data the school already enters." },
    ],
    outcomes: [
      "Every student and teacher sees the notices meant for them.",
      "The principal sees today's figures without waiting for a report.",
      "Fewer figures copied between registers and sheets.",
    ],
    steps: [
      { title: "Post once", text: "Write a notice or event for the whole school, for staff, or for particular classes." },
      { title: "Everyone sees it", text: "It appears in the account of every person it is meant for, including students who were absent." },
      { title: "See the school at a glance", text: "The principal's dashboard and reports come from the data the school already enters." },
    ],
    roles: [
      { role: "Principal & office", text: "Post notices and events, and see the school's figures and reports." },
      { role: "Teachers", text: "Read the notices and events meant for staff and for their classes." },
      { role: "Students", text: "See the notices and events meant for them." },
    ],
    faqs: [
      { q: "Can a notice go to only some classes?", a: "Yes. A notice can go to the whole school, to staff or students, or to particular classes and sections." },
      { q: "Where do the dashboard figures come from?", a: "From the attendance, fees and records your school enters in Atrium. Nothing is typed in twice." },
    ],
  },
];

export const featurePage = (slug: string) => FEATURE_PAGES.find((p) => p.slug === slug);

/** Included with every module (MARKETING_SITE.md §5). */
export const WITH_EVERY_MODULE = [
  "Accounts issued by the school: School code + Login ID",
  "Roles and permissions",
  "Notifications",
  "An audit log of who changed what",
  "Ask Atrium (⌘K) to jump to any page",
  "Installs on phones like an app",
];

/** Home: the daily problems, in the school's own words. */
export const PROBLEMS: { problem: string; answer: string; slug: FeaturePage["slug"]; icon: AppIconName }[] = [
  { problem: "Attendance is on paper, so today's totals arrive tomorrow.", answer: "Registers take seconds and totals are ready at once.", slug: "attendance", icon: "attendance" },
  { problem: "Fee dues are tracked in a notebook.", answer: "Balances and dues by class, with numbered receipts.", slug: "fees", icon: "fees" },
  { problem: "You can't tell which teachers are actually on campus.", answer: "Teacher check-in with location and selfie.", slug: "attendance", icon: "teachers" },
  { problem: "Report cards take a week of copying marks.", answer: "Report cards come from the marks teachers enter.", slug: "academics", icon: "exams" },
  { problem: "Notices never reach the students who were absent.", answer: "Notices appear in every student's account.", slug: "administration", icon: "notices" },
  { problem: "Timetable clashes turn up on Monday morning.", answer: "A timetable that won't double-book a teacher.", slug: "academics", icon: "timetable" },
];

/** FAQ (MARKETING_SITE.md §8). Answers marked [confirm] in the brief are worded conservatively. */
export const FAQS: { q: string; a: string }[] = [
  { q: "How does a school get started?", a: "We set up your school and its school code. You import students and staff from a spreadsheet, and teachers and students sign in with the school code and the Login ID your office gives them." },
  { q: "Can we bring our existing data?", a: "Students and staff are imported from Excel or CSV spreadsheets, so you don't type them in again. Talk to us about what you have today." },
  { q: "Is our data safe?", a: "Every request is checked on the server, not just hidden in the screen. Each school's data is kept separate from every other school, every change is recorded in an audit log, and your school's data can be exported." },
  { q: "Does it work on phones?", a: "Yes. Atrium runs in the browser and can be added to the home screen, where it works like an app. No app-store download is needed." },
  { q: "Can parents log in?", a: "Not with separate accounts. Each student signs in and sees their own attendance, homework, results and fees." },
  { q: "What if someone forgets their password?", a: "The school office resets it from the admin account." },
  { q: "Do teachers need training?", a: "Each screen is built for one daily job, like taking the register or entering marks, and Ask Atrium (⌘K) finds any page by typing what you need." },
  { q: "Can we choose only some modules?", a: "Yes. Atrium is made of five modules, and each school is set up with the ones it needs." },
  { q: "What languages does it support?", a: "English today." },
];

/**
 * Plans (pricing page). Bundles of the five modules; prices are quoted per
 * school until they are approved, so no numbers appear on the site.
 */
export type Plan = {
  name: string;
  tagline: string;
  modules: FeaturePage["slug"][];
  /** "Everything in <previous>, plus …" */
  adds: string[];
  popular?: boolean;
};

export const PLANS: Plan[] = [
  {
    name: "Starter",
    tagline: "The everyday basics: students, registers and notices.",
    modules: ["students", "attendance", "administration"],
    adds: ["Student records, admissions and promotions", "Class registers and staff attendance", "Teacher check-in with location and selfie", "Notices, events and the principal's dashboard"],
  },
  {
    name: "Standard",
    tagline: "Adds teaching: timetable, homework, exams and report cards.",
    modules: ["students", "attendance", "administration", "academics"],
    adds: ["Clash-free timetable", "Homework on students' phones", "Marks entry, results and report cards"],
    popular: true,
  },
  {
    name: "Complete",
    tagline: "All five modules, including fees and receipts.",
    modules: ["students", "attendance", "administration", "academics", "fees"],
    adds: ["Fee structures and concessions", "Numbered receipts and dues by class", "Fee reminders and reports"],
  },
];

/** Pricing questions (shown under the plans). */
export const PRICING_FAQS: { q: string; a: string }[] = [
  { q: "How is the yearly licence priced?", a: "By the plan, or the modules, your school chooses and its number of students. Tell us about your school and we'll send a quote." },
  { q: "Do we pay anything during the trial?", a: "No. The trial is free and needs no payment details." },
  { q: "What happens to our data when the trial ends?", a: "Nothing is lost. Moving to a licence keeps everything you set up. If you don't choose a plan, the school stays open to view and export for a while, then sign-in pauses." },
  { q: "Can we change plans later?", a: "Yes. Modules can be added for your school at any time." },
  { q: "We run several schools. How does that work?", a: "Each school gets its own space, school code and modules, and its data is kept separate. We quote for the group together." },
  { q: "Can we take our data out?", a: "Yes. Students, teachers, Login IDs, attendance, fees and marks can be downloaded as Excel sheets by the school's administrators." },
];
