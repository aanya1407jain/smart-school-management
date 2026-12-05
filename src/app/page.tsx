"use client";
import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpenCheck,
  Building2,
  CalendarCheck2,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileSpreadsheet,
  GraduationCap,
  IndianRupee,
  KeyRound,
  Layers,
  MapPin,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Upload,
  Users,
} from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { PRODUCT } from "@/lib/constants/product";
import { cn } from "@/lib/utils/cn";

const PROBLEMS_SOLUTIONS = [
  {
    problem: "Paper attendance registers & manual monthly totals",
    solution: "One-tap section attendance with automatic daily counts, low-attendance alerts, and instant Excel exports.",
    icon: CalendarCheck2,
  },
  {
    problem: "Unorganized fee slips & untracked pending dues",
    solution: "Installment-based fee structures, concessions, instant numbered receipts, and live defaulter ledgers.",
    icon: IndianRupee,
  },
  {
    problem: "Hours spent calculating exam percentages & grades",
    solution: "Subject-wise marks entry with automated grading schemes, class ranks, and printable report cards.",
    icon: BookOpenCheck,
  },
  {
    problem: "Shared passwords & insecure staff access",
    solution: "Unique Login IDs for Admin, Teachers & Students, OTP-verified password resets, and full audit logs.",
    icon: ShieldCheck,
  },
];

const ONBOARDING_STEPS = [
  {
    step: "01",
    title: "Configure your school & classes",
    description: "Set your academic year, classes, sections, bell schedule, and fee structures in under 15 minutes.",
    icon: Building2,
  },
  {
    step: "02",
    title: "Upload students & staff via Excel",
    description: "Import existing CSV or .xlsx registers with smart column matching, duplicate checks, and auto roll numbers.",
    icon: Upload,
  },
  {
    step: "03",
    title: "Issue Login IDs & go live",
    description: "Generate secure Login IDs and one-time temporary passwords for teachers and students in a single click.",
    icon: KeyRound,
  },
];

const FAQS = [
  {
    q: "Which portals are included in the system?",
    a: "Every school gets three dedicated, role-isolated portals: the Principal & Office Admin Portal, the Teacher Portal, and the Student Portal. Parent contact details are stored securely on student records without requiring separate parent logins.",
  },
  {
    q: "Can we migrate our existing student data from Excel?",
    a: "Yes. Our built-in Bulk Import wizard accepts .xlsx and .csv files, validates every row before saving, automatically assigns roll numbers, and lets you issue Login IDs during import.",
  },
  {
    q: "How is our school's data kept private from other schools?",
    a: "Every database query and Excel export is strictly isolated by your school ID and verified server-side against role permissions. Every sensitive action is recorded in an append-only audit log.",
  },
  {
    q: "How quickly can our staff start using it?",
    a: "Most schools complete setup, upload their student roster, and begin marking live attendance within a single afternoon—no special hardware or servers required.",
  },
];

