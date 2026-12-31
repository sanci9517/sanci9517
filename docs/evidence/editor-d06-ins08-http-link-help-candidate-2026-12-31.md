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
- `npx wrangler deploy --dry-run` — PASS; 776 public assets read. The dry-run itself is non-mutating; release and SELECT-only D1 checks are recorded below.
- `node --test tests/browser/editor-content-system.test.js` — **2/2 PASS** (163.219 s). This is the existing broad Editor browser contract plus the native table-sorting regression above. Positive HTTP and negative `javascript:` assertions are in the focused D content-contract regression.

## Release and acceptance

Commit `8ade068f0695cd683806f5b6acd56a6a30663d66` was pushed to the authorized `v2/foundation` branch as a normal fast-forward from `1368ad0aaeb6f888cb86471e0043b2a152ae2770`. Exact-SHA GitHub workflows all passed: Canonical Plan `53040824513`, active-point audit `53040824489`, F0 `53040824493`, Editor Core `53040824592`, Twitch `53040824556`, and production source smoke `53040824533`.

Cloudflare automatically built exact commit `8ade068f` as build `610df210-3043-469e-9f32-b389eb42c476` (`stopped`, outcome `success`) and deployed Worker version `b90c60f4-5c4f-4590-adc6-e4f73d3ed313` on deployment `ec5988af-8e71-4541-882b-bb24e16452b5` at 100%. The exact-source smoke returned `/api/health` HTTP 200 and confirmed all four changed public asset hashes against the source:

| Public asset | SHA-256 |
| --- | --- |
| `public/editor-v2/app.js` | `20df54a6b19267c4539fab34995bedbfe5068e4a7db3ccb27b613befe8b0284c` |
| `public/editor-v2/core/authored-content.js` | `e3e05c9f7b8e61132f16d5ad1189996619dc893b73512c5b4948084d6d845553` |
| `public/editor-v2/index.html` | `57bfde7588c45075d7580c65032a597eeb304c92972c18e7e3d6d8fc88a969f3` |
| `public/editor-v2/ui/element-content-controls.js` | `90bdcdb0b3a4432ec66c80a35eaaf560c8946ea6c990ba666b1003d193cf1f0f` |

The read-only D1 preflight and postflight both returned 95 migration markers, 681 schema objects, 48 pages, 812 editor revisions, and 55 media rows, with zero writes. The automatic Worker build used the existing `npm run deploy:safe` configuration. The Cloudflare Build Minutes API reported that the account limit had not been reached. No D1 or R2 production mutation occurred.

After deployment, Aszi's scoped warm-tab r62 check confirmed the Inspector displayed HTTP help, accepted the HTTP URL in the unsaved field, rejected a `javascript:` value with linked feedback, and cleared the feedback after correction. Two Undo operations and reload restored the original anchor and saved state. No navigation, Save, Publish, or create occurred. This owner-reported property/validation observation is not full URL routing or public-navigation acceptance.

No acceptance status is changed: INS-08's historical targeted PASS and the scoped INS-11/INS-14 observations remain as recorded in the row register. Broader D-06 acceptance remains OPEN / NOT_CERTIFIED.
