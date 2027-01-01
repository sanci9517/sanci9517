# UI-08 palette alias follow-up — 2026-12-31

## Owner-observed behavior

Aszi's actual Windows Chrome session was on r62 with runtime `8ade068` and the documentation-only HEAD `7a8c7fc`. The selected Heading layer `node_b1cbd157-c57e-473b-af6f-be26d4b14cf6` and breadcrumb `Oldal gyökér › Heading` remained selected while switching Design/Content and canvas-focus modes. The editor stayed `Mentve`.

- Searching `rich text` returned the enabled Rich Text button with the `Részleges` badge. Tab moved focus to its favorite control.
- Searching `carousel` returned the Carousel button with the `Részleges` badge.
- Searching `képlapozó`, a Hungarian alias for a carousel, returned no result. A nonsense query showed the Hungarian no-results message.
- Clearing the query and reloading restored r62, the phone390 viewport, 38 page options, no selected layer, and zero errors. No Save, Publish, or page creation occurred.

This is a real UI-08 alias-search gap: the palette's existing matcher searched the element label, canonical type, and help text, but had no Hungarian alias for Carousel. The historical UI-08 PASS is retained as historical evidence; current UI-08 remains PARTIAL until the released alias is manually retested and the rest of the row is accepted.

## Local candidate and checks

The local candidate adds only the verified `képlapozó` alias to Carousel palette search, preserves the existing accent-insensitive all-terms matcher, and assigns a fresh Editor entrypoint cache key. It does not change Page Model, Save, Publish, capabilities, tenant behavior, or persistence.

- `node --test --test-name-pattern='UI-08 Hungarian palette aliases' tests/browser/editor-layout.test.js` — 1/1 PASS.
- `node --test tests/browser/editor-layout.test.js` — 6/6 PASS, including the new UI-08 case.
- `node --test tests/editor-public-asset-cache-bust.test.js` — 58/58 PASS.
- `npm run test:editor` — 953/953 PASS.
- `npm run typecheck`, `npm run test:web013:migration-gate`, canonical plan check, 396-row feature trace check, Wrangler deploy dry-run, and `git diff --check` — PASS.

The candidate is local and unreleased. The owner has not manually tested the candidate runtime; no UI-08 full acceptance is claimed. Save and Publish were not exercised by this candidate test.
