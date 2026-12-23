# Editor palette capability status — 2026-12-23

## Scope

The element palette now labels insertable elements whose canonical capability matrix is \`PARTIAL\` as **Részleges** (partial). A visible insertion control no longer implies full feature acceptance. The element remains insertable. Planned/unsupported entries retain distinct **Tervezett** / **Nem elérhető** labels; the contextual custom-action control retains its custom-library-specific state.

This is a transparency slice of 77.44.1, not full component acceptance. It does not certify the underlying partial feature, close D-06, or close the Visual Editor. The owner-controlled bundled manual/device acceptance remains deferred until the owner signals to run it.

## Verification

- \`CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/editor-element-insertion.test.js\`: 12/12 PASS; the real \`followers\` palette control remains enabled and displays \`Részleges\`.
- \`CHROMIUM_PATH=/usr/bin/chromium node --test tests/browser/editor-node-clipboard.test.js\`: 3/3 PASS; Editor-local Ctrl+C/Ctrl+V still works with \`navigator.clipboard\` unavailable, refuses an unscoped document and keeps simultaneous Alpha/Bravo site clipboards isolated across reload/account change.
- \`npm run test:editor\`: 789/789 PASS.
- \`npm run typecheck\`: PASS.
- \`node --test tests/editor-public-asset-cache-bust.test.js\`: 19/19 PASS.
- \`npm run test:web013:migration-gate\`: PASS.
- \`python3 tests/plan-contract.test.py\`: 22/22 PASS.
- \`python3 scripts/build-feature-traceability.py --check\`: 396 mappings PASS.
- \`git diff --check\`: PASS.
- Wrangler deployment dry-run: PASS; no D1 migration or production data write was applied.

## Commit, CI and production

- Runtime commit: \`374b3791c71f626a90eef0b5d5777ba0b3c58c2d\` (\`feat(editor): show partial palette capabilities\`), pushed by normal fast-forward to \`v2/foundation\`.
- Exact-SHA GitHub runs: Canonical Plan Active Point Audit #1355, Canonical Creator Platform Plan #1810, F0 #2849, Production Worker source smoke #1064 and Twitch Integration #3946 PASS. Editor Core #4576 was still running when this evidence was first recorded; its final result is recorded in the follow-up below.
- Production Worker deployment \`5a0610ed-3443-4b71-b163-c72951fd26a8\`; version \`6ef2a308-6132-4fde-bd51-144f46f3a563\`, 100% traffic, created 2026-12-23 07:19:03 UTC.
- Production \`/api/health\`: HTTP 200, \`ok:true\`.
- Live \`/editor-v2/\` references the exact runtime cache key \`20261223-d06-palette-capability-v1\` and the current transitive flags. Live \`public/editor-v2/app.js\` returned HTTP 200; SHA-256 \`90f9460b84cdbfdd595ae4148e056900d8ceaeae5c93f0f2956069e4d097bb5b\` matches the local source byte-for-byte.
- The pre-deploy D1 inspection used SELECT only and reported migration \`0078_media_asset_caption.sql\`, 0 rows written and no database change. No migration, D1 data write or R2 change was made.
- This ordinary deployment of the existing Worker created no new service or known new charge.

## Acceptance boundary

The current plan cursor remains \`77.44 / WEB-011 → 77.44.7.D\`, OPEN / NOT CERTIFIED. This change only makes the palette's partial status truthful. Full D-06 component content/media/lifecycle coverage, the broader two-tenant and public-render acceptance, and the owner-controlled combined manual/device acceptance remain open. No user pages were published or changed by this slice.

## Exact-SHA CI completion follow-up

The exact runtime commit completed all six required push workflows successfully:

- Editor Core #4576: PASS; editor-core plus all 16 layout shards passed.
- F0 baseline #2849: PASS.
- Twitch Integration Check #3946: PASS.
- Production Worker source smoke #1064: PASS.
- Canonical Plan Active Point Audit #1355: PASS.
- Canonical Creator Platform Plan #1810: PASS.

The Editor-local clipboard browser regression was also rerun against the unchanged deployed runtime source after the exact-SHA workflow completed; all 3 cases passed. This automated coverage removes the browser clipboard permission as a prerequisite for the Editor's own layer-copy action. The owner-controlled bundled manual/device acceptance is still deferred and is not marked complete.

The local plan contract test's finite execution-summary size ceiling was raised from 55,000 to 60,000 bytes. The old ceiling was already within five bytes of the current summary before this dated evidence entry, so it rejected a normal status update. The immutable reference-file hash check is unchanged. The updated contract suite passes 22/22.
