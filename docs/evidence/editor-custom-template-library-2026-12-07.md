# Tenant-scoped saved Editor templates — 2026-12-07

## Scope and result

Implemented and released the custom page-template library in the Editor. The library stores a sanitized, server-saved page snapshot as either user-private or shared within the active site. Applying a saved template creates a detached draft with regenerated node/interaction IDs; it does not overwrite the source page or publish. Factory templates remain separate and immutable. This is one Editor feature slice, not completion of D-06, the full D block, or the Visual Editor acceptance.

## Source and tenant boundaries

- Runtime commit: `07a39ed87cc6e49e587a58b7412f9e5427984a57` (`feat(editor): add tenant-scoped saved templates`).
- CI assertion follow-up: `860c37010b856c639955982964055a34729f914d` (`test: refresh template release assertions`).
- Branch: `v2/foundation`; both commits were pushed as a normal fast-forward.
- Private templates are owner-scoped. Site-shared templates require active-site membership; the mutation transaction rechecks membership to prevent a revocation race. Requests require Editor authorization, same-origin writes, no-store responses, and the authenticated user/site scope. Applying a template strips page route/shell metadata and assigns fresh identifiers.
- Save and Publish remain separate.

## Files and test coverage

- API: `src/routes/admin/editor-templates.ts`, registered in `src/index.ts`.
- Editor UI and conversion: `public/editor-v2/app.js`, `public/editor-v2/index.html`, `public/editor-v2/editor-templates.css`, `public/editor-v2/core/editor-templates.js`.
- Additive schema: `scripts/pending/0066_editor_site_template_library.sql`, exact SHA-256 `b92d3324410fc546f4c5e8efe80c66d178dbb8abbfca076f291bfa185efcb987`; manually applied migration hash is recorded in `scripts/d1/manual-migrations.json` and excluded from automatic replay by the migration safety gate.
- Tenant, migration, UI, and lifecycle coverage: `tests/editor-templates-routes.test.js`, `tests/editor-templates-migration.test.js`, `public/editor-v2/tests/editor-templates.test.js`, `tests/browser/editor-template-start.test.js`.
- Traceability: EDT-041 entries were added to `docs/evidence/feature-traceability.json`.

## Production D1 preflight and migration

The production preflight used SELECT-only statements. Before applying 0066, the latest migration marker was 0065; the template table and marker were absent. Baseline counts were 27 pages, 1 site, 1 user, 1 membership, 30 media rows, and 1 form. D1 SELECT responses reported zero writes and zero changes. The additive migration created the template table and four indexes, then recorded the exact migration marker through the bounded manual-migration procedure. No existing records were rewritten or deleted.

SELECT-only postflight confirmed the expected table, columns, indexes, one 0066 ledger marker, 68 migration rows total, unchanged baseline entity counts, zero template rows, and no orphan sites/owners. `PRAGMA foreign_key_check` returned no rows. The account had 3/10 D1 databases and the DB was approximately 9.26 MiB of the 5 GiB quota before the change; the recorded file-size increase was 24,576 bytes. The Cloudflare Builds quota endpoint reported `has_reached_build_minutes_limit=false` with refresh date 2026-12-31. No paid service or R2 operation was used.

`PRAGMA integrity_check` could not be verified through the production D1 API: Cloudflare returned `SQLITE_AUTH`. This is recorded as unverified, not as a pass. An initial preflight that included raw PRAGMA statements also returned `SQLITE_AUTH` before any mutation; the actual preflight was then repeated with SELECT-only statements.

## Verification

