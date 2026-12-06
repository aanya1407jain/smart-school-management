"use client";
/**
 * Shared pieces of the student dashboard (live portal and demo): the summary
 * tile used in the top row. Module parts (attendance, homework, results, fees)
 * are contributed through `studentDashboard` and render these.
 */
import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { IconTile, type AppIconName } from "@/components/icons/app-icon";
import { cn } from "@/lib/utils/cn";

export function SummaryTile({ href, label, value, hint, tone, badge, wide, testId }: { href: string; label: string; value: string; hint: string; tone: "purple" | "sapphire" | "lavender"; badge?: ReactNode; wide?: boolean; testId?: string }) {
  const name: AppIconName = ({ purple: "homework", sapphire: "results", lavender: "fees" } as const)[tone];
  return (
    <Link href={href} data-testid={testId} className={cn("group lift flex h-full flex-col rounded-[22px] bg-surface p-4 shadow-card focus-visible:shadow-focus sm:p-5", wide && "col-span-2 xl:col-span-1")}>
      <div className="flex items-center gap-2.5">
        <IconTile name={name} size="md" />
        <p className="flex-1 text-[13px] font-medium text-ink-muted">{label}</p>
        <ArrowUpRight className="hidden h-4 w-4 shrink-0 text-ink-faint sm:block transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink" aria-hidden />
      </div>
      <p className="mt-4 whitespace-nowrap text-[24px] font-semibold leading-none tracking-[-0.04em] text-ink sm:text-[30px]">{value}</p>
      <div className="mt-auto flex items-center justify-between gap-2 pt-3">
        <p className="truncate text-[12.5px] text-ink-muted">{hint}</p>
        {badge}
      </div>
    </Link>
  );
}

/** A small "All / Details" link for a dashboard card header. */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="text-[13px] font-medium text-lagoon hover:underline">{children}</Link>;
}
