// ESLint (flat config): Next.js core-web-vitals + TypeScript rules.
// `npm run lint` runs the type check and this; CI (.github/workflows/ci.yml) runs it on every push.
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTs,
  {
    // Baseline: these are reported as warnings so CI stays useful while the
    // existing code is cleaned up file by file. New code should avoid them.
    //  - no-explicit-any: ~140 existing `any`s (mostly demo services and tests).
    //  - React Compiler advisories (set-state-in-effect, purity, refs,
    //    preserve-manual-memoization): patterns that work today without the
    //    compiler; worth refactoring before turning the compiler on.
    rules: {
      "@typescript-eslint/no-explicit-any": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/preserve-manual-memoization": "warn",
    },
  },
  {
    ignores: [".next/**", "node_modules/**", "convex/_generated/**", "dist/**", "out/**", "next-env.d.ts", "public/**"],
  },
];

export default config;
