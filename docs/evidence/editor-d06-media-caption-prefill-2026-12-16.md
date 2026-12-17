# D-06 Editor asset caption prefill — 2026-12-16

## Scope

When an existing Media Library asset is selected for a shared Editor image, gallery, or carousel row, its bounded caption metadata now fills the authored caption only when that field is blank. The same applies to the legacy image Inspector. Existing authored captions are preserved. Existing alt-text behavior, decorative-image handling, mutually exclusive source fields, draft Save, and separate Publish are unchanged.

No schema, API, D1, or R2 change is included. This reuses the authenticated tenant-scoped Media Library response. No third-party dependency or paid service was added.

## Local verification

- `tests/browser/editor-media-source-switch.test.js`: 6/6 PASS, including 390px shared image/gallery/carousel selection, blank-field prefill, authored-content preservation, Save/reload, and separate Publish/public parity.
- `tests/browser/editor-legacy-media-parity.test.js`: 4/4 PASS, including preservation of an existing legacy caption and prefill of a blank legacy image caption.
- `tests/editor-public-asset-cache-bust.test.js`: 19/19 PASS; shared and legacy Inspector imports use the new release identity.
- `npm run test:editor`: 730/730 PASS.
- `npm run typecheck`: PASS.
- `python3 tests/plan-contract.test.py`, `python3 scripts/plan_contract.py`, and `python3 scripts/audit-active-plan-point.py`: PASS; cursor remains `77.44 / WEB-011 → 77.44.7.D`; functional acceptance remains NOT CERTIFIED.
- `git diff --check`: PASS.

## Release and acceptance

The change has no production database or object-storage writes.

- Production D1 preflight: `SELECT name FROM d1_migrations ORDER BY name DESC LIMIT 8` returned migrations through `0078_media_asset_caption.sql`; 8 rows read, 0 written, `changed_db: false`.
- `npx wrangler deploy --dry-run` — PASS; read 553 asset files and exited without deploying.
- Exact-SHA GitHub workflows for `b60e1d96bcc4fe3217f9268950470c9b24e8c151` — all six PASS: Editor Core (`49875091070`), Production Worker source smoke (`49875090917`), F0 baseline (`49875091271`), canonical plan (`49875091162`), active point audit (`49875090908`), Twitch integration (`49875091045`). The subsequent four-shard Editor Core CI also passed on `0a773898c6c8c963364e7110ba5014ac7092f140` (`49902971295`).
- Production Worker deployment `85b45c6b-9a45-46f9-ba79-59d21eb733e4`, version `8c4c2272-a9b6-43e7-b454-781b10c7fc83` (#4837), is at 100% traffic. `/api/health` returned HTTP 200. The served SHA-256 values match the `b60e1d9` source for `app.js` (`1858b1ba17e7a39b782e62d63b003e446d6c921b60fc849c6488d1d1ee1c2c3e`), `element-content-controls.js` (`50e28aa5842716ede7f3c499c33f93139b1587495b1966cecaa0a1c80b029659`), `card-content-inspector.js` (`711166613a1e2007309711a1bd15d81b00428b299de207c01eb64af3378e563b`), `legacy-media-inspector.js` (`e81ba06de25806463e5394e7e63c5b4feace16bbb74aa53fe75c65b7fb1475e5`), `media-reference-replacement.js` (`408a397a58f38176f10eb0aa5d8f3865b23200d07729041a35dcc1db93dd6713`) and `property-controls.js` (`b3fdebaacc88216930183feaae43d52158565f57fa14be0566acefb0d74412a7`).
- No production D1/R2 writes were made. Release telemetry: `20261217025505-4b6ebe81` (manual; evidence and CI/deployment readback).

D-06 and RES-007 remain OPEN / NOT CERTIFIED. This slice does not certify full Visual Editor acceptance.
