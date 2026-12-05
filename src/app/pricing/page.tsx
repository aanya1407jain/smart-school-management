import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2, ShieldCheck } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { PRODUCT } from "@/lib/constants/product";

export const metadata: Metadata = { title: "Pricing" };

const PLANS = [
  {
    name: "Starter",
    subtitle: "For primary & growing schools up to 350 students",
    price: "₹2,499",
    period: "/ month (billed annually)",
    featured: false,
    features: [
      "Up to 350 active students & 35 staff logins",
      "Admin, Teacher & Student Portals",
      "Student Attendance, Timetable & Notices",
      "Fee Structures, Receipts & Pending Reports",
      "Bulk Excel (.xlsx / .csv) Import & 6-Module Exports",
    ],
  },
  {
    name: "Growth",
    subtitle: "Complete OS for K–12 schools up to 1,200 students",
    price: "₹4,999",
    period: "/ month (billed annually)",
    featured: true,
    features: [
      "Up to 1,200 active students & unlimited staff logins",
      "Everything in Starter",
      "Teacher Selfie + GPS Campus Check-In",
      "Examinations, Grading & Published Report Cards",
      "Accountant-only Login & Custom Role Permissions",
      "QR-Verifiable Transfer Certificates & Audit Logs",
    ],
  },
  {
    name: "Campus Pro",
    subtitle: "For large schools & multi-branch institutions (1,200+)",
    price: "Custom",
    period: "tailored annual licensing",
    featured: false,
    features: [
      "Unlimited students across single or multiple branches",
      "Everything in Growth",
      "Dedicated onboarding engineer & Excel migration",
      "Custom scholar register fields & TC templates",
      "Priority WhatsApp & phone support",
    ],
  },
];

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <LogoMark size={34} />
            <span className="font-display text-lg font-semibold tracking-tight text-sapphire">{PRODUCT.name}</span>
          </Link>
          <div className="flex items-center gap-3">
            <Link href="/features" className="text-sm font-medium text-ink-soft hover:text-sapphire">Features</Link>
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

        <div className="mx-auto mt-4 max-w-2xl text-center">
          <h1 className="font-display text-3xl font-semibold text-sapphire sm:text-4xl">
            Simple, transparent pricing for every school.
          </h1>
          <p className="mt-3 text-base text-ink-soft">
            Every plan includes a 14-day free trial, free Excel data migration, and strict school-isolated cloud hosting.
          </p>
        </div>

        <div className="mt-12 grid gap-6 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col justify-between rounded-3xl border p-7 ${
                plan.featured
                  ? "border-sapphire bg-white shadow-soft ring-2 ring-sapphire/15"
                  : "border-line/80 bg-white"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-xl font-semibold text-sapphire">{plan.name}</h2>
                  {plan.featured && (
                    <span className="rounded-full bg-teal-soft px-3 py-1 text-xs font-semibold text-lagoon">
                      Most Popular
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-ink-muted">{plan.subtitle}</p>

                <div className="mt-6 border-y border-line/70 py-4">
                  <span className="font-display text-3xl font-bold text-sapphire">{plan.price}</span>
                  <span className="ml-1.5 text-xs text-ink-muted">{plan.period}</span>
                </div>

                <ul className="mt-6 space-y-3 text-sm text-ink-soft">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-lagoon" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href="/#get-started"
                className={`mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold ${
                  plan.featured
                    ? "bg-sapphire text-white hover:bg-sapphire/90"
                    : "border border-line bg-bg/60 text-sapphire hover:bg-alabaster"
                }`}
              >
                {plan.price === "Custom" ? "Request Custom Quote" : "Start 14-Day Free Trial"} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-line/80 bg-white px-6 py-4 text-center text-sm text-ink-soft">
          <ShieldCheck className="h-5 w-5 text-lagoon" />
          <span>All plans include SSL encryption, daily backups, and zero setup charges. GST extra as applicable.</span>
        </div>
      </main>
    </div>
  );
}