# Forgot Password — Mandatory Visual Corrections

## Root cause

The shared authentication rule in [globals.css](../../frontend/app/globals.css) applies `.arves-auth > section { max-width: 62rem; }` after the page’s Tailwind utilities. That rule overrode the Forgot Password card’s intended `max-w-[468px]`, producing a 963.84px card and 890.56px input at a 1280px viewport.

## Fix

Only [forgot-password/page.tsx](../../frontend/app/forgot-password/page.tsx) was modified. Its dedicated `.forgot-card` rule now explicitly sets `width: 100%` and `max-width: 468px !important`, preserving responsive behavior while taking precedence over the shared authentication rule.

## Computed before/after

| Viewport | Before card | After card | After input |
|---|---:|---:|---:|
| 1024×768 | 963.84px | 468px | 394.72px |
| 1280×720 | 963.84px | 468px | 394.72px |
| 1366×768 | approximately 963.84px | 468px | 394.72px |
| 1440×900 | approximately 963.84px | 468px | 394.72px |
| 1920×1080 | approximately 963.84px | 468px | 394.72px |

The corrected card is centered and remains naturally responsive below the maximum width.

## Final micro-refinement

- The shared `.arves-auth > section > section` rule was also overriding the confirmation section with 32px nested padding and a dark nested surface.
- Added a higher-specificity Forgot-only override so `.forgot-confirmation` has `padding: 0`, no border, and a transparent background.
- Confirmation actions now use a full-width blue `Back to sign in` primary button with centered `Try another email` secondary action below.
- Confirmation content now aligns with the card’s branding/content edge and the card height dropped from approximately 479px to approximately 415px at the tested 1280px desktop state.
- Dark placeholder contrast was raised to `#cbd5e1`; dark input boundary remains `rgba(148,163,184,0.32)`.

## Verification

- Compact default form and confirmation state use the same single outer card.
- Desktop Light/Dark default, validation, and confirmation screenshots captured.
- Mobile Light/Dark and mobile confirmation screenshots captured.
- Keyboard focus screenshot captured.
- Synthetic email values only.
- Existing/nonexistent API response equivalence remains true.
- Production build smoke-tested with no development indicator.

## Validation commands

- `npm.cmd run lint`: Passed
- `npm.cmd exec -- tsc --noEmit`: Passed
- `npm.cmd run build`: Passed
- `git diff --check`: Passed

## Remaining limitations

- Fresh 429 rate-limit screenshot was not captured in this correction pass; backend rate limiting was verified in the Phase 9 live audit.
- 200% zoom evidence was attempted through browser keyboard zoom, but exact browser zoom reporting is not exposed by the available automation surface.