export default function HomePage() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [lead, setLead] = useState({
    schoolName: "",
    contactName: "",
    phone: "",
    email: "",
    studentCount: "300–800 students",
    interest: "14-Day Free Trial",
  });
  const [submitted, setSubmitted] = useState(false);

  const handleLeadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!lead.schoolName.trim() || !lead.contactName.trim() || !lead.phone.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="min-h-screen bg-bg text-ink">
      {/* Sticky Public Navbar */}
      <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark size={34} />
            <span className="font-display text-lg font-semibold tracking-tight text-sapphire">
              {PRODUCT.name}
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-7 text-sm font-medium text-ink-soft md:flex">
            <Link href="/features" className="hover:text-sapphire">Features</Link>
            <Link href="/pricing" className="hover:text-sapphire">Pricing</Link>
            <a href="#gps-checkin" className="hover:text-sapphire">Staff Check-in</a>
            <a href="#faq" className="hover:text-sapphire">FAQ</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="inline-flex h-9 items-center rounded-xl border border-line bg-white px-3.5 text-sm font-medium text-sapphire hover:bg-alabaster"
            >
              Portal Login
            </Link>
            <a
              href="#get-started"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sapphire px-4 text-sm font-semibold text-white shadow-soft hover:bg-sapphire/90"
            >
              Start Free Trial <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-line/70 px-4 py-16 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-lagoon/25 bg-teal-soft/70 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-lagoon">
              <Sparkles className="h-3.5 w-3.5" /> Built for K–12 Schools in India
            </span>
            <h1 className="mt-6 font-display text-3xl font-semibold leading-tight tracking-tight text-sapphire sm:text-5xl">
              Run attendance, fees, exams &amp; staff check-ins from one calm school OS.
            </h1>
            <p className="mt-5 text-base leading-relaxed text-ink-soft sm:text-lg">
              {PRODUCT.name} replaces scattered registers, spreadsheets, and fee books with dedicated portals for{" "}
              <strong className="font-semibold text-ink">Principals &amp; Office Staff</strong>,{" "}
              <strong className="font-semibold text-ink">Teachers</strong>, and{" "}
              <strong className="font-semibold text-ink">Students</strong>—with strict school-level data isolation.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <a
                href="#get-started"
                onClick={() => setLead((l) => ({ ...l, interest: "14-Day Free Trial" }))}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-sapphire px-6 text-sm font-semibold text-white shadow-soft hover:bg-sapphire/90"
              >
                Start 14-Day Free Trial <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#get-started"
                onClick={() => setLead((l) => ({ ...l, interest: "Live Guided Demo" }))}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-6 text-sm font-semibold text-sapphire hover:bg-alabaster"
              >
                Book a Live Demo
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-ink-muted">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-lagoon" /> No setup fee</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-lagoon" /> Free Excel data migration</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-lagoon" /> Admin, Teacher &amp; Student Portals</span>
            </div>
          </div>

          {/* 3-Portal Preview Strip */}
          <div className="mt-14 grid gap-4 sm:grid-cols-3">
            {[
              {
                role: "Admin & Principal Portal",
                points: "Admissions, fee collection, accountant permissions, TC & certificates, audit-logged Excel exports.",
                icon: ShieldCheck,
              },
              {
                role: "Teacher Portal",
                points: "One-tap class attendance, homework assignments, exam marks entry, timetable & leave requests.",
                icon: Users,
              },
              {
                role: "Student Portal",
                points: "Daily timetable, homework submissions, attendance record, fee receipts, and published exam results.",
                icon: GraduationCap,
              },
            ].map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.role} className="rounded-2xl border border-line/80 bg-white p-5 shadow-soft">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-soft text-lagoon">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h2 className="mt-3.5 font-display text-lg font-semibold text-sapphire">{p.role}</h2>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-muted">{p.points}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Daily Problems -> Solutions */}
      <section className="border-b border-line/70 bg-white px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lagoon">Why schools switch</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-sapphire sm:text-3xl">
              Everyday school bottlenecks, solved cleanly.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-ink-muted sm:text-base">
              Designed around how Indian school offices actually work—from scholar registers to fee installments.
            </p>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {PROBLEMS_SOLUTIONS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.problem} className="rounded-2xl border border-line/80 bg-bg/60 p-6">
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-sapphire ring-1 ring-line">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-plum">Daily friction</p>
                      <h3 className="mt-0.5 text-base font-semibold text-ink">{item.problem}</h3>
                      <div className="mt-3 border-t border-line/70 pt-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-lagoon">With {PRODUCT.name}</p>
                        <p className="mt-1 text-sm leading-relaxed text-ink-soft">{item.solution}</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-8 text-center">
            <Link href="/features" className="inline-flex items-center gap-1.5 text-sm font-semibold text-lagoon hover:text-sapphire">
              Explore all modules in detail <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Teacher Selfie + GPS Check-in Spotlight */}
      <section id="gps-checkin" className="border-b border-line/70 px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-lagoon/25 bg-teal-soft px-3 py-1 text-xs font-semibold text-lagoon">
              <MapPin className="h-3.5 w-3.5" /> Geo-Fenced Staff Attendance
            </span>
            <h2 className="mt-4 font-display text-2xl font-semibold text-sapphire sm:text-3xl">
              Teacher Selfie + GPS Check-In—no biometric hardware needed.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-soft sm:text-base">
              Eliminate proxy punches and broken fingerprint machines. Teachers mark their morning arrival directly from their phone inside the school&apos;s GPS radius with a live timestamped selfie.
            </p>
            <ul className="mt-6 space-y-3 text-sm text-ink-soft">
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lagoon" />
                <span><strong className="text-ink">Campus Geo-Fence:</strong> Verifies GPS coordinates against your school campus boundary before accepting check-in.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lagoon" />
                <span><strong className="text-ink">Live Camera Selfie:</strong> Prevents gallery uploads and pairs each check-in with exact IST timestamp.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lagoon" />
                <span><strong className="text-ink">Syncs with Leave &amp; Payroll Registers:</strong> Automatically reflects approved leaves, late arrivals, and half-days on the Principal&apos;s dashboard.</span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-line/80 bg-white p-6 shadow-soft">
            <div className="flex items-center justify-between border-b border-line/70 pb-4">
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-soft text-lagoon">
                  <Smartphone className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-sapphire">Morning Staff Check-In</p>
                  <p className="text-xs text-ink-muted">Campus Perimeter · 100m Radius</p>
                </div>
              </div>
              <span className="rounded-full bg-teal-soft px-2.5 py-1 text-xs font-semibold text-lagoon">Verified</span>
            </div>
            <div className="mt-4 space-y-3 text-[13px]">
              <div className="flex items-center justify-between rounded-xl bg-alabaster px-4 py-3">
                <span className="text-ink-muted">Location Match</span>
                <span className="font-medium text-ink">Inside Campus Gate (24m from center)</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-alabaster px-4 py-3">
                <span className="text-ink-muted">Check-In Time</span>
                <span className="font-mono font-semibold text-ink">07:54 AM IST · On Time</span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-alabaster px-4 py-3">
                <span className="text-ink-muted">Selfie Verification</span>
                <span className="font-medium text-lagoon">Live Capture Attached</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Step Onboarding */}
      <section className="border-b border-line/70 bg-white px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lagoon">Fast Onboarding</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-sapphire sm:text-3xl">
              Go live across your entire school in 3 simple steps.
            </h2>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {ONBOARDING_STEPS.map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="rounded-2xl border border-line/80 bg-bg/50 p-6">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold tracking-widest text-lagoon">STEP {s.step}</span>
                    <Icon className="h-5 w-5 text-sapphire" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-semibold text-sapphire">{s.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">{s.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Free Trial / Demo Lead Capture Form */}
      <section id="get-started" className="border-b border-line/70 px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto grid max-w-5xl gap-10 rounded-3xl border border-line/80 bg-white p-6 shadow-soft sm:p-10 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-soft px-3 py-1 text-xs font-semibold text-lagoon">
              <Clock className="h-3.5 w-3.5" /> Setup in 24 Hours
            </span>
            <h2 className="mt-4 font-display text-2xl font-semibold text-sapphire">
              Start your 14-day free trial or book a walkthrough.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              Tell us a bit about your school. Our onboarding team will set up your dedicated school workspace and import your initial student sheet for free.
            </p>
            <div className="mt-6 space-y-2.5 text-[13px] text-ink-soft">
              <p className="flex items-center gap-2"><FileSpreadsheet className="h-4 w-4 text-lagoon" /> Free CSV / Excel data import</p>
              <p className="flex items-center gap-2"><Layers className="h-4 w-4 text-lagoon" /> All modules unlocked during trial</p>
              <p className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-lagoon" /> Dedicated school isolation</p>
            </div>
          </div>

          <div className="lg:col-span-3">
            {submitted ? (
              <div role="status" className="flex h-full flex-col justify-center rounded-2xl border border-lagoon/30 bg-teal-soft/50 p-6 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-lagoon" />
                <h3 className="mt-3 font-display text-xl font-semibold text-sapphire">Request received!</h3>
                <p className="mt-2 text-sm text-ink-soft">
                  Thank you, <strong className="text-ink">{lead.contactName}</strong>. We have logged your{" "}
                  <strong className="text-ink">{lead.interest}</strong> request for{" "}
                  <strong className="text-ink">{lead.schoolName}</strong> and will reach out on{" "}
                  <strong className="text-ink">{lead.phone}</strong> shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mx-auto mt-5 inline-flex h-9 items-center rounded-xl border border-line bg-white px-4 text-xs font-semibold text-sapphire hover:bg-alabaster"
                >
                  Submit another inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleLeadSubmit} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">School Name *</label>
                    <input
                      required
                      type="text"
                      value={lead.schoolName}
                      onChange={(e) => setLead({ ...lead, schoolName: e.target.value })}
                      placeholder="e.g. Aster Public School"
                      className="h-10 w-full rounded-xl border border-line bg-bg/40 px-3.5 text-sm text-ink outline-none focus:border-lagoon focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">Your Name &amp; Role *</label>
                    <input
                      required
                      type="text"
                      value={lead.contactName}
                      onChange={(e) => setLead({ ...lead, contactName: e.target.value })}
                      placeholder="e.g. Rajesh Sharma, Principal"
                      className="h-10 w-full rounded-xl border border-line bg-bg/40 px-3.5 text-sm text-ink outline-none focus:border-lagoon focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">Phone / WhatsApp *</label>
                    <input
                      required
                      type="tel"
                      value={lead.phone}
                      onChange={(e) => setLead({ ...lead, phone: e.target.value })}
                      placeholder="+91 98765 43210"
                      className="h-10 w-full rounded-xl border border-line bg-bg/40 px-3.5 text-sm text-ink outline-none focus:border-lagoon focus:bg-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">Official Email</label>
                    <input
                      type="email"
                      value={lead.email}
                      onChange={(e) => setLead({ ...lead, email: e.target.value })}
                      placeholder="principal@school.edu.in"
                      className="h-10 w-full rounded-xl border border-line bg-bg/40 px-3.5 text-sm text-ink outline-none focus:border-lagoon focus:bg-white"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">Student Strength</label>
                    <select
                      value={lead.studentCount}
                      onChange={(e) => setLead({ ...lead, studentCount: e.target.value })}
                      className="h-10 w-full rounded-xl border border-line bg-bg/40 px-3.5 text-sm text-ink outline-none focus:border-lagoon focus:bg-white"
                    >
                      <option>Under 300 students</option>
                      <option>300–800 students</option>
                      <option>800–2,000 students</option>
                      <option>2,000+ students</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-ink">I would like to</label>
                    <select
                      value={lead.interest}
                      onChange={(e) => setLead({ ...lead, interest: e.target.value })}
                      className="h-10 w-full rounded-xl border border-line bg-bg/40 px-3.5 text-sm text-ink outline-none focus:border-lagoon focus:bg-white"
                    >
                      <option>14-Day Free Trial</option>
                      <option>Live Guided Demo</option>
                      <option>Custom Multi-Branch Quote</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-sapphire px-5 text-sm font-semibold text-white shadow-soft hover:bg-sapphire/90"
                >
                  Request {lead.interest} <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* FAQ Section */}
      <section id="faq" className="px-4 py-16 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-3xl">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-lagoon">FAQ</p>
            <h2 className="mt-2 font-display text-2xl font-semibold text-sapphire sm:text-3xl">
              Frequently asked questions
            </h2>
          </div>

          <div className="mt-8 divide-y divide-line/80 rounded-2xl border border-line/80 bg-white">
            {FAQS.map((item, idx) => {
              const open = openFaq === idx;
              return (
                <div key={item.q} className="p-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(open ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left font-semibold text-sapphire"
                  >
                    <span>{item.q}</span>
                    <ChevronDown className={cn("h-4 w-4 shrink-0 text-ink-muted transition-transform", open && "rotate-180")} />
                  </button>
                  {open && <p className="mt-3 text-sm leading-relaxed text-ink-soft">{item.a}</p>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-line/80 bg-white px-4 py-10 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-sm text-ink-muted sm:flex-row">
          <div className="flex items-center gap-2">
            <LogoMark size={26} />
            <span className="font-display font-semibold text-sapphire">{PRODUCT.name}</span>
            <span>· School Management OS</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/features" className="hover:text-sapphire">Features</Link>
            <Link href="/pricing" className="hover:text-sapphire">Pricing</Link>
            <Link href="/login" className="hover:text-sapphire">Portal Login</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}