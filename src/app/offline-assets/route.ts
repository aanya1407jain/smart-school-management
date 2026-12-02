/**
 * Offline demo build only (NEXT_PUBLIC_OFFLINE_DEMO=1): every build file, listed
 * when the build prerenders this route, so the service worker (public/sw.js)
 * can download all of them — including the in-browser backend's worker and the
 * chunks it loads on demand, which no page references directly.
 */
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { NextResponse } from "next/server";
import { isOfflineDemo } from "@/lib/convex/config";

export const dynamic = "force-static";

function listStatic(): string[] {
  const root = join(process.cwd(), ".next", "static");
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(`/_next/static/${relative(root, p).split("\\").join("/")}`);
    }
  };
  try { walk(root); } catch { /* not built yet */ }
  return files;
}

export function GET() {
  return NextResponse.json({ files: isOfflineDemo ? listStatic() : [] });
}
