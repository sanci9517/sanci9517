# D-06 INS-08 HTTP link help candidate — 2026-12-31

## Scope

Aszi's 12/31 live Inspector check showed that `http://` links are accepted by the existing link validator while the Inspector help text listed only HTTPS and `mailto:`. This candidate corrects that copy mismatch. It does not change the accepted URL policy, link target behavior, navigation, Save, or Publish.

## Change

- The shared authored link help text now names `https://`, `http://`, and `mailto:` alongside internal paths and anchors.
- The cache refresh is limited to the Editor HTML entrypoint, its Editor app import of `element-content-controls.js`, and that UI module's authored-content schema import. The public renderer and all other authored-content importers retain their existing cache identities because the help text does not affect their behavior.
- The D-06 content contract test checks that HTTP remains accepted, `javascript:` remains rejected, and executable schemes are not presented as supported.
- The existing Editor-content browser test now exercises native Enter and Space table sorting in both the visitor renderer and Canvas: numeric descending order, one active `aria-sort`, third-press restoration to authored order, and no Save request/Page Model mutation. Existing table-header assertions inspect author text separately from the decorative sort marker.

## Local verification

- `node --test tests/editor-d-content-contract.test.js tests/editor-public-asset-cache-bust.test.js` — **69/69 PASS** (11 content contracts, 58 cache contracts).
- `npm run test:editor` — **953/953 PASS** after installing the repository's already-locked dependencies with `npm ci` (47 packages; no dependency or lockfile change).
- `npm run typecheck` — PASS.
- `python3 scripts/check-canonical-plan.py` — PASS.
- `python3 scripts/audit-active-plan-point.py` — PASS: `77.44 / WEB-011` → `77.44.7.D`, 396 mappings, functional acceptance remains NOT_CERTIFIED.
- `python3 scripts/build-feature-traceability.py --check` — PASS after regenerating the changed public source fingerprint.
- `npm run test:web013:migration-gate` — PASS.
- `npx wrangler deploy --dry-run` — PASS; 776 public assets read. No deployment or D1 operation was performed.
- `node --test tests/browser/editor-content-system.test.js` — **2/2 PASS** (163.219 s). This is the existing broad Editor browser contract plus the native table-sorting regression above. Positive HTTP and negative `javascript:` assertions are in the focused D content-contract regression.

## Release and acceptance

The local candidate is on `v2/foundation` at exact parent `1368ad0aaeb6f888cb86471e0043b2a152ae2770`; the prior local changes were preserved while the worktree fast-forwarded one commit, and the worktree is now at the remote tip. This candidate is **NOT COMMITTED, NOT PUSHED, and NOT DEPLOYED**. The current lease is held by the main integrator for this single INS-08/INS-11 evidence batch.

After the fast-forward, the focused contract/cache tests passed 69/69, the full Editor suite exited successfully (953 tests in the prior exact-candidate run), the Editor browser file passed 2/2, and typecheck, canonical plan, active-point audit, traceability, migration safety gate, and Worker dry-run passed. The exact remote-tip CI is 4/4 PASS: Plan `53033024291`, F0 `53033024211`, Twitch `53033024255`, and Editor Core `53033024280`; all Editor jobs, including the media-storage shard, completed successfully. A production SELECT-only D1 preflight read 95 migration markers, 681 schema objects, 48 pages, 812 editor revisions, and 55 media rows with zero writes. No production D1 or R2 mutation occurred.

The current production Worker remains unchanged at `a367562a-f922-4e04-9448-0584abf6710e`, 100% on deployment `7e07cd71-771d-4e34-92d2-11709ea6e97c`; the candidate is not in production. `/api/health` last returned 200 for this same unchanged version at 20:48 CET. No acceptance status is changed: INS-08's historical targeted PASS and all broader D-06 limitations remain as recorded in the row register.