- `npm run test:editor`: 61/61 Editor unit files; template route/migration 2/2; preferences 15/15; runner 4/4 (local run before this test-only follow-up).
- `node --test tests/browser/editor-template-start.test.js`: 1/1 with loopback networking enabled.
- `npm run test:web013`: 116/116 with loopback networking enabled.
- `npm run typecheck`: PASS.
- `npm run test:web013:migration-gate`: PASS; confirms 0066 is hash-pinned and excluded from automatic replay.
- `node --experimental-loader ./tests/ts-extension-loader.mjs --test tests/web013-live-activation-contract.test.js tests/integrations-admin-contract.test.js tests/editor-templates-routes.test.js tests/editor-templates-migration.test.js`: 4/4, covering the two stale CI expectations corrected in commit 860c370.
- `npm run deploy:safe -- --dry-run` with an isolated XDG config: PASS; Wrangler 4.130.0 read 481 assets, total 2341.19 KiB (509.75 KiB gzip) and resolved the expected D1/R2/asset bindings.
- `git diff --check`: PASS.
- `python3 scripts/check-canonical-plan.py`: PASS (13 master files, 396 mappings; functional acceptance remains NOT CERTIFIED).
- `python3 tests/plan-contract.test.py`: PASS, 17/17.
- `python3 scripts/audit-active-plan-point.py`: PASS; current cursor remains `77.44.7.D`, acceptance `NOT_CERTIFIED`.
- `python3 scripts/build-feature-traceability.py --check`: PASS, 396/396 mappings after rebuilding the generated crosswalk for the two corrected test assertions.
- Hosted exact-SHA F0 baseline workflow `47886685903`: SUCCESS; [run](https://github.com/sanci9517/sanci9517/actions/runs/47886685903).
- Hosted exact-SHA Twitch Integration workflow `47886685849`: SUCCESS; [run](https://github.com/sanci9517/sanci9517/actions/runs/47886685849).
- Hosted exact-SHA Editor Core workflow `47886685948`: still IN_PROGRESS at step 17, “Run Editor browser layout regression”, when recorded; do not treat as full hosted Editor CI PASS. [Run](https://github.com/sanci9517/sanci9517/actions/runs/47886685948).
- Runtime commit `07a39ed` exact-SHA Production Worker source smoke workflow `47885027675`: SUCCESS; [run](https://github.com/sanci9517/sanci9517/actions/runs/47885027675).
- The latest observed production deployment is `3c95ace2-5b14-4254-9456-0b0d823a2606`, Worker version `dba9bc81-df79-49d8-a6dd-80a1ed605231` (#4456), at 100% traffic (Cloudflare Deployments GET during this run). The `/api/health` GET returned `{"ok":true,"service":"sanci9517-streamer-brand","version":"2.0.0","server":"cloudflare-worker"}`. The live `/editor-v2/` route returned HTTP 200.
- Production SHA-256 exactly matches the deployed bytes for `public/editor-v2/index.html` (`b0255193abac7ee5cbbbfc6b955bdc7ec4f3e705da0338eebe8894eae1fe6348`), `public/editor-v2/app.js` (`8f69bd8f689ddb3bb2e2ba7516ffa8b1b8afa2aab7f22df4a9ab32f8b1af1f98`), `public/editor-v2/core/editor-templates.js` (`42b2c4e4e0e7de0be6b477af06ef00b55ef54e272e1b076bf6eed8ca249d80cd`), and `public/editor-v2/editor-templates.css` (`f8be362e7921edcc6d7c77487d7fb9066aac4119886ebf831ebc8d129f15d7dd`). The test-only commit `860c370` changes no runtime assets, so a redundant deployment was not made.

## Remaining acceptance

`77.44.7.D`, D-06, D-01–D-07, the full D block, and Visual Editor functional acceptance remain OPEN / NOT CERTIFIED. The complete Editor manual/physical acceptance and two-user tenant acceptance are still deferred until the planned Editor scope is complete.

## Work-session timing

The partial implementation/release session is recorded in [the dev-metrics archive](dev-metrics/runs/2026-12-07/20261207174350-1a1afd89.json), measured at 2,417 seconds. This is wall-clock time excluding explicit pauses, not model compute time or an estimate for the remaining Editor work.
