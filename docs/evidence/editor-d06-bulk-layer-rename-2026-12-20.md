# D-06 bulk layer rename

Date: 2026-12-20
Scope: `77.44.7.D` / WEB-011, Creator Master section 38.4.
Branch: `v2/foundation`.

Added an atomic `hierarchy.rename` command and a Layers dialog for replacing literal text across the selected layer names. The dialog previews every changed name before applying; HTML-like input is shown as text. The command is one Undo/Redo step, rejects root or locked selections as a whole, and rejects unmatched searches and empty or overlong results without partial updates. Save and Publish remain separate.

Verification performed:

- The complete browser hierarchy file passed **7/7**, including bulk rename and group/ungroup Save/reload/Publish lifecycle checks at 390 px and 1366 px.
- `npm run test:editor` passed: template checks **26/26**, preference checks **28/28**, Linux subreaper checks **3/3**, Editor core suite **745/745**.
- `node --test tests/editor-public-asset-cache-bust.test.js` passed **19/19**.
- `python3 tests/plan-contract.test.py` passed **22/22**.
- `python3 scripts/build-feature-traceability.py --check` passed **396 mappings**; this does not certify D-06 acceptance.
- `node --check public/editor-v2/app.js`, `git diff --check`, and Wrangler deploy dry-run passed. The dry-run packaged 557 assets (3326.72 KiB, 722.81 KiB gzip).
- Fresh production D1 preflight used one read-only SELECT: **46 pages**, **793 editor revisions**, **42 media rows**, latest marker `0078_media_asset_caption.sql`; **882 rows read, 0 written**.

The feature code is ready for the `v2/foundation` release flow. No D1 migration or mutation was required. D-06 remains open pending the remaining implementation, full Editor scope, tenant-isolation evidence, and the deferred manual acceptance block.
