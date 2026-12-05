"use client";
import { useState } from "react";
import Link from "next/link";
import {
    ArrowLeft,
    ArrowRight,
    BookOpenCheck,
    CalendarCheck2,
    CheckCircle2,
    FileSpreadsheet,
    IndianRupee,
    MapPin,
    ShieldCheck,
    UserPlus,
} from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { PRODUCT } from "@/lib/constants/product";
import { cn } from "@/lib/utils/cn";

const MODULES = [
  {
    id: "attendance",
    name: "Attendance & GPS Staff Check-In",
    tagline: "Daily student registers and geo-fenced teacher check-ins.",
    icon: CalendarCheck2,
    highlights: [
      "One-tap section attendance for class teachers with Present, Absent, Late, and Excused statuses",
      "Teacher Selfie + GPS campus perimeter check-in with live IST timestamping",
      "Staff leave application & Principal approval workflow synced with daily staff attendance",
      "Automatic low-attendance threshold tracking and section-wise Excel summary exports",
    ],
  },
  {
    id: "fees",
    name: "Fees & School Accounting",
    tagline: "Zero-leakage fee collection, concessions, and numbered receipts.",
    icon: IndianRupee,
    highlights: [
      "Class-wise fee structures with customizable components and installment due dates",
      "Authorized percentage or fixed concessions with full approval trail",
      "Instant numbered payment receipts and append-only payment reversal protection",
      "Restricted Accountant-only login role and live pending balance Excel exports",
    ],
  },
  {
    id: "exams",
    name: "Examinations & Report Cards",
    tagline: "From exam timetables to automated grading and class ranks.",
    icon: BookOpenCheck,
    highlights: [
      "Term-wise exam scheduling across classes with subject-level max & pass marks",
      "Subject teacher marks entry with absent marking and validation checks",
      "Instant percentage calculation, CBSE/custom point grading, and rank generation",
      "One-click result publishing to the Student Portal and subject-wise Excel exports",
    ],
  },
  {
    id: "admissions",
    name: "Admissions, Register & Bulk Import",
    tagline: "Complete student lifecycle from admission to Transfer Certificate.",
    icon: UserPlus,
    highlights: [
      "Scholar register with school-defined custom columns and unique scholar number validation",
      "Smart CSV & Excel (.xlsx) bulk importer with column auto-matching and duplicate detection",
      "Automatic alphabetical roll-number assignment across sections",
      "Batch year-end student promotions (with rollback safety) and QR-verifiable Transfer Certificates",
    ],
  },
  {
    id: "security",
    name: "Multi-Tenant Security & Audit Logs",
    tagline: "Bank-grade isolation and complete accountability for every action.",
    icon: ShieldCheck,
    highlights: [
      "Strict server-side school isolation—no school can ever access another school's records",
      "Dedicated Login IDs for Admin, Teachers, and Students (passwords are hashed and never stored readable)",
      "Email OTP verification required before any administrator can overwrite a password",
      "Immutable audit log recording every login creation, password reset, fee reversal, and Excel export",
    ],
  },
];

export default function FeaturesPage() {
  const [activeId, setActiveId] = useState(MODULES[0].id);
  const current = MODULES.find((m) => m.id === activeId) ?? MODULES[0];
  const CurrentIcon = current.icon;

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark size={34} />
            <span className="font-display text-lg font-semibold tracking-tight text-sapphire">{PRODUCT.name}</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/pricing" className="text-sm font-medium text-ink-soft hover:text-sapphire">Pricing</Link>
            <Link href="/login" className="inline-flex h-9 items-center rounded-xl border border-line bg-white px-3.5 text-sm font-medium text-sapphire hover:bg-alabaster">
              Portal Login
            </Link>
            <Link href="/#get-started" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sapphire px-4 text-sm font-semibold text-white hover:bg-sapphire/90">
              Start Free Trial
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-lagoon hover:text-sapphire">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
        </Link>

        <div className="mt-4 max-w-3xl">
          <h1 className="font-display text-3xl font-semibold text-sapphire sm:text-4xl">
            Every module your school needs—connected in one system.
          </h1>
          <p className="mt-3 text-base text-ink-soft">
            Select any of the 5 core modules below to inspect how {PRODUCT.name} streamlines daily operations for your office, teachers, and students.
          </p>
        </div>

        {/* 5 Module Selector Pills */}
        <div className="mt-8 flex flex-wrap gap-2.5" role="tablist" aria-label="Product modules">
          {MODULES.map((m) => {
            const Icon = m.icon;
            const selected = m.id === activeId;
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveId(m.id)}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition",
                  selected
                    ? "bg-sapphire text-white shadow-soft"
                    : "border border-line bg-white text-ink-soft hover:border-sapphire/30 hover:text-sapphire"
                )}
              >
                <Icon className="h-4 w-4" />
                {m.name}
              </button>
            );
          })}
        </div>

        {/* Active Module Spotlight */}
        <div className="mt-8 rounded-3xl border border-line/80 bg-white p-6 shadow-soft sm:p-10">
          <div className="flex items-start gap-4">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-soft text-lagoon">
              <CurrentIcon className="h-6 w-6" />
            </span>
            <div>
              <h2 className="font-display text-2xl font-semibold text-sapphire">{current.name}</h2>
              <p className="mt-1 text-sm text-ink-muted">{current.tagline}</p>
            </div>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {current.highlights.map((h) => (
              <div key={h} className="flex items-start gap-3 rounded-2xl border border-line/70 bg-bg/50 p-4">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-lagoon" />
                <p className="text-sm leading-relaxed text-ink-soft">{h}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-line/70 pt-6">
            <div className="flex items-center gap-4 text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-lagoon" /> GPS &amp; Mobile Ready</span>
              <span className="inline-flex items-center gap-1.5"><FileSpreadsheet className="h-4 w-4 text-lagoon" /> 1-Click Excel Exports</span>
            </div>
            <Link
              href="/#get-started"
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-sapphire px-5 text-sm font-semibold text-white hover:bg-sapphire/90"
            >
              Try {current.name.split(" ")[0]} Free <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {/* All 5 Modules Overview Cards */}
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.id} className="flex flex-col justify-between rounded-2xl border border-line/80 bg-white p-6">
                <div>
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-soft text-lagoon">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 font-display text-lg font-semibold text-sapphire">{m.name}</h3>
                  <p className="mt-1.5 text-sm text-ink-muted">{m.tagline}</p>
                </div>
                <button
                  type="button"
                  onClick={() => { setActiveId(m.id); window.scrollTo({ top: 140, behavior: "smooth" }); }}
                  className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-lagoon hover:text-sapphire"
                >
                  Inspect Module <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </main>
    </div>
  );
}