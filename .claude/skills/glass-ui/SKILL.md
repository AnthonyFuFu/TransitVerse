---
name: glass-ui
description: TransitVerse's frosted-glass (iOS-style) UI material and component rules. Use when building or restyling any UI chrome in this project — toolbars, panels, docks, HUDs, menus, dialogs — especially UI floating over a 3D canvas. Pairs with frontend-design (which decides palette/type); this skill defines the glass material, layering and performance limits.
---

# Glass UI for TransitVerse

Glass is a **material for floating chrome**, not a page background. It works because there is something rich behind it — in this project, a live 3D scene. Use it for UI that floats above content; keep reading surfaces (long text, forms) on solid or near-solid fills.

## Where the code lives

- Tokens: `src/shared/styles/tokens.css` (CSS custom properties; single source of truth)
- Components: `src/shared/ui/` — `GlassPanel`, `GlassToolbar`, `GlassButton`, `GlassDock`, etc.
- Never re-declare blur/border/shadow values inline in feature code; compose the shared components or use the tokens.

## The material

A glass surface is four layers. All four must be present or it reads as "grey transparent box":

1. **Tint** — semi-transparent fill: `background: var(--glass-tint)` (light glass ~ rgba(255,255,255,.10–.18) on dark scenes; dark glass ~ rgba(16,20,28,.45–.6)).
2. **Blur + saturation** — `backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate))` with `-webkit-` prefix. Saturate (160–190%) is what makes it feel like iOS rather than fog.
3. **Edge highlight** — a 1px inner light edge, stronger on top: `box-shadow: inset 0 1px 0 rgba(255,255,255,.25), inset 0 0 0 1px rgba(255,255,255,.08)`. Optionally a top-to-bottom gradient border via a masked pseudo-element.
4. **Depth shadow** — soft, large, low-opacity drop shadow to separate from the scene: `0 8px 32px rgba(0,0,0,.28)`.

```css
.glass {
  background: var(--glass-tint);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  border-radius: var(--radius-panel);
  box-shadow: var(--glass-edge), var(--glass-shadow);
}
```

## Hierarchy (elevation levels)

Use 2–3 levels max, distinguished by blur strength and tint opacity, not by colour:

| Level | Use | Blur | Tint |
|---|---|---|---|
| `glass-1` | toolbars, HUD chips | 16px | lighter |
| `glass-2` | side panels, docks | 24px | medium |
| `glass-3` | modals, popovers over other glass | 32px | denser (more opaque, for legibility on glass-on-glass) |

Radii follow hierarchy too (concentric): inner element radius = outer radius − padding. Do not put one radius on everything.

## Legibility rules

- Text on glass: weight ≥ 500 for small text; check contrast against the **brightest plausible** scene behind it, not the average.
- If contrast can't be guaranteed, raise tint opacity — never add a text-shadow halo.
- Provide fallback when `backdrop-filter` is unsupported or `prefers-reduced-transparency: reduce`: switch to a near-opaque tint.

```css
@supports not (backdrop-filter: blur(1px)) { .glass { background: var(--glass-fallback); } }
@media (prefers-reduced-transparency: reduce) { .glass { background: var(--glass-fallback); backdrop-filter: none; } }
```

## Interaction states

- Hover: tint +4–6% opacity. Press: scale(0.97) + tint +8%. Selected/active tool: accent-coloured fill at low opacity plus accent icon — not a thick border.
- Focus: visible 2px accent ring with offset (keyboard users must see it on glass).
- Motion answers actions only (open/close panels, tool switch): 150–250ms, spring-like ease `cubic-bezier(.2,.8,.2,1)`. Respect `prefers-reduced-motion`.

## Performance over WebGL (important)

`backdrop-filter` re-samples the canvas behind it every frame the canvas changes.

- Keep glass surfaces **few and small**: ~3–5 on screen at once over a live canvas. Never make a full-screen glass layer over the Canvas.
- Don't animate `backdrop-filter` values or the size of a glass element continuously; animate `transform`/`opacity` only.
- Don't nest backdrop-filtered elements inside each other (glass-3 over glass-2 is fine as siblings/portals, not as descendants).
- If FPS drops (check with drei `PerformanceMonitor` / r3f-perf), lower `--glass-blur` before anything else.

## Don'ts

- No glass on body/page backgrounds or behind long-form text.
- No rainbow/gradient "glassmorphism" blobs as decoration — the 3D scene is the backdrop.
- No pure-white borders at full opacity; edges stay ≤ 30% white.
