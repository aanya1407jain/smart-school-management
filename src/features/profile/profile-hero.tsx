"use client";
/**
 * The top of every profile page (admins, teachers, students): a brand cover,
 * the person's avatar overlapping it, their name, login ID and role chips, and
 * a row of quick facts. Purely presentational — callers pass real values only.
 */
import type { ReactNode } from "react";
import { Avatar } from "@/components/ui";
import { cn } from "@/lib/utils/cn";

export type ProfileFact = { label: string; value: ReactNode; testId?: string };

export function ProfileHero({ name, loginId, loginTestId, chips, facts, actions }: {
  name: string;
  loginId: string | null | undefined;
  loginTestId?: string;
  chips?: ReactNode;
  facts?: ProfileFact[];
  actions?: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-[24px] bg-surface ring-1 ring-inset ring-line/70 shadow-[0_1px_2px_rgb(17_19_24/0.04),0_20px_44px_-28px_rgb(11_52_44/0.45)]">
      <div className="relative h-28 overflow-hidden bg-brand-700 sm:h-32">
        <span aria-hidden className="dot-grid pointer-events-none absolute inset-0 opacity-[0.1]" />
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-24 h-64 w-64 rounded-full bg-marigold/25 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-28 left-1/4 h-56 w-56 rounded-full bg-brand-400/30 blur-3xl" />
        {actions && <div className="absolute right-4 top-4 flex gap-2">{actions}</div>}
      </div>
      <div className="relative px-5 pb-5 sm:px-7 sm:pb-6">
        <div className="-mt-12 flex flex-col gap-4 sm:-mt-10 sm:flex-row sm:items-end">
          <span className="inline-flex w-fit rounded-full bg-surface p-1.5 shadow-lift">
            <Avatar name={name} size="xl" />
          </span>
          <div className="min-w-0 flex-1 sm:pb-1">
            <h1 className="truncate text-[24px] font-semibold tracking-[-0.03em] text-ink sm:text-[26px]">{name}</h1>
            <p className="mt-0.5 text-[13px] text-ink-muted">Login ID <span className="font-mono font-medium text-ink-soft" data-testid={loginTestId}>{loginId ?? "—"}</span></p>
          </div>
          {chips && <div className="flex flex-wrap gap-1.5 sm:justify-end sm:pb-1">{chips}</div>}
        </div>
        {facts && facts.length > 0 && (
          <dl className={cn("mt-5 grid gap-2.5", facts.length >= 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2 sm:grid-cols-3")}>
            {facts.map((f) => (
              <div key={f.label} className="rounded-2xl bg-bg px-4 py-3 ring-1 ring-inset ring-line/60 transition-transform duration-200 hover:-translate-y-0.5">
                <dt className="text-[11.5px] font-medium uppercase tracking-[0.06em] text-ink-muted">{f.label}</dt>
                <dd className="mt-1 truncate text-[15px] font-semibold text-ink" data-testid={f.testId}>{f.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
}

/** A titled panel used below the hero on profile pages. */
export function ProfilePanel({ title, description, icon, action, children, className }: { title: string; description?: string; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-[22px] bg-surface ring-1 ring-inset ring-line/70 shadow-[0_1px_2px_rgb(17_19_24/0.04),0_14px_32px_-24px_rgb(11_52_44/0.35)]", className)}>
      <header className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6">
        <div className="flex items-center gap-3">
          {icon && <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700">{icon}</span>}
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-ink">{title}</h2>
            {description && <p className="text-[12.5px] text-ink-muted">{description}</p>}
          </div>
        </div>
        {action}
      </header>
      <div className="p-5 sm:p-6">{children}</div>
    </section>
  );
}

/** One labelled value, shown as a soft tile. */
export function InfoTile({ label, value, mono, testId }: { label: string; value: ReactNode; mono?: boolean; testId?: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-bg px-3.5 py-2.5">
      <dt className="text-[11.5px] font-medium text-ink-muted">{label}</dt>
      <dd className={cn("mt-0.5 break-words text-[14px] font-medium text-ink", mono && "font-mono")} data-testid={testId}>{value ?? "—"}</dd>
    </div>
  );
}
