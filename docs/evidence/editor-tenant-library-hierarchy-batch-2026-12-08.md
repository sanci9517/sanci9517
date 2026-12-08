# D-06 / EDT-011, EDT-012, EDT-015, EDT-038, EDT-041 – tenant library and hierarchy batch

Base: `37e477deba2180174bd7bd078e7b9784fa11268b` on the single authorized branch `v2/foundation`. Canonical master preserved byte-for-byte (`a700bfcc36261f08c361942398b7723b605921b4`, 2,245,483 bytes). The active `77.44.7.D` cursor remains OPEN / NOT CERTIFIED. This batch is implementation, not complete acceptance or an alternative roadmap.

## Implemented and reviewed

- EDT-011/012: one bounded hierarchy placement planner now validates pointer, keyboard and direct command admission using the same parent/container, subtree, cycles, locks and index contract. No-op moves preserve history, dirty state and redo. Invalid/stale targets are denied rather than clamped. Placing beside a locked sibling does not edit it; placing inside locked parents is refused. New collision, malformed model and no-op unit cases plus browser assertions.
- EDT-015/038: site-owned reusable component create, update, rename, archive and restore now atomically recheck active local membership/editor role. The first creator is subject to the same rule even when the legacy gate is off. Revocation/role downgrade before batch yields 403, no library mutation or success audit. Two independent sites and default site exercised.
- EDT-041: edit saved template name, description and category in an accessible management form; set category at creation; filter saved items by category and search description/category. Metadata uses optimistic revision, preserves content templateVersion, snapshot and visibility; same-site shared items remain editable by eligible members, private items remain owner-only. Client validates exact returned context; server denies invalid metadata and stale writes. New templates default to private on every opening. No page Save/Publish is triggered. All template mutations recheck membership even when the legacy gate is disabled. Fixed rename response incorrectly reporting archive time and bounded revision overflow.
- Existing approved project modules, D1 tables, role helper, command engine and Chromium fixture reused; no third-party dependency or schema change required. Source traceability rebuilt with the hierarchy/role helper/test mappings; no acceptance statuses promoted.

## Local checks

- `npm run test:editor`: template files 10/10 test cases, account preferences 15/15, subreaper tests, Editor unit/contract 534/534 PASS.
- `npm run test:components`: 15/15 PASS, incl three independent site fixtures and 15 role-revocation race permutations. `npm run typecheck` PASS.
- Focused layer-drop/element-insertion/core: 134/134 PASS. Asset-cache contract 16/16 PASS.
- `python3 scripts/check-canonical-plan.py`, `python3 scripts/build-feature-traceability.py --check`, plan contract and cursor audit: PASS. `git diff --check`, JS syntax PASS.
- Real-browser checks were attempted but the local Chromium wrapper resolves to a missing executable `/usr/lib/chromium/chromium` (`/opt/codex/browsers/chromium` empty). Browser assertions were added to existing CI fixtures; local browser results BLOCKED, never PASS. Hosted CI must verify these; manual/physical acceptance deferred by plan.
- `npm run deploy:safe -- --dry-run` PASS (no deployment or migration). Migration-safety gate PASS, 0070 pinned and 0071–0072 review-only. Production D1 SELECT preflight: template/component/site/membership counts 0/21/1/1, expected tables present, latest ledger name 0070; 543 rows read, 0 written, 0 changes, unchanged DB. No production D1/R2 mutations. No new spending authorized.

## Remaining canonical work

Complete linked variant families/overrides and component instance acceptance, template public/moderated lifecycle, typed CMS bindings and dynamic widget states, media usage/art direction, visual revision comparison, and full two-account workflow and responsive/manual acceptance per existing plan. Browser and exact-source rollout evidence must be separately recorded after verified release; the entire Editor is not complete.
