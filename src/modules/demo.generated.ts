/**
 * GENERATED composition root: the internal DEMO runtime (D4). This checked-in
 * copy is the internal full build; scripts/distribute.ts writes
 * `export const DEMO = null` for every customer export, so no demo code ships.
 * Only Core reads it, through src/lib/demo/runtime.ts.
 *
 * The demo layer (Aster Academy's in-browser data, ~1 MB) is only bundled when
 * the build sets NEXT_PUBLIC_DEMO_DATA=1. The env value is inlined at build
 * time, so in every other build the `require` below is dead code and the
 * bundler leaves the demo data out of every page.
 */
import type { DemoRuntime } from "@/lib/demo/runtime";

export const DEMO: DemoRuntime | null =
  process.env.NEXT_PUBLIC_DEMO_DATA === "1"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports -- conditional so the demo layer is tree-shaken out of normal builds
      (require("@/lib/services/runtime") as typeof import("@/lib/services/runtime")).demoRuntime
    : null;
