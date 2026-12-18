# Video caption tracks: D-06 implementation evidence

Date: 2026-12-18

Plan cursor: `77.44 / WEB-011 → 77.44.7.D D-06`
Acceptance state: **OPEN / NOT CERTIFIED**

## Scope

Added native WebVTT caption track support for legacy video elements in the Visual Editor. The upload route accepts UTF-8 WebVTT only after validating its header and disallowed control bytes. Editor selection is tenant-scoped and stores the VTT asset ID plus its language on the video node. The Editor preview reads the file through the authenticated media route. Public media authorization requires a valid video source, caption language, same-site asset, and the renderer-supported legacy video shape; authored-content videos fail closed because their renderer does not emit a track.

Save and Publish remain separate. Save/reload keeps the selected track in the private draft. Public HTML receives a `<track kind="captions">` and public media URL only after an explicit Publish. Caption references also participate in media usage/archive checks.

No database migration, schema change, new service, or billable operation was made.

## Verification

- `npm run typecheck` — passed.
- `npm run test:media` — 147 passed, 0 failed.
- `tests/media-api.test.js` after the fail-closed authored-content guard — 85 passed, 0 failed.
- `npm run test:editor` — 736 passed, 0 failed.
- Browser parity: `tests/browser/editor-legacy-media-parity.test.js` — 4 passed, 0 failed. Covers tenant media selection, private preview, Save/reload retention, no public change on Save, and public track after separate Publish and reload.
- Publication contracts and asset cache-bust tests — 38 passed, 0 failed.
- `python3 tests/plan-contract.test.py` — 22 passed.
- `python3 scripts/build-feature-traceability.py --check` — all 396 source mappings match; acceptance remains NOT CERTIFIED.
- `python3 scripts/check-canonical-plan.py` — passed; one canonical plan and complete 13-file master verified.
- `python3 scripts/audit-active-plan-point.py` — cursor remains `77.44 / WEB-011`, next `77.44.7.D`; functional acceptance NOT CERTIFIED.
- `npm run test:web013:migration-gate` — passed; `deploy:safe` does not apply D1 migrations.
- `git diff --check` — passed.
- `npx wrangler deploy --dry-run` — passed, read 553 public assets (3,324.47 KiB, 723.12 KiB gzip); no deployment performed by the dry run.

## Production preflight before release

- Read-only Cloudflare D1 Studio query: `SELECT name, applied_at FROM d1_migrations ORDER BY name;` returned 80 rows and `rowsWritten: 0`; applied migrations include `0078_media_asset_caption.sql`. This change requires no migration.
- Before this release, production deployment `2c228c55-f557-4f02-9126-aa6b9ebaed4b` had version `5abf3988-2744-4354-892c-28ee697a7ba7` at 100% traffic.
- `GET /api/health` returned HTTP 200 with `{"ok":true,"service":"sanci9517-streamer-brand","version":"2.0.0","server":"cloudflare-worker"}`.

## Release record

Runtime commit: `2f642352bdb938bb3ea767462c30004776d7ec38` (`feat(editor): add tenant-scoped video captions`), pushed fast-forward to `v2/foundation`.

GitHub Actions for the exact runtime SHA all passed: Editor Core Test (`50357686245`), Twitch Integration Check (`50357685393`), F0 baseline (`50357685518`), production Worker source smoke (`50357686082`), Canonical Plan Active Point Audit (`50357685731`), and Canonical Creator Platform Plan (`50357685198`).

Cloudflare deployment `4a0080d8-9436-4d23-9c92-81e7cc610063` reached 100% on Worker version `fc528b4a-13a8-4a26-a543-56bcb8a09491` (version number 4858). Production `GET /api/health` returned HTTP 200 after rollout. SHA-256 of both deployed files matched the repository exactly:

- `public/assets/page-renderer.js`: `750ce5f67622d616aa05781096e8f07535de0c7d11e198e017526fb873dc400d`
- `public/editor-v2/ui/legacy-media-inspector.js`: `df56573d82bf962e609edfd45dbb136745529a670e66912a28ad787b3ac75136`

The rollout used the existing automated Cloudflare build/deployment path. No migration or paid service was triggered.

## CI duration improvement

The runtime commit's Editor Core workflow took 10m44s. Its slowest layout shard was shard 0 at 640s. Logs showed `editor-inspector-lifecycle.test.js` alone took 206s, while shard 1 had been one of the lightest jobs. CI-only commit `ef64548fe9794450724406482faaf641f0981c47` moved that suite from shard 0 to shard 1 without adding a runner or changing suite coverage. The exact-once split contract passed locally (6/6 tests), as did dry runs for both affected shards.

The exact-SHA follow-up CI passed: Editor Core Test (`50360018293`), Twitch Integration Check (`50360018284`), and F0 baseline (`50360018261`). Editor Core duration fell to 8m42s (122s / 19% shorter). The maximum layout shard fell to 501s (139s / 22% shorter); shard 0 fell from 640s to 359s, and the moved shard 1 completed in 419s. The matrix remains at 12 layout jobs.

The recorded tests verify this caption-track slice. They do not establish full D-06 acceptance, account-to-account clipboard isolation, fresh-account parity, or completion of all Editor requirements. Those acceptance checks remain open.
