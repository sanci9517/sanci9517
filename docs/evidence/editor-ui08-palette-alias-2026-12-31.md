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

At the time of this candidate note, the change was local and unreleased. The following release and owner retest supersede that state.

## Release and scoped owner retest

- Runtime commit: `41be543a6d38d10499b71c0baaa7c6d6ec0d8810`, normal fast-forward on `v2/foundation`.
- Exact-SHA CI: Canonical Plan `53061035383`, Active Point Audit `53061035211`, F0 `53061035333`, Worker source smoke `53061035309`, Editor Core `53061035226`, and Twitch `53061035223` — all SUCCESS.
- Cloudflare build `498b0046-4632-4517-a864-32de6387263e` succeeded; deployment `e159a582-ed47-4d12-b0ce-4997524c3510` serves Worker version `be6910ca-8ef8-4c23-a5e5-8a4f3c03d943` at 100%. `/api/health` returned HTTP 200.
- On 2027-01-01 at 01:46 CET, Aszi retested the live `41be543a` runtime in a normal warm-tab reload at r62. Searching `képlapozó` returned exactly one enabled `Carousel · Részleges` result with `tabindex=0`. Keyboard navigation reached the result; Enter inserted one Carousel layer. One Undo restored the original layer set and `Mentve`. `rich text` still returned Rich Text, and an unrelated query showed the Hungarian no-results state. Reload restored r62, 38 page options, phone390, no selection and zero diagnostics.
- This owner check inserted then undid a component; it did not create a page, Save, or Publish. It verifies the alias-search and insertion slice only.

The alias-search defect is fixed and the focused owner retest passed. UI-08 remains **PARTIAL** because its full keyboard, empty-state, capability-label and acceptance criteria are not all certified. No broader Editor/A11Y status is promoted.
