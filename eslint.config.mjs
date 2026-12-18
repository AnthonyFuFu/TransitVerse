import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // core/ is pure TS data + logic (see TODO.md「整體架構」and
  // brain/principles/boundary-discipline.md). Enforced here instead of by
  // convention, per brain/principles/encode-lessons-in-structure.md.
  {
    files: ["src/features/**/core/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(react|react-dom|three|zustand|next)(/.*)?$|^@react-three/",
              message:
                "core/ must stay pure TS: no React, three.js, zustand or Next. Put rendering in viewer/ and state in store/.",
            },
            {
              regex: "(^|/)(store|viewer|ui|io|tools|csg)(/|$)",
              message:
                "core/ is the bottom layer: other layers import core, never the reverse.",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
