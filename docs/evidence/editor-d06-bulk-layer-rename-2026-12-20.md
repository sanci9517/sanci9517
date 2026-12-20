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

Release verification:

- Runtime commit: `7a3ca704cf5faa7070de9393cd871dbe2f5a37c3` on `v2/foundation`.
- `npm run deploy:safe` passed the migration safety gate and deployed existing Worker `sanci9517-streamer-brand`; no D1 migration was applied.
- Wrangler reports the deployed version `4bbfd3dc-0e6d-48bc-807f-adee7336eabf` at **100%**.
- Production `/api/health` returned **200**. SHA-256 readback matched local bytes for Editor index (`70dfa143d1f427d586ebb7f1a398f160da9550baa9a1f3244ec47cf58ac554f4`), app (`77e2b7c70e1b93ab085b10517a84b3ff92633cdceb6a0545a5586169cf0f71b8`), commands (`b1c8b96fe17ed0e03def3c8f99022421dac1c8774cab923920b1e710d8725721`), and templates CSS (`6b8d1669ad6945b03f317603b5053ed76a38902618e8310855d07b71de46a3b5`). Production source-smoke passed.
- D1 postflight repeated the same counts and migration marker, again **882 rows read, 0 written**.
- GitHub Actions for this commit passed: Editor Core Test `50605168395` (including all 12 layout shards), Twitch Integration Check `50605168414`, F0 baseline `50605168411`, Canonical Creator Platform Plan `50605168476`, Canonical Plan Active Point Audit `50605168468`, and Production Worker source smoke `50605168337`. The Twitch deploy job was skipped because this was not a Twitch release.

No D1 migration or mutation was required. D-06 remains open pending remaining implementation, full Editor scope, tenant-isolation evidence, and the deferred manual acceptance block.
