"use client";
/**
 * "Back to where you were" for the public site. A link into a module page
 * remembers the page and scroll position it was clicked from; the module
 * page's Back button returns there (browser back, which restores scroll, and
 * an explicit scroll restore as a fallback).
 */
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ComponentProps } from "react";
import { ArrowLeft } from "lucide-react";
import { FEATURE_PAGES } from "./content";

const KEY = "atrium:site-back";
type Spot = { from: string; to: string; y: number };

function read(): Spot | null {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? "null"); } catch { return null; }
}

/** A Link that remembers where it was clicked from. */
export function SpotLink({ href, onClick, ...rest }: ComponentProps<typeof Link> & { href: string }) {
  return (
    <Link
      href={href}
      onClick={(e) => {
        try { sessionStorage.setItem(KEY, JSON.stringify({ from: location.pathname, to: href.split(/[?#]/)[0], y: window.scrollY } satisfies Spot)); } catch { /* private mode */ }
        onClick?.(e);
      }}
      {...rest}
    />
  );
}

function labelFor(path: string) {
  if (path === "/") return "Back to home";
  if (path === "/features") return "Back to all features";
  const m = FEATURE_PAGES.find((p) => `/features/${p.slug}` === path);
  return m ? `Back to ${m.name}` : "Back";
}

/** Restores the remembered scroll position when its page mounts (fallback for browsers that don't). */
export function useRestoreSpot() {
  const pathname = usePathname();
  useEffect(() => {
    const s = read();
    if (!s || s.from !== pathname || sessionStorage.getItem(`${KEY}:returning`) !== "1") return;
    sessionStorage.removeItem(`${KEY}:returning`);
    requestAnimationFrame(() => window.scrollTo({ top: s.y, behavior: "instant" as ScrollBehavior }));
  }, [pathname]);
}

export function BackButton() {
  const router = useRouter();
  const pathname = usePathname();
  const [spot, setSpot] = useState<Spot | null>(null);
  useEffect(() => { const s = read(); setSpot(s && s.to === pathname ? s : null); }, [pathname]);

  const cls = "group inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-surface pl-2.5 pr-3.5 text-[13.5px] font-medium text-ink-soft shadow-card transition-colors hover:bg-surface-2 hover:text-ink";
  if (!spot) {
    return <Link href="/features" className={cls}><ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />All features</Link>;
  }
  return (
    <button
      type="button"
      className={cls}
      onClick={() => {
        sessionStorage.setItem(`${KEY}:returning`, "1");
        if (window.history.length > 1) router.back();
        else router.push(spot.from);
      }}
    >
      <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />{labelFor(spot.from)}
    </button>
  );
}
