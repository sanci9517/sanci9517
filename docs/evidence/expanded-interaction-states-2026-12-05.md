# Expanded native interaction states — EDT-039 follow-up

Date: 2026-12-05. Base: `8f04c98`. Scope: typed Page Model interaction styles and actual editor/public renderer behavior; no new dependencies, storage/schema migration, provider or integration changes.

## State contract

- Retains hover and keyboard-focus-visible with their 26 typed visual properties, responsive scopes, validation, history and legacy compatibility.
- Adds `active` (Lenyomás): authored native buttons and genuine safe linked actions. Native selector is gated to `button:not(:disabled)` or `a[href]`; an arbitrary focusable Canvas wrapper cannot acquire a visitor press style. Empty or invalid link destinations hide the control and cannot publish or render invalid active CSS. Previously authored active values stay dormant while repairing link content.
- Adds `expanded` (Kinyitva): authored accordion and dropdown, legacy structured accordion and authored native-dialog modal. The whole component receives its expanded appearance while its own immediate details group contains an open detail, or its own native dialog has `open`. The selector is structurally scoped and never follows an arbitrary child Page Model node's detail. Editor Canvas hosts are explicitly included for actual detail disclosure. Dialog Canvas remains preview-only.
- Explicit editor state selection is transient and independent from actual pressed/open state. Selecting preview does not press native UI, fire actions, alter detail `open`, launch dialogs, or persist the preview flag.
- Expanded is a persistent baseline; hover, active and keyboard-focus-visible can override in cascade order. Native selectors use equal specificity. Hover retains mouse-capability gating; active is not mouse-only. Reduced motion suppresses only state transforms, preserving static visual cues.
- New state values use only `desktop`, `tablet`, `mobile` scoped typed visual fields; malformed state names, unsupported element state combinations and injected style values fail validation. Public CSS ignores invalid values defensively. Component library snapshot validation, subtree duplication and node clipboard preserve typed authored states. The deliberately narrow appearance-only style clipboard remains separate from interactive state data.
- Checked/disabled are **not exposed as invented states**: current Page Model does not separately model individual form checkbox/radio/submit controls with their own node style target. No arbitrary text or form-container matches a synthetic checked/disabled state. A future independent native form-control authoring model can add them to the shared contract.

## Open-source study

Reviewed actual Tailwind CSS v4.1.17 `packages/tailwindcss/src/variants.ts` (state/Forms/Interactive definitions around lines 688–722) and repository MIT license from:
- https://raw.githubusercontent.com/tailwindlabs/tailwindcss/v4.1.17/packages/tailwindcss/src/variants.ts
- https://raw.githubusercontent.com/tailwindlabs/tailwindcss/v4.1.17/LICENSE

The source uses real `:active`, `:checked`, `:disabled`, and native open-state selectors, and gates hover by capability. Adapted those native selector concepts to the existing closed Page Model registry, per-node semantics, structural disclosure scoping and responsive state CSS. No Tailwind packages, implementation code, interface or assets were copied or vendored.

## Test evidence

- `node --test public/editor-v2/tests/expanded-interaction-states.test.js public/editor-v2/tests/state-tokens.test.js public/editor-v2/tests/visual-effects.test.js` — 18 tests passed. Semantic availability, disallowed states, typed responsive inheritance, reset and Undo/Redo, invalid declarations and scope rejection, links repaired without losing styles, subtree duplicate, clipboard paste, canonical reusable component snapshots, previous state and visual style compatibility.
- `CHROMIUM_PATH=/tmp/chromium node --test --test-concurrency=1 tests/browser/editor-expanded-interaction-states.test.js` — 1/1 pass. Actual Chromium fixture uses native mouse down/up and keyboard Space, summary click/keyboard toggling, native dialog Escape close, draft API versus published fixture snapshots, explicit preview styling without triggering actions, unsupported selection reset, tablet edit/inherit/reset/Undo/Redo, save/reload/publish, mobile inheritance, reduced motion and touch hover protection. Includes owned-detail structural isolation and focus-visible priority. Browser app/renderer loaded from repository, API backed by isolated test fixture; no real user data accessed and no deployment claimed.
