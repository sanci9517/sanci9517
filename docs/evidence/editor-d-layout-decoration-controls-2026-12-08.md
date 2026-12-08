# D – Responsive Inspector layout and decoration controls (2026-12-08)

Scope: the existing typed, responsive Inspector, shared canvas/public renderer, style snapshots and layout presets; no new dependencies, storage, network service, migrations or publication side effects.

- 19 additional typed responsive fields: align-content, justify-items, justify-self, grid auto rows/columns, numeric font variant, kerning, text-decoration style/color, background origin/clip, four per-edge border styles and four per-edge border colors.
- Existing alignment controls support both flex and grid as appropriate, and row/column gap supports flex. Strict enum and hex/transparent validation rejects invalid values instead of overriding a valid wider breakpoint.
- Appearance snapshots preserve the new decoration/typography settings without copying layout controls. Layout presets clear obsolete container alignment and implicit-track values and reset child justify-self at the targeted breakpoint. Longhands follow shorthand in the canonical CSS mapping. The inline rich-text editor inherits text decoration/typography.
- 116 responsive registered controls (previously 97). Existing Save and Publish separation, tenant scope and history semantics are unchanged.
- Focused layout-presets, capability-contract and visual-effects tests: **28/28 PASS**; JS syntax checks passed.
- A real Editor/public responsive fixture covers authored grid implicit tracks, alignment, typography, border and clipping with desktop/tablet/mobile cascading. Cleanup uses bounded test lifetime and closes the browser before server connections. This is a defensive cleanup improvement; the cause of the earlier hosted browser step remaining in progress is not established.
- The local Chromium launch failed before assertions (wrapper cannot find /usr/lib/chromium/chromium). Browser acceptance remains open pending hosted execution.

Canonical point 77.44.7.D stays OPEN. This evidence certifies the focused implementation/test slice only, not the complete visual editor lifecycle or all EDT requirements.
