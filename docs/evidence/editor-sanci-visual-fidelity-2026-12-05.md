# SANCI native visual-fidelity and shared fixed-route shell – 2026-12-05

Canonical scope: 38.11 WEB-011 / WEB-029 and EDT-041; active cursor 77.44.7.D remains OPEN / NOT_CERTIFIED. This is a source and release evidence note, not a second plan. The exact existing 2,172,499-byte master blob `579ed551bd0001cc117ae5b987c2050d3a352d04` is unchanged.

## Implementation
- All 29 first-party routes retain individually instantiable opt-in native model templates (30 entries including the common shell). Enhanced six editorial, eight creator/community and fifteen shop/product/journal/merch routes with existing first-party copy, images, sections, layout and actions. Local Inter/Bricolage Grotesque, 19 first-party SVG glyph files, responsive grid ratio presets, typed accordion/dropdown images/captions/links and tab panel headings/appearance, carousel aspect ratio, existing sponsor invitation motion, existing schedule and provider widgets.
- On a fixed route, an exact valid published site-default shell can now replace only the original header/footer: sanitized bounded inert snapshot, shared native renderer and token source, no duplicate page/provider loader, separately scoped CSS, matching anchor guard, all original page bytes unchanged when not opted in or on error. Save/Publish stays separate. Published snapshot, not draft, controls the shell. No automatic page binding, publication, migration, seed, provider operation or data mutation.
- New disclosure image sources use the same tenant/visibility/published-reference/MIME gates as other authored media. Cache identity updated transitively for the actual changed browser module graph.

## Local checks
- `npm run test:editor`: 507/507 core tests PASS (preferences and Python subreaper tests also pass).
- `npm run test:editor:publish-guard`: 41/41 PASS.
- `npm run test:web013`: 101/101 PASS including three fixed-shell tests and migration safety gate.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/media-api.test.js tests/integrations-admin-contract.test.js tests/f1-1-page-publication-ui.test.js tests/sanci-native-polish.test.js`: 92/92 PASS.
- `npm run typecheck`, `npx wrangler deploy --dry-run` (1122.54 KiB / gzip 259.70 KiB), traceability generation/check (396 items), master check, 17 plan contract tests, active cursor audit and `git diff --check`: PASS.
- New browser fixtures for fixed shell, catalog and creator templates added to existing CI test commands. Local browser attempt BLOCKED: /usr/bin/chromium wrapper exists but /usr/lib/chromium/chromium target is missing. No claimed browser PASS.
- Fresh production SELECT-only D1 preflight: 27 pages, 19 published, zero reserved route/shell rows, 27 reads, 0 writes, changed_db=false. (The prior release had 28; the count was already 27 before this release and this work made no writes.) Existing deployed Twitch Settings version a9311e97-2bfe-48aa-a85b-a1fbe9719b6b at 100%; Cloudflare Builds limit not reached. No new paid service or upgrade; billing not connectable, no production data writes.

## Remaining acceptance
Not pixel-identical: complex gradients, whole-card click target, carousel controls, exact original breakpoints, calendar/list/ICS parity, and certain dynamic provider layout behaviors still need full visual/browser verification and enhancement. Existing drafts are not overwritten. External provider live behavior and browser/physical-device acceptance are not certified. Release verification recorded separately after rollout.

## Production verification
- Runtime GitHub commit `898975a79e2c5b5aea0ee862e04ed95510d5fc11` on `v2/foundation`, exact local verified tree `0513a56f98841e7e1c12f76f74f1d54cb7cbba8a`; normal fast-forward expected-head update from `2f6341e8a194b33f9b6c6a67915447382556d044`. Previous Twitch Chat Settings preserved.
- Cloudflare build `0c43be57-cde0-49c8-857b-c7512f76a5cf` SUCCESS; deployment `b6d19daf-ee50-46a4-a65f-9beacc94a9a2`, Worker version `b1c49635-753f-4f0e-a1be-260fc680624c`, 100% traffic (2026-12-05 07:38:25 UTC).
- Direct HTTPS SHA-256 comparison: 70/70 changed public runtime assets (including routed Editor index and all 19 new glyphs) exact; 29/29 canonical fixed HTML routes exact. Personalized /p/twitch HTML has both expected new release keys. Health /api/health and /api/db-health PASS. Cloud Browser confirmed live home next-ad data, menu navigation, Rólam disclosure image/text/merch link; these are unchanged live routes, not evidence that a shell/native draft was published.
- Postflight SELECT-only D1: 27 pages, 19 published, 0 reserved routes/shell, 27 reads, 0 writes, unchanged database size 8,597,504 bytes. No production page or provider data was changed.
- Remote workflows: Production Worker source smoke #429, F0 baseline #1938, Twitch Integration #3035 SUCCESS. Canonical Plan audit #930 and canonical plan #1319 FAILED because source fingerprint was generated before the final property registry correction. Regenerated the source crosswalk in the documentation-only follow-up, and repeated local 396 source-map checks, 17 plan contract tests and cursor audit: PASS. No rerun or redundant deployment. Editor Core #3661 typecheck, unit, Forms/public browser, media and original showcase browser steps succeeded as observed; full layout/browser matrix still pending at last observation, so do not mark as PASS.
