# Verify Changes in TransitVerse

How to satisfy [[principles/prove-it-works]] here. "It compiles" is step 1, not proof.

## Static (every change)
- `npm run check` = `tsc --noEmit` + `eslint` + `vitest run` — all must pass
- Lint also enforces the core/ layer boundary (see `eslint.config.mjs`)
- `npm run build` when touching server code: `server/tdx.ts` imports `server-only`, so a client import fails the build
- A failed `next build` wipes `.next/`; rebuild before `next start`

## Runtime (any behavior or UI change)
- `npm run dev`, open the route the change touches: `/studio`, `/twin`, `/game`, `/game/orb-rift`, `/learn-3d`, `/`
- Drive the real user path (mouse / keyboard), not an internal function call
- Evidence = screenshot or recording of trigger + final state, plus a side effect when there is one (IndexedDB save survives reload, GLB export opens, undo restores)
- Studio geometry: also check undo/redo round-trip and save → reload

## Pure logic (core/, twin/transit/)
- Unit tests live next to the code as `*.test.ts` (vitest, node env, no WebGL)
- New behavior in core/ or transit/ gets a test; UI components move logic out into these layers first
- Seed randomness with `xorshift` (orb-rift `core/random.ts`) so generated mazes are reproducible
- Twin tests read the real `public/data/twin/taipei/index.json`: data rebuilds are covered too
- A test that only passes is not proof: break the code once and watch it fail

## Reporting
- Say which paths were exercised and which were not (e.g. TDX live data needs keys in `.env.local`)
