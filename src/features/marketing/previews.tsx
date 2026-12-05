"use client";
/**
 * Small live previews of each module for the public site (illustrative demo
 * data, Aster Academy, like the home hero). `size="lg"` is the module-page
 * hero version; the default fits a card header.
 */
import { useEffect, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { IconTile } from "@/components/icons/app-icon";
import { cn } from "@/lib/utils/cn";
import type { FeaturePage } from "./content";

type Size = "sm" | "lg";

/** Ticks every `ms` while motion is allowed; returns the tick count. */
function useTick(ms: number) {
  const reduce = useReducedMotion();
  const [t, setT] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setT((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [ms, reduce]);
  return t;
}

function StudentsPreview({ size }: { size: Size }) {
  const rows = [["Aarav Sharma", "10-A", "Enrolled"], ["Diya Patel", "9-B", "Enrolled"], ["Kabir Mehta", "8-C", "Transfer"], ["Ira Nair", "7-A", "New"]];
  const t = useTick(1800);
  const hi = t % rows.length;
  const shown = size === "lg" ? rows : rows.slice(0, 3);
  return (
    <div className="space-y-1.5">
      {shown.map(([n, c, s], k) => (
        <div key={n} className={cn("flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors duration-500", k === hi ? "bg-cobalt-soft" : "bg-bg")}>
          <Avatar name={n} size="xs" />
          <span className="flex-1 truncate text-[12.5px] font-medium text-ink">{n}</span>
          <span className="figures text-[11.5px] text-ink-muted">{c}</span>
          <span className={cn("rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold", s === "New" ? "bg-marigold-soft text-[#9A5B00]" : s === "Transfer" ? "bg-[#F1ECFF] text-[#5B3FD6]" : "bg-pd-ok-soft text-pd-ok")}>{s}</span>
        </div>
      ))}
      {size === "lg" && <p className="pt-1 text-[12px] text-ink-muted">Class 10-A · <span className="figures font-medium text-ink">34</span> students · Class 9-B · <span className="figures font-medium text-ink">32</span></p>}
    </div>
  );
}

function AcademicsPreview({ size }: { size: Size }) {
  const subjects: [string, number, string][] = [["Maths", 92, "A1"], ["Science", 84, "A2"], ["English", 76, "B1"], ["Social", 88, "A2"]];
  const shown = size === "lg" ? subjects : subjects.slice(0, 3);
  return (
    <div className="space-y-2">
      {shown.map(([s, m, g], k) => (
        <div key={s} className="flex items-center gap-2.5 text-[12.5px]">
          <span className="w-16 text-ink-soft">{s}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-bg"><span className="block h-full origin-left animate-[grow-x_.9s_cubic-bezier(.2,.8,.2,1)_both] rounded-full bg-[#7C63F0]" style={{ width: `${m}%`, animationDelay: `${k * 90}ms` }} /></span>
          <span className="figures w-8 text-right font-medium text-ink">{m}</span>
          <span className="w-7 rounded bg-[#F1ECFF] text-center text-[10.5px] font-semibold text-[#5B3FD6]">{g}</span>
        </div>
      ))}
      {size === "lg" && <div className="mt-3 flex items-center justify-between rounded-xl bg-bg px-3 py-2 text-[12.5px]"><span className="text-ink-soft">Report card · Term 1</span><span className="font-semibold text-ink">Ready to print</span></div>}
    </div>
  );
}

function AttendancePreview({ size }: { size: Size }) {
  const n = size === "lg" ? 24 : 16;
  const t = useTick(450);
  const marked = Math.min(n, t % (n + 6));
  const absent = new Set([5, 13, 19]);
  return (
    <div>
      <div className={cn("grid gap-1.5", size === "lg" ? "grid-cols-8" : "grid-cols-8")}>
        {Array.from({ length: n }, (_, i) => {
          const on = i < marked || t === 0;
          const a = absent.has(i);
          return <span key={i} className={cn("grid aspect-square place-items-center rounded-lg text-[10.5px] font-semibold transition-[background-color,color,transform] duration-300", !on ? "scale-90 bg-bg text-ink-faint" : a ? "bg-blush text-plum" : "bg-pd-ok-soft text-pd-ok")}>{on ? (a ? "A" : "P") : "·"}</span>;
        })}
      </div>
      <p className="mt-2.5 text-[12px] text-ink-muted"><span className="figures font-medium text-ink">{Math.max(0, (t === 0 ? n : marked) - [...absent].filter((i) => i < (t === 0 ? n : marked)).length)}</span> present · register for 10-A</p>
    </div>
  );
}

function FeesPreview({ size }: { size: Size }) {
  const t = useTick(2400);
  const paid = t % 2 === 1;
  return (
    <div className="rounded-2xl border border-dashed border-line-strong bg-surface-2 p-3.5 font-mono text-[11.5px]">
      <div className="flex justify-between text-ink-muted"><span>Receipt AA/26-27/0412</span><span>14 Nov</span></div>
      <div className="mt-2 space-y-1 text-ink-soft">
        <div className="flex justify-between"><span>Tuition, Term 2</span><span>₹10,800</span></div>
        {size === "lg" && <div className="flex justify-between"><span>Transport</span><span>₹2,400</span></div>}
        <div className="flex justify-between text-pd-ok"><span>Sibling concession</span><span>−₹800</span></div>
      </div>
      <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-[12.5px] font-semibold text-ink">
        <span>{size === "lg" ? "₹12,400" : "₹10,000"}</span>
        <span className={cn("inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-sans text-[10.5px] transition-colors duration-500", paid ? "bg-pd-ok-soft text-pd-ok" : "bg-marigold-soft text-[#9A5B00]")}>{paid ? <><Check className="h-3 w-3" />Paid</> : "Due"}</span>
      </div>
    </div>
  );
}

function AdminPreview({ size }: { size: Size }) {
  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2.5 rounded-xl bg-bg p-2.5">
        <IconTile name="notices" size="sm" live />
        <div className="min-w-0 leading-tight">
          <p className="truncate text-[12.5px] font-semibold text-ink">Sports day on Friday</p>
          <p className="text-[11.5px] text-ink-muted">Classes 6–10 · seen by students in their app</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {[["Present", "94.6%"], ["Fees in", "₹1.42 Cr"], ["Leave", "2"]].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-bg px-2 py-2"><p className="text-[10.5px] text-ink-muted">{l}</p><p className="figures text-[13px] font-semibold text-ink">{v}</p></div>
        ))}
      </div>
      {size === "lg" && (
        <div className="flex h-20 items-end gap-1.5 rounded-xl bg-bg p-2.5">
          {[62, 80, 74, 90, 86, 95].map((h, k) => <span key={k} className="flex-1 origin-bottom animate-[grow-y_.8s_cubic-bezier(.2,.8,.2,1)_both] rounded-md bg-brand-500" style={{ height: `${h}%`, animationDelay: `${k * 70}ms` }} />)}
        </div>
      )}
    </div>
  );
}

const BY_SLUG: Record<FeaturePage["slug"], (p: { size: Size }) => React.ReactElement> = {
  students: StudentsPreview, academics: AcademicsPreview, attendance: AttendancePreview, fees: FeesPreview, administration: AdminPreview,
};

export function ModulePreview({ slug, size = "sm" }: { slug: FeaturePage["slug"]; size?: Size }) {
  const P = BY_SLUG[slug];
  return <P size={size} />;
}
